import { Fragment, useEffect, useRef, useState } from 'react'
import { Rescue } from './rescue.tsx'
import { go, type Me } from './app.tsx'
import {
  Empty,
  Icon,
  Loading,
  Tile,
  Waiting,
  channelName,
  clockTime,
  count,
  dayOf,
  howLong,
  some,
  topicName,
  useOffice,
  type Brief,
} from './bits.tsx'
import { Letters } from './people.tsx'
import { Student } from './student.tsx'
import { oneAtATime } from './touch.ts'

type Queue = {
  waiting: (Brief & { quickUntil?: number | null; open?: string[] })[]
  waitingCount: number
  parents: Brief[]
  parentsCount: number
  /** Written, and waiting for its hour. */
  scheduled: (Brief & { goesAt: number })[]
  due: Brief[]
  dueCount: number
  quiet: { list: Brief[]; count: number }
  answeredToday: number
  open: number
  enrolled: number
}
export const about = (s: Brief) => [s.course, s.city].filter(Boolean).join(', ') || s.ref

/** Practice: a thing to try opens the student that it is about. */
let wanted = ''
export const pick = (name: string) => {
  wanted = name
  dispatchEvent(new Event('educrm-pick'))
}

/** The counsellor's whole day: who waits longest is on top, and after each answer the next one is a click away. */
export function Today({ me, id, openWalkIn }: { me: Me; id: string; openWalkIn: () => void }) {
  const { data, problem } = useOffice<Queue>('/api/queue')
  const [chosen, setChosen] = useState<number | null>(Number(id) || null),
    lastChosen = useRef<number | null>(Number(id) || null)
  useEffect(() => {
    const nextId = Number(id) || null
    if (nextId) {
      lastChosen.current = nextId
      setChosen(nextId)
      return
    }
    // Browser Back to #/today restores the list on narrow screens instead of trapping the old file open.
    if (oneAtATime()) {
      setChosen(null)
      const backTo = lastChosen.current
      if (backTo)
        requestAnimationFrame(() =>
          document.querySelector<HTMLButtonElement>(`.queue li button[data-student="${backTo}"]`)?.focus(),
        )
    }
  }, [id])
  useEffect(() => {
    if (data && !chosen && !id) {
      const s = data.waiting[0] ?? data.due[0]
      if (s && !oneAtATime()) {
        lastChosen.current = s.id
        setChosen(s.id)
        history.replaceState(null, '', `#/today/${s.id}`)
        dispatchEvent(new Event('hashchange'))
      }
    }
  }, [data, chosen, id])
  const [, looked] = useState(0)
  useEffect(() => {
    const f = () => looked((n) => n + 1)
    addEventListener('educrm-pick', f)
    return () => removeEventListener('educrm-pick', f)
  }, [])
  useEffect(() => {
    if (!wanted || !data) return
    const s = data.waiting.find((x) => x.name === wanted)
    wanted = ''
    if (s) open(s.id)
  })
  const open = (n: number | null) => {
    if (n) lastChosen.current = n
    setChosen(n)
    go(n ? `today/${n}` : 'today')
  }
  if (!data) return <Loading problem={problem} />
  const next =
    data.waiting.find((s) => s.id !== chosen) ??
    data.due.find((s) => s.id !== chosen) ??
    data.quiet.list.find((s) => s.id !== chosen)
  type Row = Brief & { quickUntil?: number | null; open?: string[]; goesAt?: number }
  const row = (s: Row, kind: 'waits' | 'due' | 'later' | 'quiet' = 'waits') => {
    const asks = kind === 'waits' && !s.needsParent ? (s.open ?? []).map((t) => topicName[t] ?? 'Another question') : []
    return (
      <li key={s.id}>
        <button data-student={s.id} aria-current={s.id === chosen} onClick={() => open(s.id)}>
          <Letters name={s.name} id={s.id} size={36} />
          <span className="who2">
            <b translate="no">{s.name}</b>
            {kind === 'quiet' ? (
              <span className="due">{howLong(Date.now() - s.lastAt)}</span>
            ) : kind === 'later' ? (
              <span className="due">{dayOf(s.goesAt!) === 'Today' ? clockTime(s.goesAt!) : dayOf(s.goesAt!)}</span>
            ) : kind === 'due' ? (
              <span className={`due ${s.nextAt! < Date.now() ? 'late' : ''}`}>
                {dayOf(s.nextAt!) === 'Today' ? clockTime(s.nextAt!) : dayOf(s.nextAt!)}
              </span>
            ) : s.quickUntil && s.quickUntil > Date.now() ? (
              <span
                className="due late"
                title="In this office, a first answer within 30 minutes clearly goes together with applications."
              >
                {`${Math.max(1, Math.ceil((s.quickUntil - Date.now()) / 6e4))} min left`}
              </span>
            ) : s.needsParent ? (
              <span className="due">{howLong(Date.now() - s.waitingSince!)}</span>
            ) : (
              <Waiting since={s.waitingSince!} />
            )}
            <small>
              {asks.length > 1 ? (
                <em title={`${asks.length} open questions`}>{asks.length}</em>
              ) : (
                <span className="tint" data-channel={s.lastChannel ?? 'office'}>
                  <Icon name={s.lastChannel ?? 'office'} size={14} />
                </span>
              )}
              <span>
                {asks.length > 1 ? (
                  asks.map((a, i) => (
                    <Fragment key={a}>
                      {i > 0 && ', '}
                      <i>{a}</i>
                    </Fragment>
                  ))
                ) : (
                  <>
                    <i>
                      {kind === 'due'
                        ? s.nextStep
                        : kind === 'later'
                          ? 'Answer is written'
                          : s.needsParent && kind !== 'quiet'
                            ? 'Under 18'
                            : s.lastChannel === 'call' && kind === 'waits' && !asks.length
                              ? 'Missed call'
                              : (asks[0] ??
                                (s.topic ? (topicName[s.topic] ?? s.topic) : channelName[s.lastChannel ?? 'office']))}
                    </i>
                    {s.course && <i translate="no">{`, ${s.course}`}</i>}
                  </>
                )}
              </span>
            </small>
          </span>
        </button>
      </li>
    )
  }
  return (
    <div className={`today ${chosen ? 'chosen' : ''}`}>
      <section className="queue" aria-label="Students waiting">
        <header>
          <div>
            <h1>{data.waitingCount ? `${count(data.waitingCount)} waiting` : 'Nobody is waiting'}</h1>
            {(data.waitingCount > 0 || data.answeredToday > 0) && (
              <p>{data.answeredToday > 0 ? `${count(data.answeredToday)} answered today` : 'Longest wait first'}</p>
            )}
          </div>
          <button onClick={openWalkIn}>
            <Icon name="plus" />
            Walk-in
          </button>
        </header>
        <Rescue place="today" />
        {data.waiting.length ? (
          <ul>{data.waiting.map((s) => row(s))}</ul>
        ) : (
          <Empty>Everyone has an answer. Good work.</Empty>
        )}
        {data.waitingCount > data.waiting.length && (
          <p className="more">{some(data.waitingCount - data.waiting.length, 'more student')} after these.</p>
        )}
        {data.scheduled.length > 0 && (
          <>
            <h2 title="Written and scheduled. You can still cancel before it sends.">
              Scheduled <small>{data.scheduled.length}</small>
            </h2>
            <ul>{data.scheduled.map((s) => row(s, 'later'))}</ul>
          </>
        )}
        {data.due.length > 0 && (
          <>
            <h2>
              Planned <small>{data.dueCount}</small>
            </h2>
            <ul>{data.due.map((s) => row(s, 'due'))}</ul>
          </>
        )}
        {data.quiet.list.length > 0 && (
          <>
            <h2 title="Replied earlier, with no response or follow-up scheduled since.">
              Needs follow-up <small>{data.quiet.count}</small>
            </h2>
            <ul>{data.quiet.list.map((s) => row(s, 'quiet'))}</ul>
          </>
        )}
        {data.parents.length > 0 && (
          <>
            <h2>
              Waiting for a parent to agree <small>{data.parentsCount}</small>
            </h2>
            <ul>{data.parents.map((s) => row(s))}</ul>
          </>
        )}
      </section>
      {chosen ? (
        <Student
          key={chosen}
          me={me}
          id={chosen}
          next={next}
          openNext={next ? () => open(next.id) : undefined}
          back={() => open(null)}
        />
      ) : (
        <section className="student nobody">
          {data.open || data.quiet.count || data.parentsCount ? (
            <Empty>Choose a student on the left.</Empty>
          ) : (
            <div className="firstday">
              <p className="ways">
                {['whatsapp', 'call', 'sms', 'email', 'webchat', 'video', 'walkin'].map((c) => (
                  <Tile key={c} channel={c} />
                ))}
              </p>
              <h2>No students yet</h2>
              <p>New enquiries from WhatsApp, calls, SMS, email, web chat, video, or walk-ins appear here automatically.</p>
              <button className="main" onClick={openWalkIn}>
                <Icon name="plus" size={16} />
                Someone is at the desk
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
