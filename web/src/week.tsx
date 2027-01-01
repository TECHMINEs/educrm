import { useEffect, useState } from 'react'
import type { Week as Plan } from '../../core/week.ts'
import type { Me } from './app.tsx'
import { go } from './app.tsx'
import { Icon, Loading, clockTime, dateOf, useOffice } from './bits.tsx'
import { Student } from './student.tsx'

const hourOf = (t: number) => new Date(t + 5.5 * 3600e3).getUTCHours()
const weekday = (t: number) => new Date(t).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' })
const names = { call: 'Call', visit: 'Visit', step: 'To do' } as const
const signs = { call: 'call', visit: 'walkin', step: 'note' } as const

/** Which week was looked at, for whoever comes back from a file. No name is kept. */
const kept = { who: 0, away: 0, every: false }
/** The week at one look: who is called, who comes, what else is planned, and what waits for a yes. */
export function Week({ me, id }: { me: Me; id: string }) {
  const [away, turn] = useState(kept.who === me.person.id ? kept.away : 0),
    // A counsellor has a handful of plans. In a whole office, the calls and visits are what has an hour of its own.
    [every, choose] = useState(kept.who === me.person.id ? kept.every : me.person.role === 'counsellor'),
    keep = (a: number, e: boolean) => {
      Object.assign(kept, { who: me.person.id, away: a, every: e })
      turn(a)
      choose(e)
    },
    setAway = (a: number) => keep(a, every),
    setEvery = (e: boolean) => keep(away, e),
    { data, problem } = useOffice<Plan>(`/api/week?away=${away}&every=${every ? 1 : 0}`)
  // On a phone the days stand under each other. The page begins with today.
  const there = Boolean(data)
  useEffect(() => {
    if (there && !id && matchMedia('(max-width: 760px)').matches)
      document.querySelector('.sevendays .isnow')?.scrollIntoView({ block: 'start' })
  }, [there, id])
  if (id)
    return (
      <div className="single">
        <button className="plain" onClick={() => go('week')}>
          <Icon name="back" />
          The week
        </button>
        <Student key={id} me={me} id={Number(id)} />
      </div>
    )
  if (!data) return <Loading problem={problem} />
  const today = data.days.find((d) => data.now >= d.at && data.now < d.at + 864e5),
    { calls, visits, asked: waits } = data,
    // The usual office day, and longer if somebody planned earlier or later.
    all = data.days.flatMap((d) => d.list.map((x) => hourOf(x.at))),
    from = Math.min(9, ...all),
    hours = Array.from({ length: Math.max(17, ...all) - from + 1 }, (_, i) => from + i)
  return (
    <div className="page">
      <header className="title">
        <h1>{away === 0 ? 'This week' : away === 1 ? 'Next week' : away === -1 ? 'Last week' : 'Week'}</h1>
        <p>{`${dateOf(data.from)} to ${dateOf(data.days[6]!.at)}`}</p>
        <span className="turn">
          <button
            className="square"
            aria-label="The week before"
            title="The week before"
            onClick={() => setAway(away - 1)}
          >
            <Icon name="back" size={16} />
          </button>
          {away !== 0 && <button onClick={() => setAway(0)}>This week</button>}
          <button
            className="square"
            aria-label="The week after"
            title="The week after"
            onClick={() => setAway(away + 1)}
          >
            <Icon name="next" size={16} />
          </button>
        </span>
      </header>
      <div className="weeksum">
        <span className="choices">
          <button aria-pressed={!every} onClick={() => setEvery(false)}>
            Calls and visits
          </button>
          <button aria-pressed={every} onClick={() => setEvery(true)}>
            Everything
          </button>
        </span>
        <span>{calls === 1 ? '1 call' : `${calls} calls`}</span>
        <span>{visits === 1 ? '1 visit' : `${visits} visits`}</span>
        {waits > 0 && <span>{waits === 1 ? '1 unconfirmed time' : `${waits} unconfirmed times`}</span>}
        {data.before > 0 && (
          <button className="link" onClick={() => setAway(away - 1)}>
            {data.before === 1 ? '1 plan from before' : `${data.before} plans from before`}
          </button>
        )}
      </div>
      <div className="sevendays" style={{ '--hours': hours.length } as React.CSSProperties}>
        <ol className="clock" aria-hidden="true">
          {hours.map((h, i) => (
            <li key={h} style={{ gridRow: i + 2 }}>
              {`${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`}
            </li>
          ))}
        </ol>
        {data.days.map((d) => (
          <section
            key={d.date}
            className={`${d.at === today?.at ? 'isnow' : ''} ${d.open ? '' : 'shut'} ${d.list.length ? '' : 'none'}`}
            aria-label={`${weekday(d.at)}, ${dateOf(d.at)}`}
          >
            <h2>
              <span>{weekday(d.at)}</span> <b>{dateOf(d.at)}</b>
            </h2>
            {!d.open && <p className="off">{d.off ? <span translate="no">{d.off}</span> : 'Closed'}</p>}
            {hours.map((h, i) => {
              const here = d.list.filter((x) => hourOf(x.at) === h)
              return (
                <ul
                  key={h}
                  style={{ gridRow: i + 2 }}
                  className={`${here.length ? '' : 'free'} ${d.at === today?.at && h === hourOf(data.now) ? 'thishour' : ''}`}
                >
                  {here.map((x) => (
                    <li key={`${x.id}.${x.asked}`} className={x.at < data.now ? 'gone' : ''}>
                      <button className={x.asked ? 'waits' : ''} onClick={() => go(`week/${x.id}`)}>
                        <span className="when">
                          <span className="tint" data-channel={signs[x.what]} title={names[x.what]}>
                            <Icon name={signs[x.what]} size={13} />
                          </span>
                          <time>{clockTime(x.at)}</time>
                        </span>
                        <b translate="no">{x.name}</b>
                        {x.step ? <small translate="no">{x.step}</small> : <small>{x.course}</small>}
                        {me.person.role !== 'counsellor' && x.owner && <small translate="no">{x.owner}</small>}
                        {x.asked && (
                          <small className="state">
                            {
                              {
                                going: 'On its way',
                                offered: 'Waits for a yes',
                                agreed: 'Said yes. Put it into the plan',
                                check: 'Please read the reply',
                              }[x.state ?? 'offered']
                            }
                          </small>
                        )}
                        {x.clash && <small className="state bad">Two at the same time</small>}
                        {x.closed && <small className="state">Office closed then</small>}
                      </button>
                    </li>
                  ))}
                </ul>
              )
            })}
            {d.more > 0 && <p className="off">{`${d.more} more`}</p>}
            {d.open && !d.list.length && <p className="off">Nothing planned</p>}
          </section>
        ))}
      </div>
    </div>
  )
}
