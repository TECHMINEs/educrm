import { inForce } from './estimate.ts'
import { canAnswer, day, type Office, type Visitor } from './office.ts'
import { quietIds } from './quiet.ts'
import { topics } from './words.ts'
import { unusualLately } from './unusual.ts'

/**
 * What needs somebody, and what the office does by itself. Everything here is counted from the office's own data by fixed rules, so it can be
 * checked by opening the list behind each number. Nothing here writes to anybody.
 */
const going = "s.erased_at IS NULL AND s.stage NOT IN ('Enrolled','Closed')"

/** The lists behind the numbers. The page Students filters with the same words, so a number and its list can't differ. */
export function filterOf(o: Office, v: Visitor, only: string): string | null {
  const now = Math.floor(o.now())
  if (only.startsWith('asks:')) {
    const topic = topics.find((t) => t.key === only.slice(5))?.key
    return topic
      ? `s.stage <> 'Closed' AND EXISTS (SELECT 1 FROM questions q WHERE q.student_id = s.id AND q.done_at IS NULL AND q.topic = '${topic}')`
      : null
  }
  switch (only) {
    case 'waiting':
      return `s.waiting_since IS NOT NULL AND ${canAnswer}`
    case 'overdue':
      return `s.next_at < ${now} AND s.stage NOT IN ('Enrolled','Closed')`
    case 'first':
      return `s.waiting_since IS NOT NULL AND s.first_reply_at IS NULL AND ${canAnswer} AND ${going}`
    case 'papers':
      return `s.stage = 'Documents' AND s.waiting_since IS NULL AND (SELECT count(*) FROM papers p WHERE p.student_id = s.id) < 4`
    case 'nobody':
      return `s.owner_id IS NULL AND ${going}`
    case 'quiet':
      return `s.id IN (${quietIds(o, v).join(',') || 0})`
  }
  return null
}

export type Need = { key: string; count: number; since: number | null }
/** Six kinds of open work, each with the number of students and the oldest. Those with nobody in them are left out. */
export function needs(o: Office, v: Visitor): Need[] {
  const scope = o.scope(v.person)
  return (
    [
      ['overdue', 's.next_at'],
      ['waiting', 's.waiting_since'],
      ['first', 's.waiting_since'],
      ['nobody', 's.created_at'],
      ['papers', 's.last_at'],
      ['quiet', 's.last_at'],
    ] as const
  )
    .map(([key, since]) => {
      const r = o.db.get(
        `SELECT count(*) AS n, min(${since}) AS since FROM students s WHERE ${scope.where} AND s.erased_at IS NULL AND ${filterOf(o, v, key)}`,
        ...scope.values,
      )!
      return { key, count: r.n as number, since: (r.since as number | null) ?? null }
    })
    .filter((x) => x.count)
}

export type Asked = { topic: string; name: string; students: number; since: number; held: boolean }
/** One question of many students is one decision. `held`: the approved answer names a fee that isn't valid, so it can't go out. */
export function askedByMany(o: Office, v: Visitor, atLeast = 3): Asked[] {
  const scope = o.scope(v.person),
    valid = inForce(o.fees(), o.now())
  return o.db
    .all(
      `SELECT q.topic, count(DISTINCT q.student_id) AS n, min(q.at) AS since FROM questions q JOIN students s ON s.id = q.student_id WHERE ${scope.where} AND s.erased_at IS NULL AND s.stage <> 'Closed' AND q.done_at IS NULL GROUP BY q.topic HAVING n >= ? ORDER BY n DESC, since LIMIT 6`,
      ...scope.values,
      atLeast,
    )
    .flatMap((r) => {
      const t = topics.find((x) => x.key === r.topic)
      if (!t) return []
      const says = o.settings.answers[t.key]?.english ?? t.answer
      return [
        {
          topic: t.key,
          name: t.name,
          students: r.n as number,
          since: r.since as number,
          held: !valid && /\{fee\}|\{room\}/.test(says),
        },
      ]
    })
}

export type Rule = { key: string; count: number; last: number | null }
/** What the office did without being told, in the last seven days. */
export function byItself(o: Office): { since: number; rules: Rule[] } {
  const since = o.now() - 7 * day
  const of = (sql: string, ...values: unknown[]) => {
    const r = o.db.get(sql, ...values)!
    return { count: r.n as number, last: (r.last as number | null) ?? null }
  }
  const events = (where: string) =>
    of(`SELECT count(*) AS n, max(at) AS last FROM events WHERE at > ? AND ${where}`, since)
  const log = (where: string) => of(`SELECT count(*) AS n, max(at) AS last FROM log WHERE at > ? AND ${where}`, since)
  const odd = unusualLately(o)
  return {
    since,
    rules: [
      {
        key: 'give',
        ...of(
          "SELECT count(*) AS n, max(created_at) AS last FROM students WHERE created_at > ? AND source <> 'Walk-in' AND owner_id IS NOT NULL",
          since,
        ),
      },
      {
        key: 'read',
        ...of("SELECT count(*) AS n, max(at) AS last FROM questions WHERE at > ? AND topic <> ''", since),
      },
      { key: 'closed', ...events("direction = 'out' AND json_extract(extra, '$.auto') IS NOT NULL") },
      { key: 'hide', ...events("direction = 'in' AND json_extract(extra, '$.hidden')") },
      { key: 'private', ...log("action = 'alarm' AND detail LIKE 'Tried to send a private%'") },
      { key: 'stop', ...log("action = 'consent withdrawn' AND address = 'gateway'") },
      { key: 'outside', ...log("action = 'refused' AND person_id IS NULL") },
      { key: 'unusual', count: odd.length, last: odd.length ? Math.max(...odd.map((x) => x.at)) : null },
    ],
  }
}
