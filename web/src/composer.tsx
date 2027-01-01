import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Channel } from '../../core/types.ts'
import { comparison, stillSays, estimate, rupees } from '../../core/estimate.ts'
import type { Question } from '../../core/questions.ts'
import { post } from './door.ts'
import { Icon, Tile, act, channelName, clockTime, dayOf, howLong, tell, topicName, type Brief } from './bits.tsx'
import { drafts, mayResume, type Priced, type Took } from './drafts.ts'
import { CostOfAYear } from './slip.tsx'
import { newerThan } from '../../core/enquiry.ts'
import { did } from './did.ts'
import { say } from './lang/lang.ts'
import { finger } from './touch.ts'
import type { File } from './student.tsx'

/** Put into the box by something else on this page. A message that was taken back brings its receiver, its way and its file with it. */
export type Drafted = {
  text: string
  n: number
  back?: { channel: Channel; to: 'student' | 'parent'; sheet: number; estimate?: Priced }
  /** Chosen here in the box, so person, way, file and time stay. */
  here?: true
  took?: Took[]
  /** Not a message: the box turns to a note for the office. */
  note?: true
}
const tomorrowAtTen = () => {
  const india = 5.5 * 36e5
  return Math.floor((Date.now() + india) / 864e5) * 864e5 - india + 864e5 + 10 * 36e5
}
const listed = (all: string[]) => {
  const names = all.map(say)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} ${say('and')} ${names.at(-1)}` : (names[0] ?? '')
}
/** Whoever answers with the keyboard finds the next student's box ready to write in. */
let byKeys = false
addEventListener('pointerdown', () => (byKeys = false))

/** Moves the conversation, or on a small screen everything around it, so that a question stands below the head. With `cut`, only one that is half hidden there. */
export function place(event: number, cut = false) {
  const li = document.querySelector(`.timeline [data-event="${event}"]`),
    list = li?.closest('.timeline'),
    middle = li?.closest('.middle')
  if (!li || !list || !middle) return
  const box = list.scrollHeight > list.clientHeight + 4 ? list : middle
  if (box.scrollHeight <= box.clientHeight + 4) return
  const at = (li.querySelector('.entry') ?? li).getBoundingClientRect(),
    room = box.getBoundingClientRect(),
    floor = Math.min(room.bottom, middle.querySelector('.composer')?.getBoundingClientRect().top ?? room.bottom)
  if (cut ? at.top < room.top + 12 && at.bottom > room.top - 8 : at.top < room.top + 12 || at.bottom > floor - 12)
    box.scrollTop += at.top - room.top - 16
}
type Told = { event: number; done: string[]; stay: string[]; byHand: number[] }
/** One line, and it follows the message: on its way, taken, or come back. */
function tellsOf(t: Told, status: string) {
  const many = t.done.length > 1,
    done = listed(t.done)
  return [
    t.done.length &&
      say(
        t.byHand.length
          ? `${done} ${many ? 'are' : 'is'} marked as answered.`
          : ['failed', 'stopped'].includes(status)
            ? `This did not go out. ${done} ${many ? 'are' : 'is'} open again.`
            : ['sent', 'delivered', 'read'].includes(status)
              ? `${done} ${many ? 'are' : 'is'} answered.`
              : `${done} ${many ? 'are' : 'is'} answered once this has gone out.`,
      ),
    t.stay.length > 0 && say(`${listed(t.stay)} ${t.stay.length > 1 ? 'stay' : 'stays'} open.`),
  ]
    .filter(Boolean)
    .join(' ')
}
/** The question that was just chosen comes into view. The box below has to find its new height first. */
const reveal = (event: number) => requestAnimationFrame(() => requestAnimationFrame(() => place(event)))
export type Mark = { event: number; part: string }
/** Where the cursor stood when a new message of the same student rebuilt the box in the middle of a sentence. */
let writing: { student: number; from: number; to: number } | null = null

/**
 * Where an answer is written. From top to bottom: which questions are open, to whom and how it goes, the approved answer, the words, and what they settle.
 * Nothing is sent that wasn't seen: a suggestion has to be put in first.
 */
export function Composer({
  draft,
  used,
  s,
  send,
  note,
  next,
  openNext,
  light,
  showMessage,
}: {
  draft: Drafted | null
  /** The words are in the box now, or thrown away. They must not come back with the next message. */
  used: () => void
  s: File
  send: (
    c: Channel,
    t: string,
    to: 'student' | 'parent',
    sheet: number,
    at: number,
    more: object,
  ) => Promise<{ covers: number[]; eventId: number } | null>
  note: (t: string) => Promise<boolean>
  next?: Brief
  openNext?: () => void
  /** Marks the messages that the chosen question came from, and in them the very words. */
  light: (marks: Mark[]) => void
  showMessage: (event: number) => void
}) {
  const lastIn = s.events.filter((e) => e.direction === 'in').at(-1)
  const [kept] = useState(() => drafts.message(s.id)),
    fits = !kept || mayResume(kept, s.ways, s.parentWays)
  // Whoever wrote last gets the answer, unless the counsellor chooses otherwise or had begun to write to somebody.
  const [to, setTo] = useState<'student' | 'parent'>(kept ? kept.to : lastIn?.extra.parent ? 'parent' : 'student')
  // Into a closed file nothing is written but a note.
  const usable =
      s.stage === 'Closed'
        ? []
        : to === 'parent'
          ? s.parentWays
          : s.ways.filter((w) => !['call', 'video'].includes(w.channel)),
    first = s.name.split(' ')[0] ?? ''
  const start = usable.find((w) => w.ok && w.channel === lastIn?.channel) ?? usable.find((w) => w.ok)
  const [channel, choose] = useState<Channel | 'note'>(
      drafts.wasNote(s.id) || s.stage === 'Closed' ? 'note' : kept ? kept.channel : (start?.channel ?? 'note'),
    ),
    [message, setMessage] = useState(kept?.text ?? ''),
    [remark, setRemark] = useState(drafts.note(s.id)),
    [idea, setIdea] = useState(0),
    [busy, setBusy] = useState(false),
    [sheet, setSheet] = useState(kept?.sheet ?? 0),
    /** The moment it goes out, not the word "tomorrow": what was begun last night means the same this morning. */
    [later, setLater] = useState(kept?.later ?? 0),
    [paused, setPaused] = useState(!fits),
    [priced, setPriced] = useState<Priced | null>(kept?.priced ?? null),
    [costs, setCosts] = useState(false),
    /** What the office reads out of these words, and what the counsellor says instead, question by question. */
    [heard, setHeard] = useState<{ text: string; ids: number[] } | null>(null),
    [mine, setMine] = useState<Record<number, boolean>>(kept?.mine ?? {}),
    /** Which approved answers stand in these words, also after somebody added to them. */
    [took, setTook] = useState<Took[]>(kept?.took ?? []),
    /** What became of the open questions: by a message that was sent, or by hand. */
    [told, setTold] = useState<Told | null>(null)
  const isNote = channel === 'note',
    text = isNote ? remark : message
  const open = s.questions.filter((q) => !q.pending),
    going = [...new Set(s.questions.filter((q) => q.pending).map((q) => q.name))],
    groups = [...new Set(open.map((q) => q.topic))].map((topic) => ({
      topic,
      name: open.find((q) => q.topic === topic)!.name,
      list: open.filter((q) => q.topic === topic),
    })),
    /** "Fees" is enough for the course of the application. For another one, or where several are open, it says whose: "Fees (BCA, MBA)". */
    called = (list: Question[]) =>
      groups.flatMap((g) => {
        const of = list.filter((q) => q.topic === g.topic),
          whose = [...new Set(of.map((q) => q.subject || s.course))]
        if (!of.length) return []
        return g.list.some((q) => q.subject && q.subject !== s.course) ||
          new Set(g.list.map((q) => q.subject || s.course)).size > 1
          ? [`${say(g.name)} (${whose.join(', ')})`]
          : [g.name]
      })
  const setChannel = (c: Channel | 'note') => {
    choose(c)
    drafts.showNote(s.id, c === 'note')
    if (c !== 'note') setPaused(false)
  }
  const write = (t: string) => {
    setTold(null)
    if (isNote) return setRemark(t)
    setMessage(t)
    // With the words go the cost that stood in them and what was said about them.
    if (!t.trim()) {
      setPriced(null)
      setMine({})
      setTook([])
    }
  }
  useEffect(() => {
    drafts.keepNote(s.id, remark)
  }, [remark])
  const wayOf = useRef<Channel | null>(kept?.channel ?? null)
  if (channel !== 'note') wayOf.current = channel
  useEffect(() => {
    if (wayOf.current)
      drafts.keepMessage(s.id, { text: message, to, channel: wayOf.current, sheet, later, priced, mine, took })
  }, [message, to, channel, sheet, later, priced, mine, took])
  // While somebody writes, the office says which questions the words are about. It is only ever a proposal, and when it is sent the words are read once more.
  const asked = open.map((q) => q.id).join()
  useEffect(() => {
    // What a parent is told answers no question of the student, unless the counsellor says so.
    if (!open.length || isNote || to === 'parent' || !message.trim()) return setHeard(null)
    const t = setTimeout(() => {
      void post<{ covers: number[] }>(`/api/students/${s.id}/covers`, { text: message }).then(
        (r) => setHeard({ text: message, ids: r.covers }),
        () => {},
      )
    }, 250)
    return () => clearTimeout(t)
  }, [message, isNote, asked, to])
  const covers = (q: Question) => mine[q.id] ?? Boolean(heard?.ids.includes(q.id)),
    settles = open.filter(covers),
    left = open.length - settles.length
  // The way can close while somebody writes: a STOP, a wrong number, a parent who has to agree first.
  useEffect(() => {
    if (!isNote && (message || sheet) && !usable.find((w) => w.channel === channel)?.ok) setPaused(true)
  }, [s])
  const box = useRef<HTMLTextAreaElement>(null),
    /** On a phone the keyboard would cover what was just put in, so the cursor goes there only beside a real keyboard. */
    toBox = () => {
      if (!finger) box.current?.focus()
    }
  /** Other words want to come into the box, and somebody has begun to write there. */
  const [other, setOther] = useState<Drafted | null>(null)
  useEffect(() => {
    if (!draft) return
    used()
    if (draft.note) {
      setChannel('note')
      requestAnimationFrame(() => box.current?.focus())
      return
    }
    if ((message.trim() || sheet) && draft.text && message !== draft.text) setOther(draft)
    else bring(draft)
  }, [draft?.n])
  /** Words that take the place of others bring their own person, way, file and time. What was said about the old ones goes with them. */
  const bring = (draft: Drafted) => {
    setOther(null)
    if (draft.here) return replace(draft.text, draft.took)
    setMessage(draft.text)
    setTold(null)
    setMine({})
    setTook(draft.took ?? [])
    setHeard(null)
    setLater(0)
    setSheet(draft.back?.sheet ?? 0)
    setPriced(draft.back?.estimate ?? null)
    if (draft.back) {
      setTo(draft.back.to)
      setChannel(draft.back.channel)
    } else {
      if (draft.text && to === 'parent' && s.ways.some((w) => w.ok && !['call', 'video'].includes(w.channel)))
        choosePerson('student')
      // Free words can't go by SMS where only registered texts arrive.
      const free = usable.find((w) => w.ok && !(w.channel === 'sms' && s.smsTexts))
      if (free && (isNote || (channel === 'sms' && s.smsTexts))) {
        const slot = s.smsTexts?.find((t) => t.topic === 'callme')
        if (channel === 'sms' && s.smsTexts && slot && !draft.back) {
          savedFree.current = {
            text: draft.text,
            channel: start && start.channel !== 'sms' ? start.channel : free.channel,
          }
          setSmsSaved(savedFree.current)
          setMessage(slot.text)
        } else {
          setChannel(start && start.channel !== 'sms' ? start.channel : free.channel)
        }
      }
    }
    box.current?.focus()
  }
  const choosePerson = (who: 'student' | 'parent') => {
    setTo(who)
    setPaused(false)
    const ways = who === 'parent' ? s.parentWays : s.ways.filter((w) => !['call', 'video'].includes(w.channel))
    if (!isNote && !ways.find((w) => w.channel === channel)?.ok) setChannel(ways.find((w) => w.ok)?.channel ?? 'note')
  }
  // An SMS is one of the registered texts, so the words can be chosen but not changed.
  // Keep any custom draft safe when toggling into SMS so switching back never loses what was written (e.g. a proposed 11:15 AM slot).
  const fixed = channel === 'sms' ? s.smsTexts : null,
    choices = fixed ?? s.answers,
    savedFree = useRef<{ text: string; channel: Channel } | null>(null),
    prevChannel = useRef<Channel | 'note'>(channel),
    [smsSaved, setSmsSaved] = useState<{ text: string; channel: Channel } | null>(null)
  const slotSms = fixed?.find((t) => t.topic === 'callme') ?? null
  useEffect(() => {
    const before = prevChannel.current
    prevChannel.current = channel
    if (channel === 'note') return
    if (channel === 'sms' && fixed) {
      if (message && !paused && !fixed.some((t) => t.text === message)) {
        const keep = {
          text: message,
          channel:
            before !== 'note' && before !== 'sms'
              ? before
              : (usable.find((w) => w.ok && w.channel !== 'sms')?.channel ?? 'whatsapp'),
        }
        savedFree.current = keep
        setSmsSaved(keep)
        setMessage(slotSms && s.offer?.proposed?.state === 'draft' ? slotSms.text : '')
      } else if (!message && slotSms && s.offer?.proposed?.state === 'draft') {
        setMessage(slotSms.text)
      }
    } else if (channel !== 'sms' && savedFree.current) {
      if (!message.trim() || s.smsTexts?.some((t) => t.text === message)) setMessage(savedFree.current.text)
      savedFree.current = null
      setSmsSaved(null)
    }
  }, [channel, slotSms?.text])
  // Each open question has its place in the row, also when there is no approved answer for it.
  const ideas: { topic: string; name: string; text: string; other: string; hindi: boolean; courses?: string[] }[] =
      groups.length
        ? [
            ...groups.map((g) => ({
              text: '',
              other: '',
              hindi: false,
              ...s.suggestions.find((x) => x.topic === g.topic),
              topic: g.topic,
              name: g.name,
            })),
          ]
        : s.suggestions.filter((x) => !going.includes(x.name)),
    at = Math.min(idea, Math.max(0, ideas.length - 1)),
    source = groups.find((g) => g.topic === ideas[at]?.topic)?.list
  /** Courses that they asked about and didn't apply for. Only the office reads this. */
  const elsewhere = s.course ? (ideas[at]?.courses ?? []).filter((c) => c !== s.course) : []
  const way = usable.find((w) => w.channel === channel),
    suggestion = fixed
      ? (fixed.find((t) => t.topic && t.topic === ideas[at]?.topic) ??
        (groups.length > 1 ? { topic: '', name: '', text: '' } : fixed[0]))
      : ideas[at]
  // The message itself is marked in the conversation. It is only quoted here when it is further back, or when there are two.
  // One message about two courses is quoted once.
  const quotes = [...new Map((source ?? []).map((q) => [`${q.event}.${q.part}`, q])).keys()].map((k) => ({
    list: (source ?? []).filter((q) => `${q.event}.${q.part}` === k),
  }))
  const quoted = Boolean(source && (source.length > 1 || source[0]!.part || source[0]!.event !== lastIn?.id))
  // The office has every approved answer in both languages, so this is no machine translation.
  const spoken = !fixed && ideas[at]?.other ? ideas[at]! : null,
    [turned, setTurned] = useState(false),
    shown = turned && spoken ? spoken.other : (suggestion?.text ?? '')
  useEffect(() => {
    if (byKeys) box.current?.focus()
  }, [])
  useLayoutEffect(() => {
    const el = box.current!
    if (writing?.student === s.id) {
      el.focus()
      el.setSelectionRange(writing.from, writing.to)
    }
    writing = null
    return () => {
      if (document.activeElement === el) writing = { student: s.id, from: el.selectionStart, to: el.selectionEnd }
    }
  }, [])
  // The words that a question came from are marked in the conversation: the chosen one, or those that this reply settles.
  const marked = isNote
    ? []
    : (message.trim() ? settles : (source ?? [])).map((q) => ({ event: q.event, part: q.part }))
  useEffect(() => {
    light(marked)
    return () => light([])
  }, [marked.map((m) => m.event + m.part).join()])
  const answered = !s.waitingSince && s.events.filter((e) => e.direction !== 'office').at(-1)?.direction === 'out'
  const offers = !text && !paused && !isNote && Boolean(suggestion) && Boolean(s.waitingSince || s.quiet),
    // As long as something of this student is left to do, the next one is not offered.
    onward =
      !text &&
      !sheet &&
      answered &&
      Boolean(next && openNext) &&
      !['here', 'missed', 'failed', 'late'].includes(s.why?.key ?? '')
  /** The next question that this reply doesn't answer yet, if there is an approved answer for it. */
  const more =
    groups.length > 1 && !fixed
      ? ideas.find((x) => x.text && groups.some((g) => g.topic === x.topic && !g.list.some(covers)))
      : undefined
  // A cost that was rewritten is no longer the office's figure, and the counsellor should know it before it goes out.
  const cost = priced ? estimate(s.fees, priced.course, priced.room, Date.now()) : null,
    /** The office approves other figures now than when this was worked out. */
    outdated = Boolean(
      cost && ('why' in cost || cost.total !== priced!.total) && message.includes(rupees(priced!.total)),
    ),
    against = priced?.other ? estimate(s.fees, priced.other, priced.room, Date.now()) : null,
    /** The sum is right and its direction isn't: "₹25,000 more" where it is less. */
    turnedRound = Boolean(
      cost &&
      !('why' in cost) &&
      against &&
      !('why' in against) &&
      comparison(message, { ...cost, other: against.course, otherTotal: against.total }) === 'wrong',
    ),
    approved = Boolean(
      cost && !('why' in cost) && cost.total === priced!.total && !turnedRound && stillSays(message, cost),
    )
  /** The whole box gets other words. A tick by hand belonged to the ones before. */
  const replace = (t: string, from: Took[] = []) => {
    write(t)
    setPriced(null)
    setMine({})
    setTook(from)
  }
  const tookOf = (x?: { topic: string; mark?: string }): Took[] => (x?.mark ? [{ topic: x.topic, mark: x.mark }] : [])
  const take = () => {
    replace(shown, tookOf(suggestion))
    toBox()
  }
  /** The office words these answers differently now than when they were put in here. */
  const changed = isNote ? [] : took.filter((t) => s.marks[t.topic] && s.marks[t.topic] !== t.mark),
    renewed =
      changed.length === 1 && took.length === 1 ? s.answers.find((a) => a.topic === changed[0]!.topic) : undefined
  /** Newer words than those that are on their way just now. */
  const now = useRef(message)
  now.current = message
  const go = async () => {
    if ((!text.trim() && (isNote || !sheet)) || busy || (paused && !isNote)) return
    // A time that has passed while the draft lay here is no time any more.
    if (!isNote && later && later < Date.now()) {
      setLater(0)
      tell('The time you had chosen has passed. Choose again when it should go.', 'bad')
      return
    }
    setBusy(true)
    if (isNote) {
      const saved = remark
      // What was written while it was being saved stays, as a new note.
      if (await note(saved)) setRemark((x) => newerThan(saved, x))
    } else {
      const changed = Object.entries(mine).map(([id, yes]) => [Number(id), yes] as const),
        r = await send(channel as Channel, message, to, sheet, later, {
          choice: {
            yes: changed.filter(([, yes]) => yes).map(([id]) => id),
            no: changed.filter(([, yes]) => !yes).map(([id]) => id),
          },
          took,
          // As long as the sum stands in the words, the office compares it with the figures of this moment.
          ...(priced && message.includes(rupees(priced.total)) ? { estimate: priced } : {}),
        })
      if (r) {
        const done = called(open.filter((q) => r.covers.includes(q.id))),
          stay = called(open.filter((q) => !r.covers.includes(q.id)))
        if (open.length) setTold({ event: r.eventId, done, stay, byHand: [] })
        if (groups.length > 1) did('several')
        // What was written while this one was on its way stays, and is a new message.
        const newer = newerThan(message, now.current)
        setMine({})
        setTook([])
        setHeard(null)
        setPriced(null)
        setIdea(0)
        setOther(null)
        setMessage(newer)
        setSheet(0)
        setLater(0)
        drafts.forget(s.id)
        drafts.keepNote(s.id, remark)
      }
    }
    setBusy(false)
  }
  /** One pair of keys for the whole list: it takes the answer, sends it, and opens the next student. */
  const step = () => (offers && !sheet && shown ? take() : onward ? openNext!() : void go())
  const settled = (question: number) => act(() => post(`/api/students/${s.id}/settled`, { question }), 'Settled')
  const effect = isNote
    ? 'Only the office reads this. Numbers in it are hidden too.'
    : priced && message && !approved
      ? outdated
        ? 'The approved fee has changed. Please work the cost out again.'
        : turnedRound
          ? `The comparison is the wrong way round. It can’t go out like this.`
          : 'The cost was changed by hand. It is no longer the approved figure.'
      : open.length && message.trim()
        ? !settles.length && to !== 'parent' && heard?.text !== message
          ? '…'
          : settles.length
            ? `Answers ${listed(called(settles))}${left ? `, ${left} left open` : ''}`
            : to === 'parent'
              ? 'For the parent. The student’s questions stay open'
              : open.length === 1
                ? 'Doesn’t answer the open question'
                : `Answers none of the ${open.length} questions: they stay open`
        : priced && message
          ? `Approved figures for ${s.fees.year}`
          : offers && shown
            ? 'Ctrl and Enter takes this answer'
            : onward
              ? 'Ctrl and Enter opens the next student'
              : ''
  const row =
    !isNote &&
    (ideas.filter((x) => x.topic !== 'again').length > 0 || going.length > 0) &&
    (offers || Boolean(message.trim()) || going.length > 0)
  const [expandedReply, expandReply] = useState('')
  const sentOne = told?.event ? s.events.find((e) => e.id === told.event) : undefined,
    lostOne = Boolean(sentOne && ['failed', 'stopped'].includes(sentOne.status))
  return (
    <div className={`composer ${isNote ? 'noting' : ''}`}>
      {told && (told.byHand.length > 0 || sentOne) && (
        <p
          className={`told ${lostOne ? 'lost' : ''}`}
          role="status"
          data-accepted={sentOne && ['sent', 'delivered', 'read'].includes(sentOne.status) ? '' : undefined}
        >
          <Icon name={lostOne ? 'x' : 'check'} size={16} />
          <span>{tellsOf(told, sentOne?.status ?? '')}</span>
          {told.byHand.length > 0 && (
            <button
              className="link"
              onClick={() =>
                void act(async () => {
                  for (const q of told.byHand) await post(`/api/students/${s.id}/unsettled`, { question: q })
                  setTold(null)
                }, 'The question is open again')
              }
            >
              Undo
            </button>
          )}
        </p>
      )}
      {paused && !isNote && (
        <div className="notice pausedraft" role="alert">
          <p>
            <b>Draft paused. Confirm who should receive it.</b>{' '}
            <span>{`It was for ${to === 'parent' ? `${first}’s parent` : first} on ${channelName[channel as Channel]}${way?.why ? `: ${way.why}` : ''}.`}</span>
          </p>
          <button
            onClick={() => {
              setMessage('')
              setSheet(0)
              setLater(0)
              setChannel(start?.channel ?? 'note')
            }}
          >
            Throw it away
          </button>
        </div>
      )}
      {other && (
        <div className="notice quietly pausedraft" role="alert">
          <p>
            <b>You had begun to write. Shall this take its place?</b>{' '}
            <q translate="no">{other.text.replace(/\s+/g, ' ').slice(0, 90)}</q>
          </p>
          <button className="main" onClick={() => bring(other)}>
            Use this
          </button>
          <button onClick={() => setOther(null)}>Keep my words</button>
        </div>
      )}
      {changed.length > 0 && (
        <div className="notice pausedraft" role="alert">
          <p>
            <b>{`The approved answer has changed: ${listed(changed.map((t) => topicName[t.topic] ?? t.topic))}.`}</b>{' '}
            <span>You put it in before that. Nothing goes out until you have looked at it.</span>
          </p>
          {renewed && (
            <button className="main" onClick={() => replace(renewed.text, tookOf(renewed))}>
              Use the new answer
            </button>
          )}
          <button onClick={() => setTook(took.filter((t) => !changed.includes(t)))}>These are my own words</button>
        </div>
      )}
      {onward && next && (
        <button className="main nextone" onClick={openNext}>
          {`Next: ${next.name}${next.waitingSince ? `, waiting ${howLong(Date.now() - next.waitingSince)}` : ''}`}
          <Icon name="next" size={16} />
        </button>
      )}
      {costs && !isNote && !fixed ? (
        <CostOfAYear
          fees={s.fees}
          course={suggestion && 'courses' in suggestion && suggestion.courses?.[0] ? suggestion.courses[0] : s.course}
          against={suggestion && 'courses' in suggestion ? suggestion.courses?.[1] : undefined}
          room={s.questions.some((q) => q.topic === 'hostel') || s.topic === 'hostel'}
          hindi={s.language === 'Hindi'}
          first={first.startsWith('New') ? '' : first}
          close={() => {
            setCosts(false)
            toBox()
          }}
          put={(t, p) => {
            setTold(null)
            setMessage((old) => (old.trim() ? `${old.trim()}\n\n${t.replace(/^[^,\n]{0,40}, /, '')}` : t))
            setPriced(p)
            setCosts(false)
            toBox()
          }}
        />
      ) : (
        row && (
          <div
            className={`asks ${message.trim() ? 'covering' : ''}`}
            role="group"
            aria-label={message.trim() ? 'This reply answers' : 'Open questions'}
          >
            {message.trim() ? (
              <b className="howmany coverlabel">This reply answers</b>
            ) : (
              open.length > 0 && (
                <b className="howmany">
                  <span>{`${open.length} open`}</span>{' '}
                  <span className="more1">{open.length > 1 ? 'questions' : 'question'}</span>
                </b>
              )
            )}
            {(message.trim() ? groups : ideas.filter((x) => x.topic !== 'again')).map((x) => {
              const g = groups.find((y) => y.topic === x.topic),
                n = g?.list.filter(covers).length ?? 0
              if (!message.trim())
                return (
                  <button
                    key={x.topic}
                    className="chip"
                    aria-pressed={ideas[at]?.topic === x.topic}
                    onClick={() => {
                      setIdea(ideas.findIndex((y) => y.topic === x.topic))
                      if (g) reveal(g.list[0]!.event)
                    }}
                  >
                    {x.name}
                    {g && g.list.length > 1 && <small>{g.list.length}</small>}
                  </button>
                )
              return (
                <button
                  key={x.topic}
                  className="chip"
                  aria-pressed={n === g!.list.length ? true : n ? 'mixed' : false}
                  title={
                    n ? 'This reply answers it. Press to keep it open' : 'Stays open. Press if this reply answers it'
                  }
                  onClick={() => setMine((m) => ({ ...m, ...Object.fromEntries(g!.list.map((q) => [q.id, n === 0])) }))}
                >
                  {n > 0 && <Icon name="check" size={14} />}
                  {x.name}
                  {g!.list.length > 1 && <small>{`${n} of ${g!.list.length}`}</small>}
                </button>
              )
            })}
            {going.map((name) => (
              <span key={name} className="chip going" title="The answer is written and hasn’t gone out yet">
                <Icon name="clock" size={14} />
                <i>{name}</i>
              </span>
            ))}
            {message.trim() && more ? (
              <button
                className="link"
                onClick={() => {
                  write(
                    `${message.trim()}\n\n${more.text.replace(/^[^,]{0,40}, /, '').replace(/^./u, (x) => x.toUpperCase())}`,
                  )
                  setTook((all) => [...all.filter((t) => t.topic !== more.topic), ...tookOf(more)])
                  toBox()
                }}
              >
                {`Add the answer to ${more.name}`}
              </button>
            ) : (
              offers &&
              source &&
              !quoted && (
                <button className="link" onClick={() => void settled(source[0]!.id)}>
                  Already answered
                </button>
              )
            )}
          </div>
        )
      )}
      {/* Two questions under one name can have two answers, so each has its own tick. */}
      {!isNote && message.trim() && !costs && groups.some((g) => g.list.length > 1) && (
        <ul className="each">
          {groups
            .filter((g) => g.list.length > 1)
            .flatMap((g) => g.list)
            .map((q) => (
              <li key={q.id}>
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={covers(q)}
                    onChange={(e) => setMine((m) => ({ ...m, [q.id]: e.target.checked }))}
                  />
                  <span>
                    {q.subject && <b translate="no">{`${q.subject} `}</b>}
                    <q translate="no">{q.part || q.text}</q>
                  </span>
                </label>
              </li>
            ))}
        </ul>
      )}
      <div className="write">
        <div className="dest">
          {isNote ? <Icon name="note" size={18} /> : <Tile channel={channel} size={24} />}
          <select
            className="pull by2"
            aria-label="Send by"
            value={channel}
            onChange={(e) => setChannel(e.target.value as Channel | 'note')}
          >
            {usable.map((w) => (
              <option key={w.channel} value={w.channel} disabled={!w.ok}>
                {w.ok ? w.name : `${w.name}: ${w.why}`}
              </option>
            ))}
            <option value="note">Note for the office</option>
          </select>
          {!isNote &&
            (s.parentWays.length > 0 ? (
              <select
                className={`pull to ${to === 'parent' ? 'toparent' : ''}`}
                aria-label="To"
                value={to}
                onChange={(e) => choosePerson(e.target.value as 'student')}
              >
                <option value="student">{`To ${first}`}</option>
                <option value="parent">To the parent</option>
              </select>
            ) : (
              <span className="to">{`To ${first}`}</span>
            ))}
          {!isNote && source?.[0] && source[0].channel !== channel && (
            <span
              className="route-diff"
              title={`Asked on ${channelName[source[0].channel]}; replying via ${channelName[channel as Channel]}`}
            >
              {`Asked in ${channelName[source[0].channel]} →`}
            </span>
          )}
          {!isNote && later > 0 && (
            <button className="link chosen" title="Send it now instead" onClick={() => setLater(0)}>
              <Icon name="clock" size={14} />
              <span>{`${dayOf(later)}, ${clockTime(later)}`}</span>
              <Icon name="x" size={12} />
            </button>
          )}
        </div>
        {offers && !costs && suggestion && (
          <div className="idea">
            {elsewhere.length > 0 && (
              <p className="elsewhere">
                <Icon name="note" size={16} />
                {`Asked about ${listed(elsewhere)}. The application stays ${s.course}.`}
              </p>
            )}
            {source && quoted && (
              <div className="sources">
                {quotes.map((x) => (
                  <p key={x.list[0]!.id}>
                    <b>Suggested answer to</b>
                    <button
                      className="link"
                      title="Show it in the conversation"
                      onClick={() => showMessage(x.list[0]!.event)}
                    >
                      <q translate="no">{x.list[0]!.part || x.list[0]!.text}</q>
                    </button>{' '}
                    <small>
                      <i>{channelName[x.list[0]!.channel]}</i>, {clockTime(x.list[0]!.at)}
                    </small>{' '}
                    <button
                      className="link quietlink"
                      onClick={() =>
                        void act(async () => {
                          for (const q of x.list) await post(`/api/students/${s.id}/settled`, { question: q.id })
                          setTold({ event: 0, done: called(x.list), stay: [], byHand: x.list.map((q) => q.id) })
                        })
                      }
                    >
                      Mark as answered
                    </button>
                  </p>
                ))}
              </div>
            )}
            {shown && (
              <button
                className="link reveal-reply"
                aria-expanded={expandedReply === shown}
                onClick={() => expandReply(expandedReply === shown ? '' : shown)}
              >
                {expandedReply === shown ? 'Collapse suggestion' : 'Read suggestion'}
              </button>
            )}
            <p className="says" translate={shown ? 'no' : undefined}>
              {shown || 'There is no approved answer for this. Please write it yourself.'}
            </p>
            <span className="does">
              {shown && (
                <button className="light nextpress" onClick={take}>
                  Insert reply
                </button>
              )}
              {suggestion.topic === 'fees' && !fixed && (
                <button className="light" onClick={() => setCosts(true)}>
                  Cost of a year
                </button>
              )}
              {spoken && (
                <button className="link" translate="no" onClick={() => setTurned(!turned)}>
                  {spoken.hindi !== turned ? 'Show in English' : 'हिंदी में दिखाएँ'}
                </button>
              )}
            </span>
          </div>
        )}
        {sheet > 0 && !isNote && (
          <p className="attached">
            <Icon name="note" size={16} />
            <b translate="no">{s.sheets.find((f) => f.id === sheet)?.name}</b>
            <button className="link" onClick={() => setSheet(0)}>
              Remove
            </button>
          </p>
        )}
        {!isNote && fixed && (smsSaved || (slotSms && s.offer?.proposed && message !== slotSms.text)) && (
          <p className="smsnote" role="status">
            <Icon name="sms" size={15} />
            <span>
              {slotSms && s.offer?.proposed
                ? `SMS only sends approved DLT texts. Use the registered call-slot text below, or send your custom message on another channel.`
                : `SMS only sends approved DLT texts. Your custom message is saved — switch back to send it.`}
            </span>
            {slotSms && s.offer?.proposed && message !== slotSms.text && (
              <button type="button" className="link" onClick={() => setMessage(slotSms.text)}>
                {`Use ${slotSms.name}`}
              </button>
            )}
            {smsSaved && usable.find((w) => w.channel === smsSaved.channel)?.ok && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  const back = smsSaved
                  setChannel(back.channel)
                }}
              >
                {`Send custom text on ${channelName[smsSaved.channel]}`}
              </button>
            )}
          </p>
        )}
        <textarea
          ref={box}
          rows={3}
          value={text}
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.repeat) return
            e.preventDefault()
            byKeys = true
            step()
          }}
          aria-label="Your message"
          readOnly={Boolean(fixed)}
          placeholder={
            isNote
              ? 'Write a note'
              : fixed
                ? fixed.length
                  ? 'Choose a registered SMS text'
                  : 'No SMS text is registered yet'
                : `Write to ${to === 'parent' ? `${first}’s parent` : first} on ${channelName[channel as Channel]}`
          }
        />
        <div className="below2">
          {!isNote && (
            <select
              className="pull"
              aria-label="Add to this message"
              value=""
              onChange={(e) => {
                const [what, n] = e.target.value.split('.')
                if (what === 'cost') return setCosts(true)
                if (what === 'later') return setLater(later ? 0 : tomorrowAtTen())
                if (what === 'sheet') return setSheet(Number(n))
                const picked = choices[Number(n)],
                  chosen = picked?.text ?? '',
                  from = fixed ? [] : tookOf(picked)
                // An approved answer may be changed for another one at once. Somebody's own words only when they say so.
                if (text.trim() && text !== chosen && ![...choices, ...ideas].some((x) => x.text === text))
                  return setOther({ text: chosen, n: 0, here: true, took: from })
                replace(chosen, from)
                toBox()
              }}
            >
              <option value="" disabled>
                {fixed ? 'SMS texts' : 'Add'}
              </option>
              {choices.length > 0 && (
                <optgroup label={fixed ? 'Registered texts' : 'Approved answers'}>
                  {choices.map((a, i) => (
                    <option key={a.text} value={`answer.${i}`}>
                      {a.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {(channel === 'whatsapp' || channel === 'email') && s.sheets.length > 0 && (
                <optgroup label="Files">
                  {s.sheets.map((f) => (
                    <option key={f.id} value={`sheet.${f.id}`}>
                      {f.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="More">
                {!fixed && <option value="cost">Cost of a year</option>}
                <option value="later">{later ? 'Send it now instead' : 'Send tomorrow, 10 AM'}</option>
              </optgroup>
            </select>
          )}
          <p
            className={`effect ${priced && message && !approved ? 'warn' : ''} ${/^(Ctrl|⌘)/.test(effect) ? 'keys' : ''}`}
            aria-live="polite"
          >
            {effect}
          </p>
          {!isNote && way?.ok && (Boolean(text.trim()) || sheet > 0) && (
            <small className="price">
              {way.price
                ? `about ${Math.round(way.price * 100)} paise`
                : way.price === 0
                  ? 'no charge'
                  : 'price not known'}
            </small>
          )}
          <button
            className="main"
            disabled={(!text.trim() && !(sheet && !isNote)) || busy || (paused && !isNote) || changed.length > 0}
            onClick={() => void go()}
          >
            {isNote ? 'Save note' : later ? 'Send later' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  )
}
