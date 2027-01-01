import { useState } from 'react'
import { Rescue } from './rescue.tsx'
import { go, type Me } from './app.tsx'
import { post } from './door.ts'
import {
  Dialog,
  Empty,
  Icon,
  Loading,
  Waiting,
  act,
  count,
  howLong,
  some,
  tell,
  useOffice,
  type Brief,
} from './bits.tsx'
import { Desk, Letters } from './people.tsx'
import { did } from './did.ts'
import { about } from './today.tsx'
import { DaysOff, spanOf, type Leave } from './daysoff.tsx'

type Person = {
  id: number
  name: string
  languages: string[]
  courses: string[]
  capacity: number
  present: boolean
  open: number
  waiting: number
  dueToday?: number
  cover?: number
  oldest: number | null
  answeredToday: number
}
type Data = {
  people: Person[]
  nobody: Brief[]
  late: Brief[]
  /** Everybody of whom the list above shows the first. */
  lateTotal: number
  leave: Leave[]
  /** New students without a first answer. */
  first: { minutes: number; pass: boolean; mark: string; count: number; moves: Pass[]; stuck: Pass[] }
}
type Pass = {
  id: number
  student: Brief
  from: { id: number; name: string }
  to: { id: number; name: string } | null
  why: string
  minutes: number
}

