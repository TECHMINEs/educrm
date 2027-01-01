import { dateIn } from './hours.ts'
import { Refused, who, type Office, type Visitor } from './office.ts'
import { day, minute, startOfToday } from './time.ts'
import { together } from './db.ts'

/**
 * Days off that are known before. The switch "Here today" says how it is this morning; this says how it will be. Both together decide who gets
 * a new student, who can be offered an hour, and whose work has to be covered. Coming back takes nothing away from anybody.
 */
export type Leave = { id: number; person: number; from: string; to: string; part: Part }
/** A whole day, or until or from half past one. Only a single day can be halved. */
export type Part = '' | 'first' | 'second'
const half = 13.5 * 60 * minute
const isDay = (x: unknown): x is string =>
  /^20\d\d-\d\d-\d\d$/.test(String(x)) && !Number.isNaN(Date.parse(`${x}T00:00:00Z`))
const partAt = (t: number) => (t - startOfToday(t) < half ? 'first' : 'second')

/** For a question to the database about people `p`: is this one off at that moment? */
export const offAt = (t: number) =>
  `EXISTS (SELECT 1 FROM leave l WHERE l.person_id = p.id AND l.from_day <= '${dateIn(t)}' AND l.to_day >= '${dateIn(t)}' AND l.part IN ('','${partAt(t)}'))`
export const isOff = (o: Office, person: number | null, t: number) =>
  Boolean(person && o.db.get(`SELECT 1 FROM people p WHERE p.id = ? AND ${offAt(t)}`, person))

const mine = (o: Office, v: Visitor, person: number) => {
  o.needs(v, 'lead', 'manager')
  const p = o.person(person)
  if (!p || p.role !== 'counsellor' || (v.person.role === 'lead' && p.team_id !== v.person.team_id))
    throw new Refused(403, 'team', 'This person is not in your team.')
  return p
}
/** What this person has agreed with families on those days. Whoever plans the days off sees it first. */
function agreed(o: Office, person: number, from: string, to: string, part: Part) {
  const start = Date.parse(`${from}T00:00:00+05:30`),
    end = Date.parse(`${to}T00:00:00+05:30`) + day
  return o.db
    .all(
      "SELECT * FROM students WHERE owner_id = ? AND erased_at IS NULL AND stage NOT IN ('Enrolled','Closed') AND next_at >= ? AND next_at < ? ORDER BY next_at, id",
      person,
      start,
      end,
    )
    .filter((s) => !part || partAt(s.next_at) === part)
}
export function planLeave(
  o: Office,
  v: Visitor,
  b: { person: number; from: string; to?: string; part?: string },
  trial = false,
) {
  const p = mine(o, v, b.person),
    from = b.from,
    to = b.to || b.from,
    part: Part = from === to && (b.part === 'first' || b.part === 'second') ? b.part : '',
    today = dateIn(o.now())
  if (!isDay(from) || !isDay(to) || to < from || to < today)
    throw new Refused(400, 'days', 'Choose the first and the last day off, from today on.')
  if (Date.parse(to) - Date.parse(from) > 120 * day) throw new Refused(400, 'days', 'That is longer than four months.')
  const students = agreed(o, p.id, from, to, part),
    /** Others of the same team who are off on one of these days. */
    others = o.db
      .all(
        'SELECT DISTINCT q.name FROM leave l JOIN people q ON q.id = l.person_id WHERE q.id <> ? AND q.team_id IS ? AND q.left_at IS NULL AND l.from_day <= ? AND l.to_day >= ? ORDER BY q.name',
        p.id,
        p.team_id,
        to,
        from,
      )
      .map((x) => x.name as string)
  if (students.length)
    o.noteList(
      v,
      `Days off of ${p.name}`,
      students.map((s) => s.id as number),
    )
  if (!trial)
    together(o.db, () => {
      o.db.run(
        'INSERT INTO leave (person_id, from_day, to_day, part, by_id, at) VALUES (?,?,?,?,?,?)',
        p.id,
        from,
        to,
        part,
        v.person.id,
        o.now(),
      )
      o.log.write(o.now(), who(v), 'planned days off', `${p.name}: ${from}${to === from ? '' : ` to ${to}`}`)
    })
  return {
    students: students.map((s) => ({ ...o.brief(s), appointment: Boolean(s.next_kind) })),
    others,
  }
}
export function cancelLeave(o: Office, v: Visitor, id: number) {
  const l = o.db.get('SELECT * FROM leave WHERE id = ?', id)
  if (!l) throw new Refused(404, 'days', 'These days off were not found.')
  const p = mine(o, v, l.person_id)
  o.db.run('DELETE FROM leave WHERE id = ?', id)
  o.log.write(o.now(), who(v), 'took back days off', `${p.name}: ${l.from_day}`)
  o.giveWaiting()
}
/** Somebody came in on a day off. Only this day counts as worked, the days around it stay. */
export function cameIn(o: Office, person: number) {
  const now = o.now(),
    today = dateIn(now)
  for (const l of o.db.all(
    'SELECT * FROM leave WHERE person_id = ? AND from_day <= ? AND to_day >= ?',
    person,
    today,
    today,
  )) {
    o.db.run('DELETE FROM leave WHERE id = ?', l.id)
    for (const [from, to] of [
      [l.from_day, dateIn(now - day)],
      [dateIn(now + day), l.to_day],
    ])
      if (from <= to)
        o.db.run(
          'INSERT INTO leave (person_id, from_day, to_day, part, by_id, at) VALUES (?,?,?,?,?,?)',
          person,
          from,
          to,
          '',
          l.by_id,
          l.at,
        )
  }
}
/** Who is off, today and later. */
export const leaves = (o: Office, team: number | null): Leave[] =>
  o.db
    .all(
      `SELECT l.* FROM leave l JOIN people p ON p.id = l.person_id WHERE l.to_day >= ? AND p.left_at IS NULL AND p.hidden = 0 ${team ? 'AND p.team_id = ?' : ''} ORDER BY l.from_day, l.id`,
      dateIn(o.now()),
      ...(team ? [team] : []),
    )
    .map((l) => ({ id: l.id, person: l.person_id, from: l.from_day, to: l.to_day, part: l.part }))
