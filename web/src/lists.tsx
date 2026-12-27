import { useEffect, useRef, useState } from 'react'
import { go, type Me } from './app.tsx'
import { post } from './door.ts'
import {
  Empty,
  Icon,
  Loading,
  Waiting,
  act,
  count,
  dayIn,
  dayOf,
  some,
  topicName,
  useOffice,
  stageLook,
  tell,
  type Brief,
} from './bits.tsx'
import { about } from './today.tsx'
import { Many } from './many.tsx'
import { BringIn } from './bringin.tsx'
import { Face, Letters } from './people.tsx'
import { Student } from './student.tsx'
import { finger } from './touch.ts'

/** Every stage beside the next. Drag a student on, or open the file and press the stage. */
/** Whether somebody may start without all documents is for the college to say. Here it is only pointed out. */
export const moveOn = (id: number, stage: string) =>
  void act(async () => {
    const { missing } = await post<{ missing: number }>(`/api/students/${id}/stage`, { stage })
    tell(
      missing ? `Enrolled. ${some(missing, 'document is', 'documents are')} still missing` : `Moved to ${stage}`,
      missing ? 'bad' : 'good',
    )
  })
export function Board({ me, id }: { me: Me; id: string }) {
  const { data, problem } = useOffice<{ stage: string; count: number; students: Brief[] }[]>('/api/board')
  const [over, setOver] = useState('')
  if (id)
    return (
      <div className="single">
        <button className="plain" onClick={() => go('stages')}>
          <Icon name="back" />
          All stages
        </button>
        <Student key={id} me={me} id={Number(id)} />
      </div>
    )
  if (!data) return <Loading problem={problem} />
  return (
    <div className="page">
      <header className="title">
        <h1>Stages</h1>
        <p>
          {finger
            ? 'The arrow moves a student one stage on'
            : 'Drag a student, or press the arrow to move one stage on'}
        </p>
      </header>
      <label className="stage-jump">
        <span>Jump to stage</span>
        <select
          defaultValue=""
          onChange={(e) => {
            const choice = e.currentTarget
            const target = choice.closest('.page')?.querySelectorAll<HTMLElement>('.board > section')[
              Number(choice.value)
            ]
            if (!target || !choice.value) return
            target.scrollIntoView({ block: 'nearest', inline: 'start' })
            target.focus({ preventScroll: true })
            choice.value = ''
          }}
        >
          <option value="" disabled>
            Choose a stage
          </option>
          {data.map((c, i) => (
            <option key={c.stage} value={i}>
              {`${c.stage} (${count(c.count)})`}
            </option>
          ))}
        </select>
      </label>
      <div className="board">
        {data.map((c) => (
          <section
            key={c.stage}
            className={`${over === c.stage ? 'over' : ''} ${c.students.length ? '' : 'nobody'}`}
            data-stage={c.stage}
            tabIndex={-1}
            aria-label={c.stage}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(c.stage)
            }}
            onDragLeave={() => setOver('')}
            onDrop={(e) => {
              e.preventDefault()
              setOver('')
              const s = Number(e.dataTransfer.getData('text'))
              if (s && !c.students.some((x) => x.id === s)) moveOn(s, c.stage)
            }}
          >
            <h2>
              {c.stage} <b>{count(c.count)}</b>
            </h2>
            <ul>
              {c.students.map((s) => {
                const on = me.stages[me.stages.indexOf(c.stage) + 1]
                return (
                  <li key={s.id} draggable onDragStart={(e) => e.dataTransfer.setData('text', String(s.id))}>
                    <button onClick={() => go(`stages/${s.id}`)}>
                      <b>{s.name}</b>
                      <small>{about(s)}</small>
                      {s.needsParent ? (
                        <small className="topic">Waiting for a parent</small>
                      ) : s.waitingSince ? (
                        <small className="topic longwait">
                          <i>Waiting</i> <Waiting since={s.waitingSince} />
                        </small>
                      ) : s.nextAt ? (
                        <small className="topic">
                          {s.nextStep}, {dayIn(s.nextAt)}
                        </small>
                      ) : null}
                    </button>
                    {on && on !== 'Closed' && (
                      <button
                        className="plain square on"
                        aria-label={`Move ${s.name} on to ${on}`}
                        title={`On to ${on}`}
                        onClick={() => moveOn(s.id, on)}
                      >
                        <Icon name="next" size={16} />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
            {c.count > c.students.length && (
              <button className="link" onClick={() => go(`students?${c.stage}`)}>
                {some(c.count - c.students.length, 'more', 'more')}
              </button>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

export function Students({ me, id }: { me: Me; id: string }) {
  const start = decodeURIComponent(location.hash.split('?')[1] ?? '')
  const [text, setText] = useState(''),
    [asked, setAsked] = useState(''),
    [stage, setStage] = useState(/^(?:owner|only)=/.test(start) ? '' : start),
    [course, setCourse] = useState(''),
    [owner, setOwner] = useState(/^owner=(\d+)$/.exec(start)?.[1] ?? ''),
    [only, setOnly] = useState(/^only=([\w:]+)$/.exec(start)?.[1] ?? ''),
    [page, setPage] = useState(0),
    /** Who works here, for the column that says who has a student. */
    [people, setPeople] = useState<Map<number, string>>(new Map()),
    [bring, setBring] = useState(false),
    [many, setMany] = useState(id === 'many')
  useEffect(() => {
    const t = setTimeout(() => {
      setAsked(text)
      setPage(0)
    }, 250)
    return () => clearTimeout(t)
  }, [text])
  const q = new URLSearchParams(
    Object.entries({ text: asked, stage, course, owner, only, page: page ? String(page) : '' }).filter(([, v]) => v),
  )
  type List = {
    total: number
    page: number
    pageSize: number
    students: Brief[]
    stages: { stage: string; count: number }[]
  }
  const { data: fresh, problem, gone, load } = useOffice<List>(`/api/students${q.size ? `?${q}` : ''}`)
  // Keep stage pills steady while loading, but never show stale rows as actionable or hide a load error.
  const last = useRef<List | null>(null)
  if (fresh) last.current = fresh
  if (gone) last.current = null
  const updating = !fresh && !problem
  const stagesData = fresh?.stages ?? last.current?.stages
  const clearFilters = () => {
    setText('')
    setAsked('')
    setStage('')
    setCourse('')
    setOwner('')
    setOnly('')
    setPage(0)
  }
  if (id && id !== 'many')
    return (
      <div className="single">
        <button className="plain" onClick={() => go('students')}>
          <Icon name="back" />
          All students
        </button>
        <Student key={id} me={me} id={Number(id)} />
      </div>
    )
  return (
    <div className="page">
      <header className="title">
        <h1>Students</h1>
        <p>
          <i>
            {me.person.role === 'counsellor'
              ? 'Only your own.'
              : me.person.role === 'lead'
                ? 'Only your team’s.'
                : 'The whole office.'}
          </i>{' '}
          <i>There is no download, for anyone.</i>
        </p>
        {me.person.role !== 'counsellor' && (
          <button onClick={() => setMany(true)}>
            <Icon name="sms" />
            Write to many
          </button>
        )}
        {me.person.role === 'manager' && (
          <button onClick={() => setBring(true)}>
            <Icon name="plus" />
            Bring in a list
          </button>
        )}
      </header>
      {many && (
        <Many
          me={me}
          close={() => {
            setMany(false)
            if (id === 'many') go('students')
          }}
        />
      )}
      {bring && <BringIn close={() => setBring(false)} />}
      {stagesData && stagesData.some((x) => x.count) && (
        <div className="pipeline" role="group" aria-label="Stage">
          {[{ stage: '', count: stagesData.reduce((n, x) => n + x.count, 0) }, ...stagesData].map((x) => (
            <button
              key={x.stage}
              className={x.count ? '' : 'none'}
              aria-pressed={stage === x.stage}
              onClick={() => {
                setStage(x.stage)
                setPage(0)
              }}
            >
              <span>{x.stage || 'All'}</span>
              <b>{count(x.count)}</b>
            </button>
          ))}
        </div>
      )}
      <div className="filters">
        <label className="find">
          <Icon name="search" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Name, city, course or S-1024"
            aria-label="Find a student"
          />
        </label>
        <select
          value={course}
          aria-label="Course"
          onChange={(e) => {
            setCourse(e.target.value)
            setPage(0)
          }}
        >
          <option value="">Every course</option>
          {me.courses.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={only}
          aria-label="What is open"
          onChange={(e) => {
            setOnly(e.target.value)
            setPage(0)
          }}
        >
          <option value="">Open or not</option>
          <option value="waiting">Waiting for an answer</option>
          <option value="overdue">Next step is late</option>
          <option value="first">New, without a first answer</option>
          <option value="nobody">Without a counsellor</option>
          <option value="papers">Documents missing</option>
          <option value="quiet">Gone quiet</option>
          {only.startsWith('asks:') && (
            <option value={only}>{`Asks: ${topicName[only.slice(5)] ?? 'something'}`}</option>
          )}
          <option value="noway">No way to write to them</option>
        </select>
        {me.person.role !== 'counsellor' && (
          <Owner
            value={owner}
            known={setPeople}
            set={(o) => {
              setOwner(o)
              setPage(0)
            }}
          />
        )}
      </div>
      {problem ? (
        <div className="notice" role="alert">
          <p>
            <b>{`Couldn’t load${course ? ` ${course}` : ''} students.`}</b> <span>{problem}</span>
          </p>
          <button onClick={() => void load()}>Retry</button>
          {Boolean(q.size) && <button onClick={clearFilters}>Clear filters</button>}
        </div>
      ) : updating ? (
        <div aria-busy="true">
          <p className="hint" role="status">
            {`Updating${course ? ` ${course}` : ''} students…`}
          </p>
          <Loading />
        </div>
      ) : !fresh || !fresh.students.length ? (
        q.size ? (
          <Empty>No student fits.</Empty>
        ) : (
          <div className="firstday">
            <h2>No students yet</h2>
            <p>New enquiries from WhatsApp, calls, SMS, email, web chat, video, or walk-ins appear here automatically.</p>
          </div>
        )
      ) : (
        <>
          <div className="tablebox cards students">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Course</th>
                  <th>City</th>
                  <th>Stage</th>
                  {me.person.role !== 'counsellor' && <th>Counsellor</th>}
                  <th>Asked about</th>
                  <th>Last contact</th>
                </tr>
              </thead>
              <tbody>
                {fresh.students.map((s) => (
                  <tr key={s.id} onClick={() => go(`students/${s.id}`)}>
                    <td className="person">
                      <Letters name={s.name} id={s.id} size={32} />
                      <a href={`#/students/${s.id}`}>{s.name}</a>
                      <small>{s.ref}</small>
                    </td>
                    <td className="c-what">
                      {s.course}
                      {s.city && (
                        <i>
                          , <span>{s.city}</span>
                        </i>
                      )}
                    </td>
                    <td className="c-city">{s.city}</td>
                    <td className="c-stage">
                      <span className={`stagetag ${stageLook(s.stage)}`}>{s.stage}</span>
                    </td>
                    {me.person.role !== 'counsellor' && (
                      <td className="has">
                        {s.ownerId ? (
                          <>
                            <Face id={s.ownerId} size={24} />
                            <span translate="no">{people.get(s.ownerId)}</span>
                          </>
                        ) : (
                          <small>Nobody yet</small>
                        )}
                      </td>
                    )}
                    <td className="c-topic">{s.topic ? topicName[s.topic] : ''}</td>
                    <td className="c-when">
                      {s.needsParent ? (
                        'Waiting for a parent'
                      ) : s.waitingSince ? (
                        <Waiting since={s.waitingSince} />
                      ) : (
                        dayOf(s.lastAt)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pager">
            <button className="small" disabled={!page} onClick={() => setPage(page - 1)}>
              Earlier page
            </button>
            <span>
              {`${count(page * fresh.pageSize + 1)} to ${count(page * fresh.pageSize + fresh.students.length)} of ${count(fresh.total)}`}
            </span>
            <button
              className="small"
              disabled={(page + 1) * fresh.pageSize >= fresh.total}
              onClick={() => setPage(page + 1)}
            >
              Next page
            </button>
          </p>
        </>
      )}
    </div>
  )
}

function Owner({
  value,
  set,
  known,
}: {
  value: string
  set: (id: string) => void
  known: (people: Map<number, string>) => void
}) {
  const { data } = useOffice<{ people: { id: number; name: string }[] }>('/api/team'),
    names = data?.people.map((p) => p.name).join()
  useEffect(() => {
    if (data) known(new Map(data.people.map((p) => [p.id, p.name])))
  }, [names])
  return (
    <select value={value} aria-label="Counsellor" onChange={(e) => set(e.target.value)}>
      <option value="">Every counsellor</option>
      <option value="none">Nobody yet</option>
      {data?.people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  )
}
