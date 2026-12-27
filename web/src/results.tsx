import { useState } from 'react'
import { go, type Me } from './app.tsx'
import { Wins } from './wins.tsx'
import { Empty, Loading, topicName, channelName, count, dateOf, howLong, some, useOffice } from './bits.tsx'

type Sum = {
  arrived: number
  enrolled: number
  firstReply: number | null
  /** The same wait, counting only the time in which the office was open. */
  whileOpen: number | null
  answered: number
}
type Data = {
  days: number
  step: number
  now: Sum
  before: Sum
  waiting: number
  daily: { at: number; arrived: number }[]
  reached: { stage: string; count: number }[]
  byChannel: { channel: 'call'; n: number; came: number }[]
  sources: { source: string; n: number; enrolled: number }[]
  closed: { reason: string; n: number }[]
  teams: { name: string; students: number; enrolled: number; waiting: number }[]
  topics: { topic: string; n: number }[]
  people: { name: string; students: number; enrolled: number; firstReply: number | null }[]
}

const spans = [
  [7, '7 days'],
  [30, '30 days'],
  [90, '90 days'],
  [365, 'A year'],
] as const
/** "12 more than before" says more than a percentage of a small number. */
function Change({ now, before, days }: { now: number; before: number; days: number }) {
  if (!before) return null
  const d = now - before
  return (
    <small>
      {d
        ? `${count(Math.abs(d))} ${d > 0 ? 'more' : 'fewer'} than in the ${days} days before`
        : `as many as in the ${days} days before`}
    </small>
  )
}

