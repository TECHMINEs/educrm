import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Rescue } from './rescue.tsx'
import { go, type Me } from './app.tsx'
import {
  Empty,
  Icon,
  Loading,
  Tile,
  channelName,
  clockTime,
  count,
  dayOf,
  some,
  topicName,
  useOffice,
  type Brief,
} from './bits.tsx'
import { Letters } from './people.tsx'
import { Student } from './student.tsx'
import { oneAtATime } from './touch.ts'
import { asksOf, reasonOf, timeOf, type Row } from './why.tsx'
import { keysOn } from './keys.ts'

type Queue = {
  /** What to do now, first things first. The office works out the order, and the next student is the next one here. */
  work: Row[]
  workCount: number
  waitingCount: number
  planned: Row[]
  parents: Brief[]
  parentsCount: number
  /** Written, and waiting for its hour. */
  scheduled: (Brief & { goesAt: number })[]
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

/** The counsellor's whole day in one order. Each student has one reason to stand where they stand, and after each answer the next one is a click away. */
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
      const s = data.work[0] ?? data.planned[0]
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
    const s = data.work.find((x) => x.name === wanted)
    wanted = ''
    if (s) open(s.id)
  })
  const open = (n: number | null) => {
    if (n) lastChosen.current = n
    setChosen(n)
    go(n ? `today/${n}` : 'today')
  }
  const inList = data ? [...data.work, ...data.planned] : [],
    here = useRef<{ list: Row[]; chosen: number | null }>({ list: [], chosen: null })
  here.current = { list: inList, chosen }
  // J and K go through the list, R writes. Whoever writes, or has a window open, writes letters and nothing else.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!keysOn() || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.repeat) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, dialog, [contenteditable]') || document.querySelector('dialog[open]'))
        return
      const { list, chosen } = here.current,
        i = list.findIndex((s) => s.id === chosen),
        to = e.key === 'j' ? list[i + 1] : e.key === 'k' ? list[i - 1] : undefined
      if (to) {
        e.preventDefault()
        open(to.id)
        requestAnimationFrame(() =>
          document.querySelector(`.queue [data-student="${to.id}"]`)?.scrollIntoView({ block: 'nearest' }),
        )
      }
      if (e.key === 'r') {
        e.preventDefault()
        document.querySelector<HTMLTextAreaElement>('.write textarea')?.focus()
      }
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])
  if (!data) return <Loading problem={problem} />
  const next = [...inList, ...data.quiet.list].find((s) => s.id !== chosen)
  const row = (s: Row, kind: 'work' | 'later' | 'other' = 'work') => {
    const asks = s.why && ['waiting', 'new'].includes(s.why.key) ? asksOf(s) : [],
      many = s.openQuestionCount ?? asks.length,
      time =
        kind === 'later'
          ? { text: dayOf(s.goesAt!) === 'Today' ? clockTime(s.goesAt!) : dayOf(s.goesAt!), late: false }
          : timeOf(s),
      reason = kind === 'later' ? 'Answer is written' : reasonOf(s)
    return (
      <li key={s.id}>
        <button data-student={s.id} data-why={s.why?.key} aria-current={s.id === chosen} onClick={() => open(s.id)}>
          <Letters name={s.name} id={s.id} size={36} />
          <span className="who2">
            <b translate="no">{s.name}</b>
            <span
              className={`due ${time.late ? 'late' : ''}`}
              title={
                s.why?.key === 'new'
                  ? 'In this office, a first answer within 30 minutes clearly goes together with applications.'
                  : undefined
              }
            >
              {time.text}
            </span>
            <small>
              {many > 1 ? (
                <em title={`${many} open questions`}>{many}</em>
              ) : (
                <span className="tint" data-channel={s.why?.key === 'here' ? 'walkin' : (s.lastChannel ?? 'office')}>
                  <Icon name={s.why?.key === 'here' ? 'walkin' : (s.lastChannel ?? 'office')} size={14} />
                </span>
              )}
              <span>
                {many > 1 && asks.length ? (
                  asks.map((a, i) => (
                    <Fragment key={a}>
                      {i > 0 && ', '}
                      <i>{a}</i>
                    </Fragment>
                  ))
                ) : (
                  <>
                    <i>
                      {reason || (s.topic ? (topicName[s.topic] ?? s.topic) : channelName[s.lastChannel ?? 'office'])}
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
  /** Nobody has to do anything for these now, so they stand folded. The number stays in sight. */
  const folded = (name: string, about: string, n: number, rows: ReactNode) =>
    n > 0 && (
      <details className="folded">
        <summary title={about}>
          {name} <small>{count(n)}</small>
          <Icon name="down" size={14} />
        </summary>
        <ul>{rows}</ul>
      </details>
    )
  return (
    <div className={`today ${chosen ? 'chosen' : ''}`}>
      <section className="queue" aria-label="Students waiting">
        <header>
          <div>
            <h1>{data.workCount ? `${count(data.workCount)} to do now` : 'Nothing to do now'}</h1>
            <p>
              {data.waitingCount > 0 ? (
                <i title="Students who wait for an answer">{`${count(data.waitingCount)} waiting`}</i>
              ) : (
                <i>{data.answeredToday > 0 ? `${count(data.answeredToday)} answered today` : 'Nobody is waiting'}</i>
              )}
            </p>
          </div>
        </header>
        <Rescue place="today" />
        {data.work.length ? <ul>{data.work.map((s) => row(s))}</ul> : <Empty>Everyone has an answer. Good work.</Empty>}
        {data.workCount > data.work.length && (
          <p className="more">{some(data.workCount - data.work.length, 'more student')} after these.</p>
        )}
        {data.planned.length > 0 && (
          <>
            <h2>
              Later today <small>{data.planned.length}</small>
            </h2>
            <ul>{data.planned.map((s) => row(s))}</ul>
          </>
        )}
        {folded(
          'Goes out later',
          'Written and scheduled. You can still cancel before it sends.',
          data.scheduled.length,
          data.scheduled.map((s) => row(s, 'later')),
        )}
        {folded(
          'Waiting for a parent to agree',
          'Under 18. Nobody may write or call before a parent has agreed.',
          data.parentsCount,
          data.parents.map((s) =>
            row({ ...s, why: { key: 'parent', at: s.waitingSince!, band: 8, also: [] } }, 'other'),
          ),
        )}
        {folded(
          'Gone quiet',
          'Replied earlier, with no response or follow-up scheduled since. The furthest along come first.',
          data.quiet.count,
          data.quiet.list.map((s) => row(s, 'other')),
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
              <p>
                New enquiries from WhatsApp, calls, SMS, email, web chat, video, or walk-ins appear here automatically.
              </p>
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
