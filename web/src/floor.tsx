import { useEffect, useRef, useState, type ReactNode } from 'react'
import { go, type Me } from './app.tsx'
import { get } from './door.ts'
import { Icon, Loading, channelName, clockTime, count, some } from './bits.tsx'
import { Building, type Desk, fly } from './building.tsx'
import type { Channel } from '../../core/types.ts'

type Data = {
  teams: { id: number; name: string; mine: boolean; desks: Desk[] }[]
  last: number
  news: {
    id: number
    channel: Channel
    out: boolean
    ref: string
    owner: number | null
    why: string
    hidden: boolean
  }[]
  channels: Record<string, number>
  refused: number
  lastRefused: { id: number; at: number; detail: string } | null
  advice: { text: string; button: string; go: string }[]
  entries: number
  computers: number
  setup: {
    staff: boolean
    answers: boolean
    sms: boolean
    computers: boolean
    privacy: boolean
    letterbox: boolean
  } | null
}

/** The whole office in one picture, with real data. Paper on a desk is a student who waits. */
export function Floor({ me }: { me: Me }) {
  const [d, setD] = useState<Data | null>(null),
    [problem, setProblem] = useState(''),
    [chosen, setChosen] = useState<Desk | null>(null),
    [line, setLine] = useState<ReactNode>(null)
  const air = useRef<SVGGElement>(null),
    seen = useRef({ last: 0, refused: 0 })
  useEffect(() => {
    let on = true,
      timer = 0
    const beat = async () => {
      try {
        const x = await get<Data>(`/api/floor${seen.current.last ? `?since=${seen.current.last}` : ''}`)
        if (!on) return
        const first = !seen.current.last
        setD(x)
        setProblem('')
        if (!first) {
          const names = new Map(x.teams.flatMap((t) => t.desks).map((p) => [p.id, p.name]))
          x.news.forEach((n, i) =>
            setTimeout(() => {
              if (!on) return
              fly(air.current, x.teams, n)
              setLine(
                <>
                  <b>{channelName[n.channel]}</b>{' '}
                  {n.out ? (
                    <>
                      answer from {names.get(n.owner!) ?? 'the office'} to {n.ref}
                    </>
                  ) : (
                    <>
                      from {n.ref}, to {names.get(n.owner!) ?? 'nobody yet'}
                      {n.hidden ? '. A number in it was hidden' : ''}
                    </>
                  )}
                </>,
              )
            }, i * 500),
          )
          if (x.lastRefused && x.lastRefused.id > seen.current.refused)
            setLine(
              <>
                <b className="stopword">Turned away:</b> {x.lastRefused.detail}
              </>,
            )
        }
        seen.current = { last: x.last, refused: x.lastRefused?.id ?? 0 }
      } catch (e) {
        if (on) setProblem((e as Error).message)
      }
      if (on) timer = window.setTimeout(beat, 1800)
    }
    void beat()
    return () => {
      on = false
      clearTimeout(timer)
    }
  }, [])
  if (!d) return <Loading problem={problem} />
  const desks = d.teams.flatMap((t) => t.desks),
    pick = chosen && desks.find((x) => x.id === chosen.id),
    waiting = desks.reduce((n, x) => n + x.waiting, 0),
    late = desks.reduce((n, x) => n + x.late, 0)
  return (
    <div className="page floorpage">
      <header className="title">
        <h1>{waiting ? `${some(waiting, 'student')} waiting` : 'Nobody is waiting'}</h1>
        <p>{`${late ? `${count(late)} of them for more than an hour. ` : ''}Each sheet of paper on a desk is one student.`}</p>
      </header>
      {d.setup && Object.values(d.setup).includes(false) && (
        <section className="firststeps">
          <h2>First steps</h2>
          <ol>
            {(
              [
                ['staff', 'Make a team and add your counsellors', 'staff'],
                ['answers', 'Write your courses, fees and answers', 'settings'],
                ['computers', 'Register the computers at the counters', 'security'],
                ['privacy', 'Name the person who answers questions about personal data', 'settings'],
                ['sms', 'Enter the SMS texts that you registered with the phone companies (DLT)', 'settings'],
                ['letterbox', 'Put up the letterbox, so that messages arrive. See docs/SETTINGS.md', ''],
              ] as const
            ).map(([k, text, to]) => (
              <li key={k} className={d.setup![k] ? 'done' : ''}>
                {d.setup![k] ? <Icon name="check" /> : <i />}
                <p>{text}</p>
                {!d.setup![k] && to && (
                  <button className="small" onClick={() => go(to)}>
                    Do it now
                  </button>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
      {d.advice.length > 0 && (
        <ul className="advice" aria-label="Worth doing now">
          {d.advice.map((a) => (
            <li key={a.go + a.button}>
              <p>{a.text}</p>
              <button className="small" onClick={() => go(a.go)}>
                {a.button}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="scene">
        <Building
          teams={d.teams}
          channels={d.channels}
          refused={d.refused}
          entries={d.entries}
          computers={d.computers}
          manager={me.person.role === 'manager'}
          chosen={pick?.id}
          choose={setChosen}
          go={go}
          air={air}
        />
      </div>
      <div className="under">
        <p className="news" aria-live="off">
          {line ?? 'Letters arrive on the left, are locked in the letterbox, and go up to a desk.'}
        </p>
        {pick ? (
          <p className="who3">
            <b>{pick.name}</b>{' '}
            {pick.present
              ? `has ${some(pick.waiting, 'student')} waiting and ${pick.open} of ${pick.capacity} in all. Speaks ${pick.languages.join(', ')}.`
              : `is away. ${some(pick.waiting, 'student')} ${pick.waiting === 1 ? 'waits' : 'wait'} on the desk.`}{' '}
            <button className="small" onClick={() => go(`students?owner=${pick.id}`)}>
              Open these students
            </button>
          </p>
        ) : (
          d.lastRefused && (
            <p className="who3">
              <b className="stopword">{some(d.refused, 'time')} turned away today.</b> Last at{' '}
              {clockTime(d.lastRefused.at)}: {d.lastRefused.detail}.
            </p>
          )
        )}
      </div>
    </div>
  )
}
