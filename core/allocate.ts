import type { Db } from './db.ts'
import type { Person } from './types.ts'
import { offAt } from './leave.ts'

export const toPerson = (row: any): Person => ({
  id: row.id,
  name: row.name,
  role: row.role,
  team_id: row.team_id,
  languages: JSON.parse(row.languages),
  courses: JSON.parse(row.courses),
  capacity: row.capacity,
  present: row.present,
})

export type Load = Person & { open: number; waiting: number }
/** `now`: whoever has a day off is away, whatever the switch of today says. */
export function loads(db: Db, teamId: number | null | undefined, now: number): Load[] {
  const rows = db.all(
    `SELECT p.*, p.present AND NOT ${offAt(now)} AS here, (SELECT count(*) FROM students s WHERE s.owner_id = p.id AND s.stage NOT IN ('Enrolled','Closed')) AS open,
    (SELECT count(*) FROM students s WHERE s.owner_id = p.id AND s.waiting_since IS NOT NULL AND (s.under18 = 0 OR s.parent_ok_at IS NOT NULL)) AS waiting
    FROM people p WHERE p.role = 'counsellor' AND p.hidden = 0 AND p.left_at IS NULL ${teamId ? 'AND p.team_id = ?' : ''} ORDER BY p.name`,
    ...(teamId ? [teamId] : []),
  )
  return rows.map((r) => ({ ...toPerson(r), present: r.here, open: r.open, waiting: r.waiting }))
}

/** Rules that a person can read and argue with: here today, has room, speaks the language, knows the course, then the shortest list. */
export function choose(
  people: Load[],
  student: { language: string; course: string },
): { person: Load; why: string } | null {
  const free = people.filter((p) => p.present && p.open < p.capacity)
  if (!free.length) return null
  const speaks = free.filter((p) => p.languages.includes(student.language))
  const pool = speaks.length ? speaks : free
  const knows = pool.filter((p) => p.courses.includes(student.course))
  const last = knows.length ? knows : pool
  const person = [...last].sort(
    (a, b) => a.open / a.capacity - b.open / b.capacity || a.waiting - b.waiting || a.id - b.id,
  )[0]!
  const why = [
    speaks.length ? `speaks ${student.language}` : `nobody free speaks ${student.language}`,
    knows.length ? `handles ${student.course}` : '',
    `${person.open} of ${person.capacity} students`,
  ]
    .filter(Boolean)
    .join(', ')
  return { person, why }
}
