import { useState } from 'react'
import { go, type Me } from './app.tsx'
import { post } from './door.ts'
import { Dialog, Empty, Icon, Loading, Waiting, act, howLong, some, tell, useOffice, type Brief } from './bits.tsx'
import { did } from './try.tsx'
import { about } from './today.tsx'

type Person = {
  id: number
  name: string
  languages: string[]
  courses: string[]
  capacity: number
  present: boolean
  open: number
  waiting: number
  oldest: number | null
  answeredToday: number
}
type Data = {
  people: Person[]
  requests: { id: number; reason: string; askedAt: number; asker: string; student: Brief }[]
  nobody: Brief[]
  late: Brief[]
}

export function Team({ me }: { me: Me }) {
  const { data, problem } = useOffice<Data>('/api/team')
  const [share, setShare] = useState<Person | null>(null)
  if (!data) return <Loading problem={problem} />
  const people = [...data.people].sort((a, b) => Number(a.present) - Number(b.present) || b.waiting - a.waiting),
    away = data.people.filter((p) => !p.present && p.waiting > 0)
  return (
    <div className="page">
      <header className="title">
        <h1>{me.team ? `Team ${me.team}` : 'All teams'}</h1>
        <p>{`${some(data.people.filter((p) => p.present).length, 'counsellor')} here today.`}</p>
      </header>
      {away.map((p) => (
        <div key={p.id} className="notice">
          <p>{`${p.name} is away and ${some(p.waiting, 'student is', 'students are')} waiting, the longest for ${howLong(Date.now() - (p.oldest ?? Date.now()))}.`}</p>
          <button onClick={() => setShare(p)}>Share them out</button>
        </div>
      ))}
      {data.requests.length > 0 && (
        <section>
          <h2>Someone needs a full number</h2>
          <ul className="requests">
            {data.requests.map((r) => (
              <li key={r.id}>
                <div>
                  <p>
                    <b>
                      {Date.now() - r.askedAt < 6e4
                        ? `${r.asker} for ${r.student.name}`
                        : `${r.asker} for ${r.student.name}, ${howLong(Date.now() - r.askedAt)} ago`}
                    </b>
                  </p>
                  <p className="reason" translate="no">
                    “{r.reason}”
                  </p>
                </div>
                <div className="row">
                  <button
                    className="main"
                    onClick={() =>
                      void act(
                        () => post(`/api/numbers/${r.id}`, { allowed: true }),
                        `${r.asker.split(' ')[0]} can see it for one minute`,
                      )
                    }
                  >
                    Allow for a minute
                  </button>
                  <button onClick={() => void act(() => post(`/api/numbers/${r.id}`, { allowed: false }), 'Declined')}>
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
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
      <section>
        <h2>Counsellors</h2>
        <div className="tablebox">
          <table className="loads">
            <thead>
              <tr>
                <th>Name</th>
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
                  <td>
                    <button className="link" onClick={() => go(`students?owner=${p.id}`)}>
                      {p.name}
                    </button>
                    <small>
                      {p.languages.join(', ')} · {p.courses.join(', ')}
                    </small>
                  </td>
                  <td>
                    <span className="load" role="img" aria-label={`${p.open} of ${p.capacity}`}>
                      <i
                        style={{ width: `${Math.min(100, (p.open / p.capacity) * 100)}%` }}
                        className={p.open / p.capacity > 0.9 ? 'full' : ''}
                      />
                    </span>
                    {`${p.open} of ${p.capacity}`}
                  </td>
                  <td>{p.waiting}</td>
                  <td>{p.oldest ? <Waiting since={p.oldest} /> : ''}</td>
                  <td>{p.answeredToday}</td>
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2>Waiting for more than an hour</h2>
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
      </section>
      {share && (
        <Dialog title={`Share out the students of ${share.name}`} close={() => setShare(null)}>
          <p>
            {some(share.waiting, 'waiting student goes', 'waiting students go')} to colleagues who are here: same
            language first, then the same course, then whoever has the shortest list. Each file says why.
          </p>
          <button
            className="main"
            onClick={async () => {
              try {
                const r = await post(`/api/team/${share.id}/share`)
                did('share')
                tell(`${some(r.moved, 'student')} shared out`)
                setShare(null)
                void act(async () => {})
              } catch (e) {
                tell((e as Error).message, 'bad')
              }
            }}
          >
            <Icon name="check" />
            Share them out
          </button>
        </Dialog>
      )}
    </div>
  )
}
