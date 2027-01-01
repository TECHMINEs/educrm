import { useEffect, useRef, useState, type ReactNode } from 'react'
import { go, type Me } from './app.tsx'
import { get } from './door.ts'
import { Icon, Loading, Tile, channelName, clockTime, count, dayIn, some } from './bits.tsx'
import { Arches } from './mark.tsx'
import { Letters } from './people.tsx'
import { AskedByMany, Needs, type Asked, type Need } from './needs.tsx'
import type { Channel } from '../../core/types.ts'

type Desk = {
  id: number
  name: string
  present: boolean
  waiting: number
  late: number
  open: number
  capacity: number
  languages: string[]
}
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
  needs: Need[]
  asked: Asked[]
  questions: { answered: number; open: number }
  nobody: { waiting: number; late: number }
  log: { ok: boolean; entries: number; full: number } | null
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

/** What an item is about, and how much it presses. */
const kinds: Record<string, [string, string]> = {
  security: ['Security', 'alarm'],
  privacy: ['Privacy', ''],
  team: ['Team', ''],
  staff: ['Staff', 'calm'],
  settings: ['Answers', 'calm'],
  students: ['Students', 'calm'],
  channels: ['Channels', 'alarm'],
}
/** The whole office in one picture, with real data. Paper on a desk is a student who waits. */
export function Floor({ me, id = '' }: { me: Me; id?: string }) {
  const [d, setD] = useState<Data | null>(null),
    [problem, setProblem] = useState(''),
    [chosen, setChosen] = useState<Desk | null>(null),
    [line, setLine] = useState<ReactNode>(null),
    [all, setAll] = useState(false)
  const view = id === 'live' ? 'live' : 'desk'
  /** The desk or channel at which something has just happened, for two seconds. */
  const [lit, setLit] = useState<{ desk: number | null; channel: Channel; out: boolean } | null>(null)
  const seen = useRef({ last: 0, refused: 0 })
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
              setLit({ desk: n.owner, channel: n.channel, out: n.out })
              setTimeout(() => on && setLit(null), 2200)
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
    waiting = desks.reduce((n, x) => n + x.waiting, d.nobody.waiting),
    late = desks.reduce((n, x) => n + x.late, d.nobody.late)
  return (
    <div className="page floorpage">
      <header className="title">
        <h1>Overview</h1>
        <p>
          {me.person.role === 'lead' && me.team && (
            <>
              <span>{`Team ${me.team}`}</span>,{' '}
            </>
          )}
          {new Date().toLocaleDateString(document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            timeZone: 'Asia/Kolkata',
          })}
        </p>
        <div className="choices" role="group" aria-label="View">
          <button aria-pressed={view === 'desk'} onClick={() => go('office')}>
            Summary
          </button>
          <button aria-pressed={view === 'live'} onClick={() => go('office/live')}>
            Live floor
          </button>
        </div>
      </header>
      {d.setup && Object.values(d.setup).includes(false) && (
        <section className="firststeps">
          <header>
            <h2>Set up the office</h2>
            <p>{`${Object.values(d.setup).filter(Boolean).length} of ${Object.values(d.setup).length} done`}</p>
          </header>
          <ol>
            {(
              [
                ['staff', 'Make a team and add your counsellors', 'staff'],
                ['answers', 'Write your courses, fees and answers', 'settings'],
                ['computers', 'Register the computers at the counters', 'security/computers'],
                ['privacy', 'Name the person who answers questions about personal data', 'settings'],
                ['sms', 'Enter the SMS texts that you registered with the phone companies (DLT)', 'settings'],
                ['letterbox', 'Put up the letterbox, so that messages arrive. The guide “Settings” says how', ''],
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
      {view === 'desk' && desks.length > 0 && (
        <>
          <dl className="band">
            <div className={late || d.nobody.waiting ? 'warn' : ''}>
              <dt>
                <a href="#/students?only=waiting">Students waiting</a>
              </dt>
              <dd>
                {count(waiting)}
                <small>
                  {d.nobody.waiting
                    ? `${count(d.nobody.waiting)} of them without a counsellor`
                    : late
                      ? `${count(late)} of them for more than an hour`
                      : 'None for more than an hour'}
                </small>
              </dd>
            </div>
            <div>
              <dt>Questions answered today</dt>
              <dd>
                {count(d.questions.answered)}
                <small>{d.questions.open ? `${count(d.questions.open)} still open` : 'None open'}</small>
              </dd>
            </div>
            <div>
              <dt>Counsellors here</dt>
              <dd>
                {`${count(desks.filter((x) => x.present).length)} of ${count(desks.length)}`}
                <small>
                  {desks.every((x) => x.present)
                    ? 'Nobody is away'
                    : `${desks
                        .filter((x) => !x.present)
                        .slice(0, 2)
                        .map((x) => x.name)
                        .join(', ')} away`}
                </small>
              </dd>
            </div>
            <Arches />
          </dl>
          <div className="split">
            {d.advice.length > 0 ? (
              <section className="decide">
                <h2>Decisions</h2>
                <ul>
                  {(all ? d.advice : d.advice.slice(0, 3)).map((a) => {
                    const [name, look] = kinds[a.go.split(/[/?]/)[0]!] ?? ['Office', '']
                    return (
                      <li key={a.go + a.button}>
                        <span className={`tag ${look}`}>{name}</span>
                        <p>{a.text}</p>
                        <button className="small" onClick={() => go(a.go)}>
                          {a.button}
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {d.advice.length > 3 && (
                  <button className="link moredecisions" aria-expanded={all} onClick={() => setAll(!all)}>
                    {all ? 'Show the first three' : `Show all ${d.advice.length}`}
                  </button>
                )}
              </section>
            ) : (
              <section className="decide none">
                <h2>Decisions</h2>
                <p>Nothing waits for a decision.</p>
              </section>
            )}
            <Workload teams={d.teams} />
          </div>
          <div className="needsrow">
            <Needs list={d.needs} />
            <AskedByMany list={d.asked} me={me} />
          </div>
          <p className="quietline">
            <Icon name="shield" size={17} />
            {d.log ? (
              <span className={d.log.ok ? '' : 'problem'}>
                {d.log.ok ? 'Activity log checked, nothing was changed.' : 'The check of the activity log failed.'}{' '}
                {`${count(d.log.entries)} entries, all checked ${dayIn(d.log.full)} at ${clockTime(d.log.full)}`}
              </span>
            ) : (
              <span>Every refusal is in the log</span>
            )}
            <span className="gap" />
            <span>{`${count(d.refused)} turned away today`}</span>
            {me.person.role === 'manager' && <a href="#/security">Security</a>}
          </p>
        </>
      )}
      {view === 'live' && (
        <section className="live">
          <div className="plan">
            <div className="incoming">
              <h2>Coming in today</h2>
              <ul>
                {(['whatsapp', 'call', 'sms', 'email', 'webchat', 'video', 'walkin'] as Channel[]).map((c) => (
                  <li key={c} data-lit={lit?.channel === c || undefined}>
                    <Tile channel={c} />
                    <span>{channelName[c]}</span>
                    <b>{count(d.channels[c] ?? 0)}</b>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rooms">
              {d.teams
                .filter((team) => team.desks.length)
                .map((team) => (
                  <section key={team.id}>
                    <h2>
                      <span translate="no">{team.name}</span>{' '}
                      <small>{`${count(team.desks.reduce((n, x) => n + x.waiting, 0))} waiting`}</small>
                    </h2>
                    <ul>
                      {team.desks.map((x) => (
                        <li key={x.id}>
                          <button
                            className={`plain desk ${x.present ? '' : 'away'} ${x.late ? 'late' : ''}`}
                            aria-pressed={pick?.id === x.id}
                            data-lit={lit?.desk === x.id ? lit.channel : undefined}
                            onClick={() => setChosen(x)}
                          >
                            <Letters name={x.name} id={x.id} size={34} />
                            <b translate="no">{x.name}</b>
                            <span>
                              {!x.present ? 'Away' : x.waiting ? `${count(x.waiting)} waiting` : 'Nobody is waiting'}
                            </span>
                            <progress value={x.open} max={Math.max(1, x.capacity)} aria-label="Students" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
          </div>
          <div className="under">
            <p className="news" aria-live="off">
              {line ?? 'New messages show here as they arrive, and light up the desk that gets them.'}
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
        </section>
      )}
    </div>
  )
}

/** How full the desks of each team are, and who waits there. */
function Workload({ teams }: { teams: Data['teams'] }) {
  return (
    <section className="workload">
      <h2>Workload by team</h2>
      <ul>
        {teams
          .filter((t) => t.desks.length)
          .map((team) => {
            const open = team.desks.reduce((n, x) => n + x.open, 0),
              room = team.desks.reduce((n, x) => n + x.capacity, 0),
              waiting = team.desks.reduce((n, x) => n + x.waiting, 0),
              late = team.desks.some((x) => x.late)
            return (
              <li key={team.id}>
                <button className="plain" onClick={() => go('team')}>
                  <b translate="no">{team.name}</b>
                  <span>{`${count(open)} of ${count(room)} students`}</span>
                  <progress value={open} max={Math.max(1, room)} aria-label={team.name} />
                  <small className={late ? 'late' : ''}>
                    {waiting ? `${count(waiting)} waiting` : 'Nobody is waiting'}
                  </small>
                </button>
              </li>
            )
          })}
      </ul>
    </section>
  )
}
