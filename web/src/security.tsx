import { useState, type FormEvent } from 'react'
import { go } from './app.tsx'
import { post } from './door.ts'
import { Dialog, Empty, Icon, Loading, act, clockTime, count, dayIn, dayOf, howLong, tell, useOffice } from './bits.tsx'
import { Seal } from './gates.tsx'
import { Face } from './people.tsx'

type Data = {
  devices: { id: number; name: string; addedAt: number; seenAt: number | null; blockedAt: number | null }[]
  network: string[]
  backup: { at: number | null; problem: string } | null
  refused: number
  alarms: number
  opened: number
  kept: number
  unusual: { person: number; name: string; text: string; at: number; weight: number }[]
  /** Since when a copy that was put back holds all outgoing post. */
  paused: { at: number; copy: string } | null
  log: { ok: boolean; entries: number; brokenAt?: number; seal: string; full: number }
}
type Entry = {
  id: number
  at: number
  action: string
  detail: string
  address: string
  seal: string
  person: string | null
  device: string | null
  student: string | null
}

export function Security() {
  const { data: d, problem } = useOffice<Data>('/api/security')
  const [adding, setAdding] = useState(false),
    [name, setName] = useState(''),
    [code, setCode] = useState('')
  const [who, setWho] = useState<{ id: number; name: string } | null>(null)
  const [photo, setPhoto] = useState(''),
    [found, setFound] = useState<{
      person: string
      device: string
      from: number
      to: number
      students: string[]
    } | null>(null)
  if (!d) return <Loading problem={problem} />
  const make = async (e: FormEvent) => {
    e.preventDefault()
    try {
      setCode((await post('/api/devices/code', { name })).code)
    } catch (x) {
      tell((x as Error).message, 'bad')
    }
  }
  const trace = async (e: FormEvent) => {
    e.preventDefault()
    setFound(null)
    try {
      setFound(await post('/api/trace', { code: photo }))
    } catch (x) {
      tell((x as Error).message, 'bad')
    }
  }
  return (
    <div className="page">
      <header className="title">
        <h1>Security</h1>
        <p>The last 24 hours, and who may open the office’s data</p>
        <button onClick={() => go('breakin')}>
          <Icon name="breakin" />
          Try to break in
        </button>
      </header>
      {d.paused && <Resume since={d.paused.at} copy={d.paused.copy} />}
      {d.unusual.length > 0 && (
        <section className="unusual">
          <h2>Worth a look</h2>
          <p className="hint">
            What somebody did in the last day and doesn’t usually do. It accuses nobody. Often there is a good reason,
            so ask first.
          </p>
          <ul className="plainlist">
            {[...new Set(d.unusual.map((u) => u.person))].map((id) => {
              const his = d.unusual.filter((u) => u.person === id),
                name = his[0]!.name
              return (
                <li key={id}>
                  <p className="whom">
                    <Face id={Number(id)} size={32} />
                    <b>{name}</b>
                  </p>
                  <ul>
                    {his.map((u) => (
                      <li key={u.text}>
                        {u.text} <time>{`${dayOf(u.at)}, ${clockTime(u.at)}`}</time>
                      </li>
                    ))}
                  </ul>
                  <button
                    className="small"
                    onClick={() => {
                      setWho({ id, name })
                      document.getElementById('log')?.scrollIntoView({ block: 'start' })
                    }}
                  >
                    See it in the log
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <dl className="figures">
        <div className={d.alarms ? 'bad' : ''}>
          <dt>Alarms</dt>
          <dd>{count(d.alarms)}</dd>
        </div>
        <div>
          <dt>Refused</dt>
          <dd>{count(d.refused)}</dd>
        </div>
        <div>
          <dt>Students opened</dt>
          <dd>{count(d.opened)}</dd>
        </div>
        <div>
          <dt>Private numbers stopped</dt>
          <dd>{count(d.kept)}</dd>
        </div>
      </dl>
      {d.backup && (
        <div className={`chain ${d.backup.problem ? 'broken' : ''}`}>
          <Icon name={d.backup.problem ? 'x' : 'check'} />
          <p>
            <b>
              {d.backup.problem
                ? 'The last backup did not work'
                : `Locked backup made ${dayIn(d.backup.at!)} at ${clockTime(d.backup.at!)}`}
            </b>
            {d.backup.problem && (
              <span>
                {`The server says: ${d.backup.problem}. `}
                {d.backup.at ? `The newest one is from ${dayIn(d.backup.at)}.` : 'There is none yet.'} Is the disk full?
              </span>
            )}
          </p>
        </div>
      )}
      <div className={`chain ${d.log.ok ? '' : 'broken'}`}>
        <Seal whole={d.log.ok} />
        <p>
          <b>
            {d.log.ok
              ? `The log is whole: ${count(d.log.entries)} entries, all checked at ${clockTime(d.log.full)}`
              : `The log was changed at entry ${d.log.brokenAt}`}
          </b>
          <span>
            Today’s seal is <code>{d.log.seal.slice(0, 12)}</code>. Write it down outside this computer once a day. Then
            even someone who takes over the server can’t rewrite the past unseen.
          </span>
        </p>
      </div>
      <div className="pair">
        <section>
          <h2>
            Registered computers{' '}
            <button
              className="small"
              onClick={() => {
                setAdding(true)
                setCode('')
                setName('')
              }}
            >
              <Icon name="plus" size={16} />
              Add one
            </button>
          </h2>
          <p className="hint">They work only on {d.network.join(' and ')}.</p>
          <ul className="plainlist devices">
            {[...d.devices]
              .sort(
                (a, b) =>
                  Number(Boolean(a.blockedAt)) - Number(Boolean(b.blockedAt)) || (b.seenAt ?? 0) - (a.seenAt ?? 0),
              )
              .map((x) => (
                <li key={x.id} className={x.blockedAt ? 'off' : ''}>
                  <b>{x.name}</b>
                  <span>
                    {x.blockedAt
                      ? `Blocked ${dayIn(x.blockedAt)}`
                      : x.seenAt
                        ? Date.now() - x.seenAt < 12e4
                          ? 'In use now'
                          : `Used ${howLong(Date.now() - x.seenAt)} ago`
                        : 'Never used'}
                  </span>
                  <button
                    className="small"
                    onClick={() =>
                      void act(
                        () => post(`/api/devices/${x.id}/block`, { blocked: !x.blockedAt }),
                        x.blockedAt ? 'Unblocked' : 'Blocked, and signed out',
                      )
                    }
                  >
                    {x.blockedAt ? 'Unblock' : 'Block'}
                  </button>
                </li>
              ))}
          </ul>
        </section>
        <section>
          <h2>Someone photographed a screen</h2>
          <p className="hint">Every screen carries a small code. Find it in the photo and type it here.</p>
          <form className="inline" onSubmit={trace}>
            <input
              className="code"
              value={photo}
              onChange={(e) => setPhoto(e.target.value.toUpperCase())}
              placeholder="The code"
              aria-label="Code from the photo"
              maxLength={8}
            />
            <button className="main" disabled={photo.trim().length < 6}>
              Find the screen
            </button>
          </form>
          {found && (
            <div className="traced">
              <p>
                <b>{found.person}</b> at <b>{found.device}</b>
              </p>
              <p>
                {dayOf(found.from)}, {clockTime(found.from)} to {clockTime(found.to)}
              </p>
              <p>
                {found.students.length
                  ? `Open at that time: ${found.students.join(', ')}`
                  : 'No student file was opened in these minutes.'}
              </p>
            </div>
          )}
        </section>
      </div>
      <Log who={who} everybody={() => setWho(null)} />
      {adding && (
        <Dialog title="Add an office computer" close={() => setAdding(false)}>
          {code ? (
            <>
              <p>
                Open EduCRM on that computer and type this code. It works once, for ten minutes, and only on the office
                network.
              </p>
              <p className="bigcode">{code}</p>
            </>
          ) : (
            <form onSubmit={make}>
              <label>
                What is it called?
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Counter 13" />
              </label>
              <button className="main" disabled={!name.trim()}>
                Make a code
              </button>
            </form>
          )}
        </Dialog>
      )}
    </div>
  )
}
/** After a restore nothing goes out by itself: what the copy still wants to send may have been sent long ago. */
function Resume({ since, copy }: { since: number; copy: string }) {
  const [seen, setSeen] = useState(false)
  return (
    <div className="chain hold" role="alert">
      <Icon name="lock" />
      <p>
        <b>Nothing goes out: this office runs from a copy</b>
        <span>{`${copy} was put back ${dayIn(since)} at ${clockTime(since)}. Messages of that day may have gone out already, STOPs and closed files may be missing. Compare with the providers first.`}</span>
        <label className="tick">
          <input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} />
          Every STOP and deletion since then is entered, and we compared with the providers
        </label>
      </p>
      <button
        className="main"
        disabled={!seen}
        onClick={() => void act(() => post('/api/resume', { checked: true }), 'Messages go out again')}
      >
        Let messages go out
      </button>
    </div>
  )
}
function Log({ who, everybody }: { who: { id: number; name: string } | null; everybody: () => void }) {
  const [action, setAction] = useState(''),
    [student, setStudent] = useState(''),
    [before, setBefore] = useState(0)
  const q = new URLSearchParams(
    Object.entries({
      action,
      person: who ? String(who.id) : '',
      student: /^S-\d+$/i.test(student) ? student : '',
      before: before ? String(before) : '',
    }).filter(([, v]) => v),
  )
  const { data } = useOffice<{ entries: Entry[] }>(`/api/log${q.size ? `?${q}` : ''}`)
  return (
    <section id="log">
      <h2>The log</h2>
      <div className="filters">
        <select
          value={action}
          aria-label="What happened"
          onChange={(e) => {
            setAction(e.target.value)
            setBefore(0)
          }}
        >
          <option value="">Everything</option>
          <option value="stopped">Refused, tried and alarms</option>
          <option value="opened student">Students opened</option>
          <option value="compared contact">Contacts compared</option>
          <option value="sent message">Messages sent</option>
          <option value="saw list">Lists seen</option>
        </select>
        <input
          value={student}
          onChange={(e) => {
            setStudent(e.target.value)
            setBefore(0)
          }}
          placeholder="Student, like S-1024"
          aria-label="Student"
        />
        {who && (
          <button className="small" onClick={everybody}>
            {`Only ${who.name}`}
            <Icon name="x" size={16} />
          </button>
        )}
      </div>
      {!data ? (
        <Loading />
      ) : !data.entries.length ? (
        <Empty>Nothing fits.</Empty>
      ) : (
        <div className="tablebox cards log" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>What</th>
                <th>Who</th>
                <th>Computer</th>
                <th>Student</th>
                <th>Seal</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e) => (
                <tr key={e.id} className={['refused', 'alarm', 'tried'].includes(e.action) ? 'stop' : ''}>
                  <td>
                    {dayOf(e.at)}, {clockTime(e.at)}
                  </td>
                  <td>
                    <b>{e.action}</b>
                    <small>{e.detail}</small>
                  </td>
                  <td>{e.person ?? 'EduCRM'}</td>
                  <td>
                    {e.device ?? ''}
                    <small className={e.device ? undefined : 'alone'}>{e.address}</small>
                  </td>
                  <td>{e.student ?? ''}</td>
                  <td>
                    <code>{e.seal}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.entries.length === 60 && (
        <button className="small" onClick={() => setBefore(data.entries.at(-1)!.id)}>
          Earlier entries
        </button>
      )}
      {before > 0 && (
        <button className="small" onClick={() => setBefore(0)}>
          Newest
        </button>
      )}
    </section>
  )
}
