import { useState } from 'react'
import { Loading, topicName, channelName, count, dateOf, howLong, some, useOffice } from './bits.tsx'

type Data = {
  students: number
  waiting: number
  enrolled: number
  firstReply: number | null
  daily: { at: number; arrived: number }[]
  reached: { stage: string; count: number }[]
  byChannel: { channel: 'call'; n: number; came: number }[]
  sources: { source: string; n: number; enrolled: number }[]
  closed: { reason: string; n: number }[]
  teams: { name: string; students: number; enrolled: number; waiting: number }[]
  topics: { topic: string; n: number }[]
  people: { name: string; students: number; enrolled: number; firstReply: number | null }[]
}

export function Results() {
  const { data: d, problem } = useOffice<Data>('/api/results')
  if (!d) return <Loading problem={problem} />
  const top = Math.max(1, ...d.reached.map((r) => r.count)),
    channels = Math.max(1, ...d.byChannel.map((c) => c.n))
  return (
    <div className="page">
      <header className="title">
        <h1>Results</h1>
        <p>Counts only. No name or contact is on this page.</p>
      </header>
      <dl className="figures">
        <div>
          <dt>Students</dt>
          <dd>{count(d.students)}</dd>
        </div>
        <div>
          <dt>Enrolled</dt>
          <dd>{count(d.enrolled)}</dd>
        </div>
        <div>
          <dt>Waiting for an answer</dt>
          <dd>{count(d.waiting)}</dd>
        </div>
        <div>
          <dt>Usual wait for the first answer</dt>
          <dd>{d.firstReply ? howLong(d.firstReply) : 'None yet'}</dd>
        </div>
      </dl>
      <div className="pair">
        <section>
          <h2>New students each day, last two weeks</h2>
          <Days days={d.daily} />
        </section>
        <section>
          <h2>How far students get</h2>
          <ul className="bars">
            {d.reached.map((r, i) => (
              <li key={r.stage}>
                <span>{r.stage}</span>
                <i>
                  <b style={{ width: `${(r.count / top) * 100}%` }} />
                </i>
                <em>{count(r.count)}</em>
                <small>{i ? `${Math.round((r.count / Math.max(1, d.reached[i - 1]!.count)) * 100)}% go on` : ''}</small>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="pair">
        <section>
          <h2>Messages and calls by channel, 30 days</h2>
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
              {d.sources
                .filter((s) => s.n > 4)
                .map((s) => (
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
      </div>
      <div className="pair">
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
                <small />
              </li>
            ))}
          </ul>
          <p className="hint">Read on this computer from their last message. No outside service sees it.</p>
        </section>
        <section>
          <h2>Counsellors</h2>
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
      <div className="pair">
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
    </div>
  )
}
function Days({ days }: { days: Data['daily'] }) {
  const [at, setAt] = useState<number | null>(null),
    max = Math.max(1, ...days.map((d) => d.arrived)),
    shown = at === null ? null : days[at]!
  return (
    <figure className="days" onMouseLeave={() => setAt(null)}>
      <div>
        {days.map((d, i) => (
          <button
            key={d.at}
            aria-label={`${dateOf(d.at)}: ${some(d.arrived, 'student')}`}
            onMouseEnter={() => setAt(i)}
            onFocus={() => setAt(i)}
            onBlur={() => setAt(null)}
            className={i === at ? 'on' : ''}
          >
            <i style={{ height: `${(d.arrived / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <figcaption>
        {shown ? (
          <>
            <b>{shown.arrived}</b> on {dateOf(shown.at)}
          </>
        ) : (
          <>
            <span>{dateOf(days[0]!.at)}</span>
            <span>most in a day: {max}</span>
            <span>today</span>
          </>
        )}
      </figcaption>
    </figure>
  )
}