const Tabs = ({ now }: { now: '' | 'wins' }) => (
  <div className="choices" role="group" aria-label="What to see">
    <button aria-pressed={now === ''} onClick={() => go('results')}>
      Numbers
    </button>
    <button aria-pressed={now === 'wins'} onClick={() => go('results/wins')}>
      Patterns in applications
    </button>
  </div>
)
export function Results({ me, id }: { me: Me; id: string }) {
  if (id === 'wins')
    return (
      <div className="page winspage">
        <header className="title">
          <h1>Patterns in applications</h1>
          <p>What went together with an application, counted in your own office</p>
          {me.person.role !== 'manager' && <Tabs now="wins" />}
        </header>
        <Wins />
      </div>
    )
  return <Numbers me={me} />
}
function Numbers({ me }: { me: Me }) {
  const [days, setDays] = useState(30),
    [course, setCourse] = useState('')
  const { data: d, problem } = useOffice<Data>(
    `/api/results?days=${days}${course ? `&course=${encodeURIComponent(course)}` : ''}`,
  )
  const head = (
    <header className="title">
      <h1>Results</h1>
      <p>Counts only, no names</p>
      {me.person.role !== 'manager' && <Tabs now="" />}
      <div className="choices" role="group" aria-label="Time">
        {spans.map(([n, text]) => (
          <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>
            {text}
          </button>
        ))}
      </div>
      <select className="pull" aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)}>
        <option value="">Every course</option>
        {me.courses.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    </header>
  )
  if (!d)
    return (
      <div className="page">
        {head}
        <Loading problem={problem} />
      </div>
    )
  const top = Math.max(1, ...d.reached.map((r) => r.count)),
    channels = Math.max(1, ...d.byChannel.map((c) => c.n))
  const wait = d.now.firstReply,
    earlier = d.before.firstReply
  return (
    <div className="page">
      {head}
      <DayInWords />
      <dl className="figures">
        <div>
          <dt>New students</dt>
          <dd>
            {count(d.now.arrived)}
            <Change now={d.now.arrived} before={d.before.arrived} days={d.days} />
          </dd>
        </div>
        <div>
          <dt>Enrolled of these</dt>
          <dd>
            {count(d.now.enrolled)}
            <Change now={d.now.enrolled} before={d.before.enrolled} days={d.days} />
          </dd>
        </div>
        <div>
          <dt>Usual wait for the first answer</dt>
          <dd>
            {wait === null ? 'None yet' : howLong(wait)}
            {wait !== null && earlier !== null && <small>{howLong(earlier)} before that</small>}
          </dd>
        </div>
        <div>
          <dt>Waiting for an answer now</dt>
          <dd>
            {count(d.waiting)}
            <small>whenever they first wrote</small>
          </dd>
        </div>
      </dl>
      {wait !== null && (
        <details className="counted">
          <summary>How is the usual wait counted?</summary>
          <p>
            {`From the first message to the first answer by a person, nights and Sundays included. Half of the ${count(d.now.answered)} answered students waited less.`}
            {d.now.arrived > d.now.answered &&
              ` ${some(d.now.arrived - d.now.answered, 'student has', 'students have')} no answer yet and can’t be in it.`}
          </p>
          {d.now.whileOpen !== null && (
            <p>
              <b>{howLong(Math.max(6e4, d.now.whileOpen))}</b>{' '}
              {
                'of it, while the office was open. That is what more people at the desks could change; the rest is nights and Sundays. Counted by the hours that stand in Settings today.'
              }
            </p>
          )}
        </details>
      )}
      {!d.now.arrived ? (
        <>
          <Empty>No new student arrived in this time.</Empty>
          {d.byChannel.length > 0 && (
            <section>
              <h2>Messages and calls by channel</h2>
              <p className="hint">Activity in this period, including returning students.</p>
              <ul className="bars">
                {d.byChannel.map((c) => (
                  <li key={c.channel}>
                    <span>{channelName[c.channel]}</span>
                    <i>
                      <b style={{ width: `${(c.n / channels) * 100}%` }} />
                    </i>
                    <em>{count(c.n)}</em>
                    <small>{count(c.came)} from students</small>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <>
          <div className="pair">
            <section>
              <h2>
                {d.step === 1
                  ? 'New students each day'
                  : d.step === 7
                    ? 'New students each week'
                    : 'New students each month'}
              </h2>
              <Days days={d.daily} step={d.step} />
            </section>
            <section>
              <h2>How far students get</h2>
              <ul className="bars reach">
                {d.reached.map((r, i) => (
                  <li key={r.stage}>
                    <span>{r.stage}</span>
                    <i>
                      <b style={{ width: `${(r.count / top) * 100}%` }} />
                    </i>
                    <em>{count(r.count)}</em>
                    <small>
                      {i ? `${Math.round((r.count / Math.max(1, d.reached[i - 1]!.count)) * 100)}% go on` : ''}
                    </small>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="pair">
            <div className="stack">
              <section>
                <h2>Messages and calls by channel</h2>
                <ul className="bars">
                  {d.byChannel.map((c) => (
                    <li key={c.channel}>
                      <span>{channelName[c.channel]}</span>
                      <i>
                        <b style={{ width: `${(c.n / channels) * 100}%` }} />
                      </i>
                      <em>{count(c.n)}</em>
                      <small>{count(c.came)} from students</small>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h2>What students ask about</h2>
                <ul className="bars">
                  {d.topics.map((t) => (
                    <li key={t.topic}>
                      <span>{topicName[t.topic] ?? t.topic}</span>
                      <i>
                        <b style={{ width: `${(t.n / Math.max(1, d.topics[0]!.n)) * 100}%` }} />
                      </i>
                      <em>{count(t.n)}</em>
                    </li>
                  ))}
                </ul>
                <p className="hint">Read on this computer from their last message. No outside service sees it.</p>
              </section>
              <section>
                <h2>Why files were closed</h2>
                <ul className="plainlist">
                  {d.closed.map((c) => (
                    <li key={c.reason}>
                      {c.reason}
                      <em>{c.n}</em>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h2>Teams</h2>
                <p className="hint">Only students who first wrote in this time.</p>
                <table>
                  <thead>
                    <tr>
                      <th>Team</th>
                      <th className="n">Students</th>
                      <th className="n">Enrolled</th>
                      <th className="n">Waiting</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.teams.map((t) => (
                      <tr key={t.name}>
                        <td>{t.name}</td>
                        <td className="n">{t.students}</td>
                        <td className="n">{t.enrolled}</td>
                        <td className="n">{t.waiting}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
            <div className="stack">
              <section>
                <h2>Where enrolled students came from</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Source</th>
                      <th className="n">Students</th>
                      <th className="n">Enrolled</th>
                      <th className="n">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.sources.map((s) => (
                      <tr key={s.source}>
                        <td>{s.source}</td>
                        <td className="n">{s.n}</td>
                        <td className="n">{s.enrolled}</td>
                        <td className="n">{Math.round((s.enrolled / s.n) * 100)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <section>
                <h2>Counsellors</h2>
                <p className="hint">By who has the file now. Its first answer may have come from a colleague.</p>
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th className="n">Students</th>
                      <th className="n">Enrolled</th>
                      <th className="n">Usual first answer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.people.map((p) => (
                      <tr key={p.name}>
                        <td>{p.name}</td>
                        <td className="n">{p.students}</td>
                        <td className="n">{p.enrolled}</td>
                        <td className="n">{p.firstReply === null ? '' : howLong(p.firstReply)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
function Days({ days, step }: { days: Data['daily']; step: number }) {
  const [at, setAt] = useState<number | null>(null),
    max = Math.max(1, ...days.map((d) => d.arrived)),
    shown = at === null ? null : days[at]!
  return (
    <figure className="days" onMouseLeave={() => setAt(null)}>
      <div style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d, i) => (
          <button
            key={d.at}
            aria-label={`${dateOf(d.at)}: ${some(d.arrived, 'student')}`}
            onMouseEnter={() => setAt(i)}
            onFocus={() => setAt(i)}
            onBlur={() => setAt(null)}
            className={`${i === at ? 'on' : ''} ${d.arrived === max ? 'top' : ''}`}
          >
            <i style={{ height: `${(d.arrived / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <figcaption>
        {shown ? (
          <>
            <b>{shown.arrived}</b> {step === 1 ? 'on' : 'from'} {dateOf(shown.at)}
          </>
        ) : (
          <>
            <span>{dateOf(days[0]!.at)}</span>
            <span>
              {step === 1 ? 'most in a day' : step === 7 ? 'most in a week' : 'most in a month'}: {max}
            </span>
            <span>today</span>
          </>
        )}
      </figcaption>
    </figure>
  )
}

/** The first question of an owner in the evening, answered in sentences. */
function DayInWords() {
  const [back, setBack] = useState(0),
    { data: d } = useOffice<{ at: number; lines: string[] }>(`/api/day?back=${back}`)
  return (
    <section className="dayinwords">
      <h2>The day in words</h2>
      <div className="choices" role="group" aria-label="Which day">
        {['Today', 'Yesterday'].map((name, i) => (
          <button key={name} aria-pressed={back === i} onClick={() => setBack(i)}>
            {name}
          </button>
        ))}
      </div>
      <p>
        {d?.lines.map((l) => (
          <span key={l}>{l} </span>
        ))}
      </p>
    </section>
  )
}
