import { openIds } from './questions.ts'
import { quicklyUntil } from './wins.ts'
import { type Office } from './office.ts'
import { day, hour, startOfToday } from './time.ts'
import { dueApplication } from './offers.ts'
import { papers } from './types.ts'

/**
 * Which student comes next, and why. The list of the day, the next student, the search and the file all ask here, so they can't say different things.
 * Everybody has one reason that counts now. What else is true stands behind it (`also`), and nothing here decides or sends anything.
 *
 * The order: who stands at the desk; an appointment that was missed; an answer that never arrived; whoever has waited for more than an hour, the longest
 * first, so that nobody is overtaken for ever; a new student in the first half hour; everybody else who waits; a step that is late.
 */
export type Why = {
  key:
    | 'here'
    | 'missed'
    | 'failed'
    | 'waiting'
    | 'new'
    | 'late'
    | 'application'
    | 'planned'
    | 'parent'
    | 'papers'
    | 'quiet'
  /** Since when, or for when. */
  at: number
  band: number
  /** What asks for it, where the words alone don't say it: a call that nobody took, an entry in the timeline, the missing documents. */
  call?: boolean
  event?: number
  papers?: string[]
  /** What an application needs by today, and which one it is. */
  about?: string
  application?: number
  also: string[]
}
const bands = ['here', 'missed', 'failed', 'long', 'new', 'waiting', 'late'] as const

export function whyNow(o: Office, s: any): Why | null {
  if (s.erased_at) return null
  const now = o.now(),
    going = !['Enrolled', 'Closed'].includes(s.stage),
    why = (key: Why['key'], at: number, band: (typeof bands)[number] | number, more: Partial<Why> = {}): Why => ({
      key,
      at,
      band: typeof band === 'number' ? band : bands.indexOf(band),
      also: [],
      ...more,
    })
  const found: Why[] = [],
    visit = whoIsHere(o, s.id)
  if (visit) found.push(why('here', visit.at, 'here', { event: visit.id }))
  // Without a parent's yes nobody may write or call, however long they wait. Whoever stands at the desk can be spoken to.
  if (s.under18 && !s.parent_ok_at) {
    if (visit) return found[0]!
    return s.waiting_since ? why('parent', s.waiting_since, 8) : null
  }
  if (s.waiting_since) {
    const last = o.db.get(
        "SELECT id, status FROM events WHERE student_id = ? AND direction = 'out' AND kind = 'message' AND json_extract(extra, '$.auto') IS NULL ORDER BY at DESC, id DESC LIMIT 1",
        s.id,
      ),
      until = quicklyUntil(o, s),
      // Tried by phone, and somebody wrote down when to try again. Until then it is planned, and not forgotten.
      tried =
        s.next_at > now &&
        o.db.get(
          "SELECT 1 FROM events WHERE student_id = ? AND kind = 'call' AND direction = 'out' AND at >= ? AND json_extract(extra, '$.outcome') IN ('No answer','Call back later')",
          s.id,
          s.waiting_since,
        ),
      call = s.last_channel === 'call' && !openIds(o, s.id).length
    if (tried) found.push(why('planned', s.next_at, 7))
    else if (last && ['failed', 'stopped'].includes(last.status))
      found.push(why('failed', s.waiting_since, 'failed', { event: last.id }))
    else if (now - s.waiting_since > hour) found.push(why('waiting', s.waiting_since, 'long', { call }))
    else if (until) found.push(why('new', until, 'new', { call }))
    else found.push(why('waiting', s.waiting_since, 'waiting', { call }))
  }
  if (going && s.next_at && s.next_at < now)
    found.push(s.next_kind ? why('missed', s.next_at, 'missed') : why('late', s.next_at, 'late'))
  const due = going ? dueApplication(o, s.id) : null
  if (due) found.push(why('application', due.at, 'late', { about: due.about, application: due.id }))
  if (going && s.next_at >= now && s.next_at < startOfToday(now) + day && !found.length)
    found.push(why('planned', s.next_at, 7))
  if (!found.length && s.stage === 'Documents') {
    const missing = missingPapers(o, s.id)
    if (missing.length) found.push(why('papers', s.last_at, 9, { papers: missing }))
  }
  const first = found.sort(inOrder)[0]
  return first ? { ...first, also: found.slice(1).map((w) => w.key) } : null
}
/** Somebody came to the office, and nobody has written down yet what was said. After two hours they are surely gone. */
export function whoIsHere(o: Office, id: number): { id: number; at: number } | undefined {
  const visit = o.db.get<{ id: number; at: number; met: number | null }>(
    "SELECT id, at, json_extract(extra, '$.met') AS met FROM events WHERE student_id = ? AND kind = 'visit' AND direction = 'in' AND at > ? ORDER BY at DESC, id DESC LIMIT 1",
    id,
    o.now() - 2 * hour,
  )
  if (!visit || visit.met) return
  const spoken = o.db.get(
    "SELECT 1 FROM events WHERE student_id = ? AND id > ? AND person_id IS NOT NULL AND kind IN ('note','message','call','video','stage')",
    id,
    visit.id,
  )
  return spoken ? undefined : { id: visit.id, at: visit.at }
}
/** The same two students always stand in the same order, also when they came in the same second. */
export const inOrder = (a: Pick<Why, 'band' | 'at'>, b: Pick<Why, 'band' | 'at'>) => a.band - b.band || a.at - b.at

const missingPapers = (o: Office, id: number) => {
  const there = o.db.all('SELECT kind FROM papers WHERE student_id = ?', id).map((p) => p.kind)
  return papers.filter((p) => !there.includes(p))
}
