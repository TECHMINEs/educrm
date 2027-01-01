import { loads } from './allocate.ts'
import { together } from './db.ts'
import { whoIsHere } from './desk.ts'
import { isOpen, openBetween } from './hours.ts'
import { canAnswer, Refused, who, type Office, type Visitor } from './office.ts'
import { hour, minute } from './time.ts'

/**
 * A new student to whom nobody has written goes to a colleague, before they ask another college. The minutes count only while the office is open, and only
 * for somebody who has never had an answer: whoever knows their counsellor keeps them. Three people at most have one student in one wait. After that,
 * or if nobody has room, the team lead is told once and decides. Without the switch in Settings, all of this is only shown.
 */
const most = 3
export type Pass = {
  id: number
  from: { id: number; name: string }
  to: { id: number; name: string } | null
  why: string
  minutes: number
}
/** Something is happening with this student already. Then nobody takes them out of a colleague's hands. */
function busy(o: Office, s: any): boolean {
  return Boolean(
    whoIsHere(o, s.id) ||
    (s.next_kind && s.next_at > o.now() && s.next_at < o.now() + 2 * hour) ||
    o.db.get(
      "SELECT 1 FROM events WHERE student_id = ? AND at >= ? AND ((direction = 'out' AND person_id IS NOT NULL AND status NOT IN ('failed','stopped')) OR json_extract(extra, '$.open') = 1 OR json_extract(extra, '$.answeredBy') IS NOT NULL)",
      s.id,
      s.waiting_since,
    ) ||
    o.db.get(
      "SELECT 1 FROM outbox b JOIN events e ON e.id = b.event_id WHERE e.student_id = ? AND b.sent_at IS NULL AND b.next_try > 0 AND e.kind = 'message'",
      s.id,
    ),
  )
}
/** Who would go to whom now. Nothing is changed. `stuck`: here the rules have come to their end. */
export function passes(o: Office, team: number | null = null): { moves: Pass[]; stuck: Pass[] } {
  const now = o.now(),
    { hours, firstAnswer } = o.settings,
    moves: Pass[] = [],
    stuck: Pass[] = [],
    moved = new Map<number, number>(),
    slots = new Map<number, number[]>(),
    people = new Map<number | null, ReturnType<typeof loads>>()
  for (const s of o.db.all(
    `SELECT * FROM students s WHERE waiting_since IS NOT NULL AND first_reply_at IS NULL AND owner_id IS NOT NULL AND erased_at IS NULL AND stage NOT IN ('Enrolled','Closed') AND ${canAnswer} ${team ? 'AND team_id = ?' : ''} ORDER BY waiting_since, id`,
    ...(team ? [team] : []),
  )) {
    const given = o.db.all(
        "SELECT at, json_extract(extra, '$.to') AS 'to', json_extract(extra, '$.how') AS how FROM events WHERE student_id = ? AND kind = 'given' ORDER BY id",
        s.id,
      ),
      // Whoever got the student a moment ago has the same time as the one before.
      since = Math.max(s.waiting_since, given.at(-1)?.at ?? 0),
      minutes = Math.floor(openBetween(hours, since, now) / minute)
    if (minutes < firstAnswer.minutes || busy(o, s)) continue
    const had = new Set<number>([
        s.owner_id,
        ...given.filter((g) => g.at >= s.waiting_since).map((g) => g.to as number),
      ]),
      times = given.filter((g) => g.how === 'pass' && g.at >= s.waiting_since).length
    if (!people.has(s.team_id)) people.set(s.team_id, loads(o.db, s.team_id, now))
    const colleagues = people.get(s.team_id)!,
      pick =
        times + 1 < most
          ? o.pickFor(
              s.id,
              colleagues.filter((p) => !had.has(p.id)),
              moved,
              slots,
            )
          : null,
      from = { id: s.owner_id as number, name: o.person(s.owner_id)!.name }
    if (!pick) {
      stuck.push({
        id: s.id,
        from,
        to: null,
        why: times + 1 < most ? 'No colleague has room' : `${times + 1} people had this student, and nobody answered`,
        minutes,
      })
      continue
    }
    if (s.next_kind) slots.set(pick.person.id, [...(slots.get(pick.person.id) ?? []), s.next_at])
    moved.set(s.id, pick.person.id)
    const to = colleagues.find((p) => p.id === pick.person.id)!
    to.open++
    to.waiting++
    moves.push({ id: s.id, from, to: { id: to.id, name: to.name }, why: pick.why, minutes })
  }
  return { moves, stuck }
}
/** The same plan has the same mark. If somebody answered in between, or went home, it is another one. */
export const markOf = (moves: Pass[]) => moves.map((m) => `${m.id}.${m.from.id}.${m.to?.id}`).join()

/** By itself, when it is switched on and the office is open; or because a team lead pressed the button for the plan that stood there. */
export function passOn(o: Office, by: { v: Visitor; mark: string } | null = null): number {
  if (!by && (!o.settings.firstAnswer.pass || !isOpen(o.settings.hours, o.now()))) return 0
  return together(o.db, () => {
    const { moves } = passes(o, by?.v.person.role === 'lead' ? by.v.person.team_id : null)
    if (by && markOf(moves) !== by.mark)
      throw new Refused(409, 'changed', 'Something changed meanwhile. Please look again.')
    for (const m of moves)
      o.assign(m.id, m.to!.id, `${m.why}. No first answer for ${m.minutes} minutes`, o.now(), by?.v ?? null, 'pass')
    if (moves.length && by)
      o.log.write(o.now(), who(by.v), 'passed on', `${moves.length} new students without an answer`)
    return moves.length
  })
}
