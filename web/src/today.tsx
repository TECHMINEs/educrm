import { useEffect, useState } from 'react'
import { go, type Me } from './app.tsx'
import {
  Empty,
  Icon,
  Loading,
  Waiting,
  channelName,
  clockTime,
  dayOf,
  howLong,
  some,
  topicName,
  useOffice,
  type Brief,
} from './bits.tsx'
import { Letters } from './people.tsx'
import { Student } from './student.tsx'

type Queue = {
  waiting: (Brief & { quickUntil?: number | null })[]
  waitingCount: number
  parents: Brief[]
  parentsCount: number
  due: Brief[]
  dueCount: number
  quiet: { list: Brief[]; count: number }
  answeredToday: number
  open: number
  enrolled: number
}
export const about = (s: Brief) => [s.course, s.city].filter(Boolean).join(', ') || s.ref

/** The counsellor's whole day: who waits longest is on top, and after each answer the next one is a click away. */
export function Today({ me, id, openWalkIn }: { me: Me; id: string; openWalkIn: () => void }) {
  const { data, problem } = useOffice<Queue>('/api/queue')
  const [chosen, setChosen] = useState<number | null>(Number(id) || null)
  useEffect(() => {
    if (id) setChosen(Number(id))
  }, [id])
  useEffect(() => {
    if (data && !chosen) {
      const s = data.waiting[0] ?? data.due[0]
      if (s && innerWidth > 900) {
        setChosen(s.id)
        history.replaceState(null, '', `#/today/${s.id}`)
        dispatchEvent(new Event('hashchange'))
      }
    }
  }, [data, chosen])
  if (!data) return <Loading problem={problem} />
  const next =
    data.waiting.find((s) => s.id !== chosen) ??
    data.due.find((s) => s.id !== chosen) ??
    data.quiet.list.find((s) => s.id !== chosen)
  const open = (n: number | null) => {
    setChosen(n)
    go(n ? `today/${n}` : 'today')
  }
  const row = (s: Brief & { quickUntil?: number | null }, due?: boolean, quiet?: boolean) => (
    <li key={s.id}>
      <button aria-current={s.id === chosen} onClick={() => open(s.id)}>
        <Letters name={s.name} id={s.id} channel={s.lastChannel ?? 'office'} />
        <span className="who2">
          <b>{s.name}</b>
          <small>{about(s)}</small>
          <small className="topic">
            {quiet
              ? `${s.stage}${s.topic ? `, asked: ${topicName[s.topic] ?? s.topic}` : ''}`
              : due
                ? s.nextStep
                : s.needsParent
                  ? 'Under 18'
                  : s.lastChannel === 'call'
                    ? 'Missed call'
                    : s.topic
                      ? `${channelName[s.lastChannel ?? 'office']}: ${topicName[s.topic] ?? s.topic}`
                      : channelName[s.lastChannel ?? 'office']}
          </small>
          {s.quickUntil && s.quickUntil > Date.now() && (
            <small
              className="quick"
              title="In this office, a first answer within 30 minutes clearly goes together with applications."
            >
              {`New: ${Math.max(1, Math.ceil((s.quickUntil - Date.now()) / 6e4))} min for a quick first answer`}
            </small>
          )}
        </span>
        {quiet ? (
          <span className="due">{howLong(Date.now() - s.lastAt)}</span>
        ) : due ? (
          <span className="due">{dayOf(s.nextAt!) === 'Today' ? clockTime(s.nextAt!) : dayOf(s.nextAt!)}</span>
        ) : s.needsParent ? (
          <span className="due">{howLong(Date.now() - s.waitingSince!)}</span>
        ) : (
          <Waiting since={s.waitingSince!} />
        )}
      </button>
    </li>
  )
  return (
    <div className={`today ${chosen ? 'chosen' : ''}`}>
      <section className="queue" aria-label="Students waiting">
        <header>
          <h1>{data.waitingCount ? `${some(data.waitingCount, 'student')} waiting` : 'Nobody is waiting'}</h1>
          <button className="main" onClick={openWalkIn}>
            <Icon name="plus" />
            Walk-in
          </button>
          {data.answeredToday > 0 && <small>{`${some(data.answeredToday, 'student')} answered today`}</small>}
        </header>
        {data.waiting.length ? (
          <ul>{data.waiting.map((s) => row(s))}</ul>
        ) : (
          <Empty>Everyone has an answer. Good work.</Empty>
        )}
        {data.waitingCount > data.waiting.length && (
          <p className="more">{some(data.waitingCount - data.waiting.length, 'more student')} after these.</p>
        )}
        {data.due.length > 0 && (
          <>
            <h2>
              Planned up to today <small>{data.dueCount}</small>
            </h2>
            <ul>{data.due.map((s) => row(s, true))}</ul>
          </>
        )}
        {data.quiet.list.length > 0 && (
          <>
            <h2 title="They asked, got an answer, and then stopped writing. Nothing is planned.">
              Gone quiet <small>{data.quiet.count}</small>
            </h2>
            <ul>{data.quiet.list.map((s) => row(s, false, true))}</ul>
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
          <Empty>Choose a student on the left.</Empty>
        </section>
      )}
    </div>
  )
}
