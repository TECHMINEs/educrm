import { day, type Office } from './office.ts'
import { isOpen } from './hours.ts'

/**
 * Rule 6(c): the log is no use if nobody reads it. This reads it: what did somebody do in the last day that they don't usually do?
 * Every line is a plain count that the manager can look up in the log. It accuses nobody; there is often a good reason.
 */
export type Unusual = { person: number; name: string; text: string; at: number; weight: number }
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

export function unusual(o: Office): Unusual[] {
  const now = o.now(),
    from = now - day,
    out: Unusual[] = []
  for (const p of o.db.all("SELECT id, name FROM people WHERE hidden = 0 AND left_at IS NULL AND role <> 'manager'")) {
    const add = (weight: number, at: number, text: string) =>
        out.push({ person: p.id as number, name: p.name as string, text, at, weight }),
      seen = (action: string, detail = '%') =>
        o.db.get(
          'SELECT count(*) AS n, max(at) AS at FROM log WHERE person_id = ? AND action = ? AND detail LIKE ? AND at > ?',
          p.id,
          action,
          detail,
          from,
        ) as { n: number; at: number }
    const poach = seen('alarm', 'Tried to send a private%')
    if (poach.n)
      add(100, poach.at, `Tried ${times(poach.n)} to send a private number or address to a student. It was stopped.`)
    const guess = seen('alarm', 'Compared more%')
    if (guess.n) add(90, guess.at, 'Compared more than ten numbers in an hour. That can be guessing.')
    const limit = seen('alarm', 'Tried to open more%')
    if (limit.n) add(80, limit.at, 'Reached the limit of files for one hour.')
    // Different students on each day, against this person's own usual day.
    const days = o.db.all(
        'SELECT CAST((at + 19800000) / 86400000 AS INTEGER) AS d, count(DISTINCT student_id) AS n FROM log WHERE person_id = ? AND action = ? AND at BETWEEN ? AND ? GROUP BY d',
        p.id,
        'opened student',
        now - 31 * day,
        from,
      ),
      usual = middle(days.map((d) => d.n as number)),
      opened = o.db.get(
        'SELECT count(DISTINCT student_id) AS n, max(at) AS at FROM log WHERE person_id = ? AND action = ? AND at > ?',
        p.id,
        'opened student',
        from,
      ) as { n: number; at: number }
    if (days.length >= 5 && opened.n >= 20 && opened.n >= 2.5 * Math.max(1, usual))
      add(70, opened.at, `Opened ${opened.n} students in a day. ${usual} is usual.`)
    const late = o.db
      .all(
        'SELECT DISTINCT student_id AS id, at FROM log WHERE person_id = ? AND action = ? AND at > ?',
        p.id,
        'opened student',
        from,
      )
      .filter((l) => !isOpen(o.settings.hours, l.at as number))
    const lateOnes = new Set(late.map((l) => l.id)).size
    if (lateOnes >= 5)
      add(60, Math.max(...late.map((l) => l.at as number)), `Opened ${lateOnes} students while the office was closed.`)
    const refused = seen('refused')
    if (refused.n >= 5) add(50, refused.at, `Was refused ${times(refused.n)}, for example at students of others.`)
    const copied = seen('tried')
    if (copied.n >= 3) add(40, copied.at, `Tried ${times(copied.n)} to copy, print or photograph the screen.`)
    const desk = o.db.get(
      "SELECT count(*) AS n, max(l.at) AS at FROM log l WHERE l.person_id = ? AND l.action = 'checked parent' AND l.at > ? AND NOT EXISTS (SELECT 1 FROM log a WHERE a.student_id = l.student_id AND a.action = 'parent agreed')",
      p.id,
      from,
    ) as { n: number; at: number }
    if (desk.n >= 3)
      add(30, desk.at, `Noted ${desk.n} parents as agreed at the desk, without a message from their phones.`)
  }
  return out.sort((a, b) => b.weight - a.weight || b.at - a.at).slice(0, 8)
}

/** The office's page asks every few seconds. What is unusual doesn't change that fast. */
const kept = new WeakMap<Office, { at: number; list: Unusual[] }>()
export function unusualLately(o: Office): Unusual[] {
  const k = kept.get(o)
  if (k && o.now() - k.at < 30_000 && o.now() >= k.at) return k.list
  const list = unusual(o)
  kept.set(o, { at: o.now(), list })
  return list
}