export function Team({ me }: { me: Me }) {
  const { data, problem } = useOffice<Data>('/api/team')
  const [share, setShare] = useState<Person | null>(null),
    [off, setOff] = useState<number | null>(null)
  if (!data) return <Loading problem={problem} />
  const people = [...data.people].sort(
      (a, b) => Number(a.present) - Number(b.present) || (b.cover ?? b.waiting) - (a.cover ?? a.waiting),
    ),
    next = (id: number) => data.leave.find((l) => l.person === id),
    away = data.people.filter((p) => !p.present && (p.cover ?? p.waiting) > 0)
  return (
    <div className="page">
      <header className="title">
        <h1>{me.team ? `Team ${me.team}` : 'All teams'}</h1>
        <p>{`${some(data.people.filter((p) => p.present).length, 'counsellor')} here today.`}</p>
        {people.length > 0 && (
          <button onClick={() => setOff(0)}>
            <Icon name="week" />
            Days off
          </button>
        )}
      </header>
      <div className="leadtop">
        {away.map((p) => {
          const need = p.cover ?? p.waiting,
            due = p.dueToday ?? 0
          const detail =
            p.waiting > 0 && due > 0
              ? `${some(p.waiting, 'student is', 'students are')} waiting and ${some(due, 'call or step is', 'calls or steps are')} due today`
              : p.waiting > 0
                ? `${some(p.waiting, 'student is', 'students are')} waiting, the longest for ${howLong(Date.now() - (p.oldest ?? Date.now()))}`
                : `${some(need, 'student has', 'students have')} a call or step due today`
          return (
            <div key={p.id} className="notice">
              <Icon name="team" />
              <p>{`${p.name} is away and ${detail}.`}</p>
              <button onClick={() => setShare(p)}>Review handover</button>
            </div>
          )
        })}
        <FirstAnswers first={data.first} />
        <Rescue place="team" />
      </div>
      {data.nobody.length > 0 && (
        <section>
          <h2>Nobody has these yet</h2>
          <ul className="plainlist">
            {data.nobody.map((s) => (
              <li key={s.id}>
                <a href={`#/students/${s.id}`}>{s.name}</a>
                <span>
                  {about(s)}, {s.language}
                </span>
                {s.waitingSince && <Waiting since={s.waitingSince} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {!people.length && (
        <div className="firstday">
          <h2>No counsellors yet</h2>
          <p>New students go to them by language, course and room for more.</p>
          {me.person.role === 'manager' && (
            <button className="main" onClick={() => go('staff')}>
              Add the first one
            </button>
          )}
        </div>
      )}
      <section hidden={!people.length}>
        <h2>Counsellors</h2>
        <div className="tablebox cards">
          <table className="loads">
            <thead>
              <tr>
                <th>Name</th>
                <th>Courses</th>
                <th>Students</th>
                <th>Waiting</th>
                <th>Longest wait</th>
                <th>Sent today</th>
                <th>Here today</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className={p.present ? '' : 'away'}>
                  <td className="person">
                    <Desk name={p.name} id={p.id} away={!p.present} />
                    <button className="link" onClick={() => go(`students?owner=${p.id}`)}>
                      {p.name}
                    </button>
                    <small>{p.languages.join(', ')}</small>
                  </td>
                  <td>{p.courses.join(', ')}</td>
                  <td>
                    <span className="load" role="img" aria-label={`${p.open} of ${p.capacity}`}>
                      <i
                        style={{ width: `${Math.min(100, (p.open / p.capacity) * 100)}%` }}
                        className={p.open / p.capacity > 0.9 ? 'full' : ''}
                      />
                    </span>
                    {`${p.open} of ${p.capacity}`}
                  </td>
                  <td data-l="Waiting">{p.waiting}</td>
                  <td data-l="Longest wait">{p.oldest ? <Waiting since={p.oldest} /> : '–'}</td>
                  <td data-l="Sent today">{p.answeredToday}</td>
                  <td>
                    <label className="switch">
                      <input
                        type="checkbox"
                        checked={p.present}
                        onChange={(e) =>
                          void act(() => post(`/api/team/${p.id}/present`, { present: e.target.checked }))
                        }
                      />
                      <span>{p.present ? 'Here' : 'Away'}</span>
                    </label>
                    {next(p.id) && (
                      <button className="link offnext" onClick={() => setOff(p.id)}>
                        {`Off ${spanOf(next(p.id)!)}`}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section hidden={!people.length}>
        <h2>Waiting for more than an hour {data.lateTotal > 0 && <small>{count(data.lateTotal)}</small>}</h2>
        {data.late.length ? (
          <ul className="plainlist">
            {data.late.map((s) => (
              <li key={s.id}>
                <button className="link" onClick={() => go(`students/${s.id}`)}>
                  {s.name}
                </button>
                <span>
                  {data.people.find((p) => p.id === s.ownerId)?.name ?? 'Nobody'}, {about(s)}
                </span>
                <Waiting since={s.waitingSince!} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nobody.</Empty>
        )}
        {data.lateTotal > data.late.length && (
          <button className="link" onClick={() => go('students?only=late')}>
            {`See all ${count(data.lateTotal)}, the longest wait first`}
          </button>
        )}
      </section>
      {off !== null && <DaysOff people={people} leave={data.leave} start={off} close={() => setOff(null)} />}
      {share && <ShareOut who={share} close={() => setShare(null)} />}
    </div>
  )
}

/** Whoever is new and hears nothing asks elsewhere. The plan stands here before anybody presses anything. */
function FirstAnswers({ first: f }: { first: Data['first'] }) {
  const [open, setOpen] = useState(false)
  if (!f.count && !f.stuck.length) return null
  return (
    <section className="firsts" aria-label="New, without an answer">
      {f.count > 0 && (
        <div className="notice">
          <Icon name="clock" />
          <p>
            <b>{`${some(f.count, 'new student has', 'new students have')} waited ${f.minutes} office minutes.`}</b>{' '}
            <span>
              {f.pass
                ? 'The office passes them on by itself, as soon as it is open.'
                : 'A colleague has room and could answer them.'}
            </span>
          </p>
          {!f.pass && <button onClick={() => setOpen(true)}>See who would get them</button>}
        </div>
      )}
      {f.stuck.length > 0 && (
        <h2>
          New, and nobody could help <small>{count(f.stuck.length)}</small>
        </h2>
      )}
      {f.stuck.length > 0 && (
        <ul className="plainlist">
          {f.stuck.map((m) => (
            <li key={m.id}>
              <button className="link" translate="no" onClick={() => go(`students/${m.id}`)}>
                {m.student.name}
              </button>
              <span>{`${m.why}. Now with ${m.from.name}`}</span>
              <Waiting since={m.student.waitingSince!} />
            </li>
          ))}
        </ul>
      )}
      {open && (
        <Dialog title="Pass on new students" close={() => setOpen(false)} wide>
          <p>
            {`They have had no answer for ${f.minutes} office minutes. Each goes to a colleague of the same team who is here and has room. Three people at most have one student.`}
          </p>
          <ul className="moves">
            {f.moves.map((m) => (
              <li key={m.id}>
                <Letters name={m.student.name} id={m.id} size={32} />
                <span>
                  <b translate="no">{m.student.name}</b>
                  <small>{`${about(m.student)}, with ${m.from.name}`}</small>
                </span>
                <Icon name="next" size={16} />
                <Desk name={m.to!.name} id={m.to!.id} size={32} />
                <span>
                  <b translate="no">{m.to!.name}</b>
                  <small>{m.why}</small>
                </span>
              </li>
            ))}
          </ul>
          {f.count > f.moves.length && (
            <p className="hint">{`And ${count(f.count - f.moves.length)} more, by the same rules.`}</p>
          )}
          <button
            className="main"
            disabled={!f.count}
            onClick={() =>
              void act(async () => {
                const r = await post('/api/passon', { mark: f.mark })
                tell(`${some(r.moved, 'student')} passed on`)
                setOpen(false)
              })
            }
          >
            <Icon name="check" />
            {`Pass on ${some(f.count, 'student')}`}
          </button>
        </Dialog>
      )}
    </section>
  )
}

type Move = { student: Brief; to: { id: number; name: string } | null; why: string }
type Plan = { moves: Move[]; digest: string }
/** Before anything moves, the team lead sees who would get whom, and why. */
function ShareOut({ who, close }: { who: Person; close: () => void }) {
  const { data, problem, load } = useOffice<Plan>(`/api/team/${who.id}/share?review=1`),
    [busy, setBusy] = useState(false),
    [changed, setChanged] = useState('')
  const moves = data?.moves ?? [],
    placed = moves.filter((m) => m.to).length
  return (
    <Dialog title={`Review handover for ${who.name}`} close={close} wide>
      <p>
        Everybody who waits or was promised something for today goes to a colleague who is here: same language first,
        then the same course, then whoever has the shortest list. The whole history goes along.
      </p>
      {changed && (
        <p className="notice" role="alert">
          <b>{changed}</b>
        </p>
      )}
      {!data ? (
        <Loading problem={problem} />
      ) : !moves.length ? (
        <Empty>Nothing needs cover right now.</Empty>
      ) : (
        <ul className="moves">
          {moves.map((m) => (
            <li key={m.student.id}>
              <Letters name={m.student.name} id={m.student.id} size={32} />
              <span>
                <b translate="no">{m.student.name}</b>
                <small>{about(m.student)}</small>
              </span>
              <Icon name="next" size={16} />
              {m.to ? <Desk name={m.to.name} id={m.to.id} size={32} /> : <i />}
              <span>
                <b translate="no">{m.to?.name ?? '–'}</b>
                <small>{m.why}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
      <button
        className="main"
        disabled={busy || !data || !placed}
        onClick={async () => {
          if (busy || !data) return
          setBusy(true)
          setChanged('')
          try {
            const r = await post(`/api/team/${who.id}/share`, { expected: data.digest })
            did('share')
            tell(
              `${some(r.moved, 'student')} shared out${r.left ? `. ${r.left} found nobody with room` : ''}`,
              r.left ? 'bad' : 'good',
            )
            close()
            void act(async () => {})
          } catch (e) {
            const msg = (e as Error).message
            if (/availability changed/i.test(msg)) {
              setChanged(msg)
              await load()
            } else {
              tell(msg, 'bad')
            }
          } finally {
            setBusy(false)
          }
        }}
      >
        <Icon name="check" />
        {busy ? 'Assigning…' : placed ? `Assign ${some(placed, 'student')}` : 'Share them out'}
      </button>
    </Dialog>
  )
}
