import { day, minute, startOfToday, unknownDelivery, type Office, type Visitor } from './office.ts'
import { openBetween } from './hours.ts'
import { sawList } from './manage.ts'
import { nameOf, openIds } from './questions.ts'
import type { Channel } from './types.ts'

/**
 * Deadline rescue: which families might miss a deadline although somebody has replied to them?
 * Only a manager sets such a deadline, to the minute. None is guessed from a message, an estimate or the last date in an answer.
 * Nothing here is stored and nothing is sent: it is worked out from the file each time somebody looks.
 */
export type Cutoff = { course: string; intake: string; at: number; by: string; set: number }
export type Group = 'office' | 'receipt' | 'family' | 'passed'
export type Case = {
  id: number
  name: string
  owner: string | null
  course: string
  at: number
  group: Group
  /** Everything that is still to do in this file, the most urgent first. */
  reasons: Reason[]
  /** How many things are open. */
  open: number
  action: Action
  /** Where in the file to look: a message, or the documents. */
  look: { event?: number; papers?: boolean }
  oldest: number
}
export type Action =
  | 'Open questions'
  | 'Assign'
  | 'Check receipt'
  | 'Check schedule'
  | 'Review failure'
  | 'View request'
  | 'Send request'
  | 'Review document'
  | 'Review permissions'
  | 'Review file'
type Reason =
  | { what: 'questions'; asked: { name: string; at: number; channel: Channel; event: number }[] }
  | { what: 'message' | 'guardian' | 'stopped' | 'unknown' | 'failed' | 'going'; at: number }
  | { what: 'scheduled'; at: number; goesAt: number; late: boolean }
  | { what: 'review' | 'unsent' | 'asked'; at: number; papers: string[] }
export type Rescue = {
  now: number
  /** The next deadline with something to do before it. null: nothing to show. */
  next: {
    course: string
    intake: string
    at: number
    /** On how many days somebody is still here before it, today included. */
    sessions: number
    madeUp: boolean
  } | null
  /** How many files stand in each group. Counts only, no names. */
  groups: Record<Group, number>
  /** Files with something to do before the next deadline, and those with a later one. */
  files: number
  later: number
  passed: number
  /** Only when somebody opens the list. Each name in it is written into the log. */
  cases?: Case[]
  more?: number
}
const ahead = day,
  /** So many at once, like the other lists. */
  pageSize = 12
/** Only files in which something can be open are looked at one by one. The same reasons as in `caseOf`, asked of all files at once. */
const mayBeOpen = `(s.waiting_since IS NOT NULL OR (s.under18 = 1 AND s.parent_ok_at IS NULL)
  OR EXISTS (SELECT 1 FROM questions q WHERE q.student_id = s.id AND q.done_at IS NULL)
  OR EXISTS (SELECT 1 FROM paper_state k WHERE k.student_id = s.id)
  OR EXISTS (SELECT 1 FROM events e WHERE e.student_id = s.id AND e.direction = 'out' AND e.status = 'failed'))`
const order: Group[] = ['office', 'receipt', 'family', 'passed']

