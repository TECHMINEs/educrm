import { useState } from 'react'
import { post, recordOne } from './door.ts'
import { Icon, Loading, some, tell, useOffice } from './bits.tsx'
import { did } from './try.tsx'
import { Gates } from './gates.tsx'
import type { Attack, Result } from '../../core/attacks.ts'

/** Real attacks on the running office. The page shows what was sent, what came back, and what the log kept. */
export function BreakIn() {
  const { data, problem } = useOffice<{ attacks: Attack[] }>('/api/attacks')
  const [results, setResults] = useState<Record<string, Result>>({}),
    [busy, setBusy] = useState(''),
    [open, setOpen] = useState(''),
    [last, setLast] = useState('')
  if (!data) return <Loading problem={problem} />
  const run = async (id: string) => {
    setBusy(id)
    try {
      const captured = await recordOne()
      const r = await post<Result>(`/api/attacks/${id}`, { captured })
      did('breakin')
      setResults((x) => ({ ...x, [id]: r }))
      setOpen(id)
      setLast(id)
    } catch (e) {
      tell((e as Error).message, 'bad')
    }
    setBusy('')
  }
  const all = async () => {
    for (const a of data.attacks) await run(a.id)
    setOpen('')
  }
  const done = Object.values(results),
    held = done.filter((r) => r.held).length
  return (
    <div className="page breakin">
      <header className="title">
        <h1>Break-in room</h1>
        <p>Each button attacks this office for real, through the same door as everyone else. Pick one.</p>
        <button className="main" disabled={Boolean(busy)} onClick={() => void all()}>
          Run all twelve
        </button>
      </header>
      <div className="scene" tabIndex={0} role="group" aria-label="The way to the data">
        <Gates results={results} last={last} busy={busy} />
      </div>
      {done.length > 0 && (
        <p className={`score ${held === done.length ? '' : 'bad'}`} role="status">
          <Icon name={held === done.length ? 'lock' : 'x'} />
          {held === done.length
            ? `${some(done.length, 'break-in')} tried, none got in`
            : `${done.length - held} got in`}
        </p>
      )}
      <ul>
        {data.attacks.map((a) => {
          const r = results[a.id]
          return (
            <li key={a.id} className={r ? (r.held ? 'held' : 'fell') : ''}>
              <div className="row">
                <div>
                  <h2>{a.name}</h2>
                  <p>{a.story}</p>
                </div>
                {r && <p className="stamp small">{r.held ? 'Stopped' : 'Got in'}</p>}
                <button disabled={Boolean(busy)} onClick={() => void run(a.id)}>
                  {busy === a.id ? 'Trying…' : r ? 'Again' : 'Try it'}
                </button>
              </div>
              {r && open !== a.id && (
                <button className="link" onClick={() => setOpen(a.id)}>
                  Show what happened
                </button>
              )}
              {r && open === a.id && (
                <div className="evidence">
                  <table>
                    <thead>
                      <tr>
                        <th>What was sent</th>
                        <th>What came back</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.shots.map((s, i) => (
                        <tr key={i}>
                          <td>{s.sent}</td>
                          <td>
                            {s.status && <code className={s.status < 400 ? 'fine' : ''}>{s.status}</code>} {s.answer}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p>
                    <b>{a.rule}.</b> {r.proof}
                  </p>
                  {r.logged.length > 0 && (
                    <p className="kept">
                      In the log:{' '}
                      {r.logged
                        .slice(0, 3)
                        .map((l) => `${l.action}${l.detail ? ` (${l.detail})` : ''}`)
                        .join('; ')}
                      .
                    </p>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <section className="limits">
        <h2>What this can’t stop</h2>
        <p>
          A phone camera pointed at the screen. The photo shows masked contacts and a faint code that leads back to the
          person, computer and time. And anyone who has both the server and the office key can read everything, so keep
          the key somewhere else.
        </p>
      </section>
    </div>
  )
}
