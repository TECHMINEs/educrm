import type { ReactNode } from 'react'
import type { Why } from '../../core/desk.ts'
import { post } from './door.ts'
import { Icon, act, clockTime, dayIn, dayOf, howLong, topicName, type Brief } from './bits.tsx'
import type { Drafted } from './composer.tsx'
import type { File } from './student.tsx'

export type { Why }
export type Row = Brief & {
  why?: Why | null
  quickUntil?: number | null
  open?: string[]
  openQuestionCount?: number
  goesAt?: number
}
export const asksOf = (s: Row) => (s.open ?? []).map((t) => topicName[t] ?? 'Another question')
const at = (t: number) => (dayOf(t) === 'Today' ? clockTime(t) : dayOf(t))

/** The reason in a few words. The list and Find say the same. */
export function reasonOf(s: Row): string {
  const w = s.why,
    asks = asksOf(s)
  switch (w?.key) {
    case 'here':
      return 'At the desk now'
    case 'missed':
      return `Missed: ${s.nextStep}`
    case 'failed':
      return 'The answer did not arrive'
    case 'application':
      return w.about!
    case 'late':
    case 'planned':
      return s.nextStep
    case 'parent':
      return 'Under 18'
    case 'quiet':
      return 'Gone quiet'
  }
  return w?.call ? 'Missed call' : (asks[0] ?? '')
}
/** Beside the name: how long it has been, or for when it was planned. Late is what somebody waits for. */
export function timeOf(s: Row): { text: string; late: boolean } {
  const w = s.why,
    now = Date.now()
  if (!w) return { text: howLong(now - s.lastAt), late: false }
  if (w.key === 'new') return { text: `${Math.max(1, Math.ceil((w.at - now) / 6e4))} min left`, late: true }
  if (['missed', 'late', 'application', 'planned'].includes(w.key)) return { text: at(w.at), late: w.at < now }
  const ago = howLong(now - w.at)
  return { text: ago === 'now' ? 'just now' : ago, late: ['waiting', 'failed'].includes(w.key) && now - w.at > 36e5 }
}

const tomorrowAt = (hour: number) => {
  const india = 5.5 * 36e5
  return Math.floor((Date.now() + india) / 864e5) * 864e5 - india + 864e5 + hour * 36e5
}
/**
 * One line in the file: what is asked for now, why, and the one thing to press. Where the answer is written in the box below, the box says it already
 * and nothing stands here.
 */
export function NextLine({
  s,
  call,
  write,
  show,
  plan,
  side,
  application,
}: {
  s: File
  call: () => void
  write: (d: Omit<Drafted, 'n'>) => void
  show: (event: number) => void
  plan: (step: string, at: number | null) => Promise<boolean>
  /** Opens the part with the plan. */
  side: () => void
  application: (id: number) => void
}): ReactNode {
  const w = s.why,
    first = s.name.split(' ')[0]!,
    mayCall = Boolean(s.ways.find((x) => x.channel === 'call')?.ok),
    line = (key: string, icon: string, title: string, more: string, buttons: ReactNode) => (
      <div className="notice nextline" key={key} data-why={key}>
        <Icon name={icon} />
        <p>
          <b>{title}</b> {more && <span>{more}</span>}
        </p>
        {buttons}
      </div>
    )
  // The last thing that somebody of the office did was a call that led nowhere, and nothing lies ahead. What was planned keeps its words.
  const last = s.events.filter((e) => e.direction !== 'in' && !['given', 'list'].includes(e.kind)).at(-1),
    noTalk =
      last?.kind === 'call' &&
      ['No answer', 'Call back later'].includes(last.extra.outcome) &&
      !(s.nextAt && s.nextAt > Date.now()),
    step = s.nextStep || 'Call again'
  if (noTalk && w?.key !== 'here')
    return line(
      'again',
      'call',
      last.extra.outcome === 'No answer' ? `No answer at ${clockTime(last.at)}.` : `${first} asked for another time.`,
      'When will you try again? It is only a reminder for you.',
      <>
        <button className="main" onClick={() => void plan(step, Date.now() + 36e5)}>
          In an hour
        </button>
        <button onClick={() => void plan(step, tomorrowAt(10))}>Tomorrow, 10 AM</button>
      </>,
    )
  switch (w?.key) {
    case 'here':
      return line(
        'here',
        'walkin',
        `${first} is at the desk.`,
        `Since ${clockTime(w.at)}`,
        <>
          <button className="main" onClick={() => write({ text: '', note: true })}>
            Write down what was said
          </button>
          <button onClick={() => void act(() => post(`/api/students/${s.id}/met`, {}))}>They have left</button>
        </>,
      )
    case 'missed':
    case 'late':
      return line(
        w.key,
        'clock',
        `${s.nextStep}.`,
        `Planned for ${dayIn(w.at)} at ${clockTime(w.at)}`,
        <>
          {/call/i.test(s.nextStep) && mayCall ? (
            <button className="main" onClick={call}>
              Call now
            </button>
          ) : null}
          <button onClick={() => void plan('', null)}>Done</button>
          <button onClick={side}>Another time</button>
        </>,
      )
    case 'failed': {
      const e = s.events.find((x) => x.id === w.event),
        unknown = Boolean(e?.unsure),
        settle = (arrived: boolean) =>
          void act(
            () => post(`/api/students/${s.id}/arrived`, { event: w.event, arrived }),
            arrived ? 'Good. The questions in it are answered' : 'Noted. Write again when you are ready',
          )
      return line(
        'failed',
        unknown ? 'eye' : 'x',
        unknown ? 'Nobody knows whether your answer arrived.' : 'Your answer did not arrive.',
        unknown ? `Ask ${first} or look at the provider, before you send it twice.` : (e?.problem ?? ''),
        <>
          {unknown ? (
            <>
              <button onClick={() => settle(true)}>It arrived</button>
              <button onClick={() => settle(false)}>It did not</button>
            </>
          ) : (
            e && (
              <button
                className="main"
                onClick={() =>
                  write({
                    text: e.text,
                    back: {
                      channel: e.channel as never,
                      to: e.extra.parent ? 'parent' : 'student',
                      sheet: e.extra.sheet?.id ?? 0,
                    },
                  })
                }
              >
                Write it again
              </button>
            )
          )}
          {e && <button onClick={() => show(e.id)}>Show it</button>}
        </>,
      )
    }
    case 'waiting':
    case 'new':
      return w.call && mayCall
        ? line(
            'callback',
            'call',
            `${first} called, and nobody answered.`,
            `At ${clockTime(s.lastAt)}`,
            <button className="main" onClick={call}>
              Call back
            </button>,
          )
        : null
    case 'application':
      return line(
        'application',
        'note',
        `${w.about}.`,
        `Due ${dayIn(w.at)}`,
        <button className="main" onClick={() => application(w.application!)}>
          Open the application
        </button>,
      )
    case 'papers':
      return line(
        'papers',
        'note',
        w.papers!.length === 1 ? 'One document is missing.' : `${w.papers!.length} documents are missing.`,
        w.papers!.join(', '),
        <button className="main" onClick={() => write({ text: askForPapers(first, w.papers!) })}>
          {`Ask ${first}`}
        </button>,
      )
  }
  return null
}
export const askForPapers = (first: string, missing: string[]) => {
  const list = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}` : missing[0]
  return `Hi ${first}, we still need your ${list}. A clear photo sent here is enough for now. Please bring the originals when you join.`
}