export function rescueOf(o: Office, v: Visitor, open = false, page = 0): Rescue {
  const now = o.now(),
    near = (o.settings.cutoffs ?? []).filter((c) => c.at <= now + ahead)
  if (!near.length)
    return { now, next: null, groups: { office: 0, receipt: 0, family: 0, passed: 0 }, files: 0, later: 0, passed: 0 }
  const scope = o.scope(v.person),
    found: Case[] = []
  for (const c of near)
    for (const s of o.db.all(
      `SELECT * FROM students s WHERE ${scope.where} AND s.course = ? AND s.erased_at IS NULL AND s.stage NOT IN ('Enrolled','Closed') AND ${mayBeOpen}`,
      ...scope.values,
      c.course,
    )) {
      const x = caseOf(o, s, c, now)
      if (x) found.push(x)
    }
  found.sort(
    (a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.at - b.at || a.oldest - b.oldest || a.id - b.id,
  )
  const todo = found.filter((x) => x.group !== 'passed'),
    first = near.filter((c) => todo.some((x) => x.course === c.course)).sort((a, b) => a.at - b.at)[0],
    out: Rescue = {
      now,
      next: first
        ? {
            course: first.course,
            intake: first.intake,
            at: first.at,
            sessions: sessionsLeft(o, now, first.at),
            madeUp: o.settings.practice,
          }
        : null,
      groups: Object.fromEntries(order.map((g) => [g, found.filter((x) => x.group === g).length])) as Record<
        Group,
        number
      >,
      files: todo.filter((x) => x.at === first?.at).length,
      later: todo.filter((x) => x.at !== first?.at).length,
      passed: found.length - todo.length,
    }
  if (!open) return out
  const from = Math.max(0, Math.trunc(page) || 0) * pageSize,
    cases = found.slice(from, from + pageSize)
  sawList(
    o,
    v,
    'Deadline',
    0,
    cases.map((x) => x.id),
  )
  return { ...out, cases, more: Math.max(0, found.length - from - cases.length) }
}
/** A deadline tomorrow at nine is due today, and one on a Sunday was due on Saturday. */
function sessionsLeft(o: Office, now: number, at: number) {
  let days = 0
  for (let d = startOfToday(now); d < at; d += day)
    if (openBetween(o.settings.hours, Math.max(now, d), Math.min(at, d + day)) > 0) days++
  return days
}
/** Everything that is open in one file, in one line with one thing to do. null: nothing is. */
function caseOf(o: Office, s: any, c: Cutoff, now: number): Case | null {
  const before = c.at > now,
    reasons: Reason[] = [],
    questions = openIds(o, s.id),
    channelOf = (event: number) => o.db.get('SELECT channel FROM events WHERE id = ?', event)?.channel as Channel,
    // The last thing that a person wrote to them. What came before it no longer matters.
    out = o.db.get(
      "SELECT e.id, e.at, e.status, e.extra, b.problem, b.next_try FROM events e LEFT JOIN outbox b ON b.event_id = e.id WHERE e.student_id = ? AND e.direction = 'out' AND e.kind IN ('message','askage','askparent') AND json_extract(e.extra, '$.auto') IS NULL AND e.status <> 'stopped' ORDER BY e.id DESC LIMIT 1",
      s.id,
    ),
    lost = out?.status === 'failed',
    unknown = lost && out!.problem === unknownDelivery,
    covered: number[] = lost ? (JSON.parse(out!.extra).answered ?? []) : [],
    // A question whose answer may have arrived isn't asked for a second answer, but for its receipt.
    asked = questions.filter((q) => !covered.includes(q.id)),
    pending = o.db.all(
      'SELECT q.id, e.id AS event, e.at, e.status, b.next_try FROM questions q JOIN events e ON e.id = q.done_event LEFT JOIN outbox b ON b.event_id = e.id WHERE q.student_id = ? AND q.done_at IS NULL',
      s.id,
    ),
    held = pending.filter((p) => p.status === 'held'),
    going = pending.filter((p) => p.status !== 'held')
  let n = 0
  if (s.under18 && !s.parent_ok_at) {
    reasons.push({ what: 'guardian', at: s.created_at })
    n++
  }
  if (unknown) reasons.push({ what: 'unknown', at: out!.at })
  else if (lost) reasons.push({ what: 'failed', at: out!.at })
  if (lost) n += Math.max(1, questions.length - asked.length)
  if (asked.length) {
    reasons.push({
      what: 'questions',
      asked: asked.map((q) => ({ name: nameOf(q.topic), at: q.at, channel: channelOf(q.event_id), event: q.event_id })),
    })
    n += asked.length
  } else if (
    s.waiting_since &&
    !questions.length &&
    !lost &&
    // A photo that came in is looked at as a document, and doesn't wait for an answer as well.
    o.db.get(
      "SELECT 1 FROM events e WHERE e.student_id = ? AND e.direction = 'in' AND e.at >= ? AND json_extract(e.extra, '$.courtesy') IS NULL AND NOT EXISTS (SELECT 1 FROM files f WHERE f.event_id = e.id)",
      s.id,
      s.waiting_since,
    )
  ) {
    reasons.push({ what: 'message', at: s.waiting_since })
    n++
  }
  const states = o.paperStates(s.id),
    review = states.filter((p) => p.state === 'review' || p.needsReview),
    again = states.filter((p) => p.state === 'again')
  if (review.length) {
    reasons.push({ what: 'review', at: now, papers: review.map((p) => p.kind) })
    n += review.length
  }
  if (again.length) {
    const since = o.db.get('SELECT max(reason_at) AS at FROM paper_state WHERE student_id = ?', s.id)!.at as number,
      told = o.db.get(
        "SELECT 1 FROM events WHERE student_id = ? AND direction = 'out' AND kind = 'message' AND at >= ? AND status IN ('sent','delivered','read')",
        s.id,
        since,
      )
    reasons.push({ what: told ? 'asked' : 'unsent', at: since, papers: again.map((p) => p.kind) })
    n += again.length
  }
  if (held.length) {
    const goesAt = Math.min(...held.map((p) => p.next_try as number))
    reasons.push({ what: 'scheduled', at: held[0]!.at, goesAt, late: goesAt >= c.at })
    n += held.length
  }
  if (going.length) {
    reasons.push({ what: 'going', at: going[0]!.at })
    n += going.length
  }
  if (!reasons.length) return null
  const has = (what: Reason['what']) => reasons.some((r) => r.what === what),
    oldest = Math.min(...reasons.flatMap((r) => (r.what === 'questions' ? r.asked.map((q) => q.at) : [r.at]))),
    noWay = !o.facts(s.id).ways.some((w) => w.ok)
  // What came in only after the deadline is ordinary work, and not a deadline that was missed.
  if (!before && oldest > c.at) return null
  if (noWay && !has('guardian')) reasons.unshift({ what: 'stopped', at: now })
  const [group, action]: [Group, Action] = !before
      ? ['passed', 'Review file']
      : !s.owner_id
        ? ['office', 'Assign']
        : has('guardian') || noWay
          ? ['office', 'Review permissions']
          : has('unknown')
            ? ['receipt', 'Check receipt']
            : has('failed')
              ? ['office', 'Review failure']
              : has('questions') || has('message')
                ? ['office', 'Open questions']
                : has('review')
                  ? ['office', 'Review document']
                  : has('unsent')
                    ? ['office', 'Send request']
                    : has('scheduled')
                      ? ['receipt', 'Check schedule']
                      : has('going')
                        ? ['receipt', 'Check receipt']
                        : ['family', 'View request'],
    papers = ['Review document', 'Send request', 'View request'].includes(action),
    event =
      action === 'Open questions' && asked[0]
        ? asked[0].event_id
        : action === 'Check schedule'
          ? held[0]!.event
          : ['Check receipt', 'Review failure'].includes(action)
            ? (going[0]?.event ?? out?.id)
            : undefined
  return {
    id: s.id,
    name: o.brief(s).name,
    owner: s.owner_id ? (o.person(s.owner_id)?.name ?? null) : null,
    course: s.course,
    at: c.at,
    group,
    reasons,
    open: n,
    action,
    look: papers ? { papers } : event ? { event } : {},
    oldest,
  }
}
/** In the practice office a made-up deadline is always near: six in the evening, or noon of the next day. */
export function madeUpCutoff(now: number): Cutoff {
  const today = startOfToday(now),
    six = today + 18 * 60 * minute
  return {
    course: 'BBA',
    intake: '2027, first round',
    at: now < six - 30 * minute ? six : today + day + 12 * 60 * minute,
    by: 'Meera Kulkarni',
    set: now,
  }
}
