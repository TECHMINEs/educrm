import { adult, type Office, type Visitor } from './office.ts'
import { day, hour, minute } from './time.ts'
import { isOpen } from './hours.ts'
import { topics } from './words.ts'

/**
 * What went together with an application in this office. Two groups of students, how many of each applied, and whether the difference can be chance.
 * It counts; it never says that one thing caused the other. Only things from a student's first days are compared, so that an application can't be its own reason.
 */
export type Verdict = 'clear' | 'chance' | 'few'
export type Group = { name: string; n: number; won: number }
export type Factor = { key: string; title: string; groups: [Group, Group]; verdict: Verdict; careful: string }
export type AnswerUse = { topic: string; name: string; n: number; back: number; verdict: Verdict; less: boolean }

/** With fewer than this in a group, a share says nothing. */
const enough = 20
/** Two shares, compared as a statistician would: only what would come up by chance less than once in a hundred times counts as clear. */
export function compare(a: { n: number; won: number }, b: { n: number; won: number }): Verdict {
  if (a.n < enough || b.n < enough) return 'few'
  const p = (a.won + b.won) / (a.n + b.n),
    spread = Math.sqrt(p * (1 - p) * (1 / a.n + 1 / b.n))
  return spread > 0 && Math.abs(a.won / a.n - b.won / b.n) / spread >= 2.58 ? 'clear' : 'chance'
}
const applied = ['Applied', 'Documents', 'Offer', 'Enrolled']

export const wins = (o: Office, v: Visitor) => winsIn(o, o.scope(v.person))
function winsIn(o: Office, scope: { where: string; values: unknown[] }) {
  const now = o.now(),
    // Younger ones may still apply, and older ones belong to another season.
    from = now - 180 * day,
    to = now - 14 * day
  const students = o.db.all(
    `SELECT s.id, s.created_at AS at, s.first_reply_at AS reply, s.stage,
       EXISTS (SELECT 1 FROM events e WHERE e.student_id = s.id AND e.kind IN ('call','video') AND e.at < s.created_at + ${7 * day}
         AND (json_extract(e.extra, '$.outcome') = 'Talked' OR (e.direction = 'in' AND coalesce(json_extract(e.extra, '$.seconds'), 0) > 0))) AS talked,
       EXISTS (SELECT 1 FROM events e WHERE e.student_id = s.id AND e.kind = 'visit' AND e.at < s.created_at + ${14 * day}) AS visited,
       (SELECT count(DISTINCT e.channel) FROM events e WHERE e.student_id = s.id AND e.direction = 'in' AND e.at < s.created_at + ${7 * day}) AS ways
     FROM students s WHERE ${scope.where} AND s.erased_at IS NULL AND ${adult} AND s.created_at BETWEEN ? AND ?`,
    ...scope.values,
    from,
    to,
  )
  // Whoever is closed today may have applied before.
  const once = new Set<number>(
    o.db
      .all(
        `SELECT DISTINCT r.student_id AS id FROM reached r JOIN students s ON s.id = r.student_id WHERE ${scope.where} AND r.stage IN ('Applied','Documents','Offer','Enrolled') AND s.created_at BETWEEN ? AND ?`,
        ...scope.values,
        from,
        to,
      )
      .map((r) => r.id as number),
  )
  const won = (s: any) => applied.includes(s.stage) || once.has(s.id)
  const factor = (
    key: string,
    title: string,
    names: [string, string],
    split: (s: any) => boolean,
    careful: string,
    list = students,
  ): Factor => {
    const group = (name: string, of: any[]): Group => ({ name, n: of.length, won: of.filter(won).length }),
      groups: [Group, Group] = [
        group(names[0], list.filter(split)),
        group(
          names[1],
          list.filter((s) => !split(s)),
        ),
      ]
    return { key, title, groups, verdict: compare(groups[0], groups[1]), careful }
  }
  const factors = [
    factor(
      'reply',
      'A quick first answer',
      ['Within 30 minutes', 'Later, or never'],
      (s) => s.reply !== null && s.reply - s.at <= quickly,
      'Only students who wrote while the office was open, so that nights don’t distort it.',
      students.filter((s) => isOpen(o.settings.hours, s.at)),
    ),
    factor(
      'talked',
      'A talk in the first week',
      ['Talked by phone or video', 'Only wrote'],
      (s) => Boolean(s.talked),
      'Whoever picks up may have been more interested from the start.',
    ),
    factor(
      'visited',
      'A visit in the first two weeks',
      ['Came to the college', 'Did not come'],
      (s) => Boolean(s.visited),
      'Whoever comes may have decided already.',
    ),
    factor(
      'ways',
      'More than one channel',
      ['Two channels or more', 'One channel'],
      (s) => s.ways > 1,
      'Whoever writes more is easier to reach, and often more interested.',
    ),
  ]
  // Approved answers: did the student write again within two days?
  const uses = o.db.all(
    `SELECT json_extract(e.extra, '$.used') AS topic,
       EXISTS (SELECT 1 FROM events i WHERE i.student_id = e.student_id AND i.direction = 'in' AND i.at > e.at AND i.at <= e.at + ${48 * hour}) AS back
     FROM events e JOIN students s ON s.id = e.student_id
     WHERE ${scope.where} AND e.direction = 'out' AND json_extract(e.extra, '$.used') IS NOT NULL AND ${adult} AND e.status IN ('sent','delivered','read') AND e.at BETWEEN ? AND ?`,
    ...scope.values,
    from,
    now - 2 * day,
  )
  const count = (of: any[]) => ({ n: of.length, won: of.filter((u) => u.back).length }),
    answers: AnswerUse[] = [...new Set(uses.map((u) => u.topic as string))]
      .map((topic) => {
        const a = count(uses.filter((u) => u.topic === topic)),
          rest = count(uses.filter((u) => u.topic !== topic))
        return {
          topic,
          name: topic === 'again' ? 'Pick up the thread' : (topics.find((t) => t.key === topic)?.name ?? topic),
          n: a.n,
          back: a.won,
          verdict: compare(a, rest),
          less: a.won / Math.max(1, a.n) < rest.won / Math.max(1, rest.n),
        }
      })
      .sort((a, b) => b.n - a.n)
  const share = (g: Group) => g.won / Math.max(1, g.n),
    best = factors
      .filter((f) => f.verdict === 'clear' && share(f.groups[0]) > share(f.groups[1]))
      .sort((a, b) => share(b.groups[0]) - share(b.groups[1]) - (share(a.groups[0]) - share(a.groups[1])))[0]
  return {
    students: students.length,
    won: students.filter(won).length,
    factors,
    answers,
    best: best?.key ?? null,
    practice: o.settings.practice,
  }
}

/** How long a first answer counts as quick. */
export const quickly = 30 * minute
const learned = new WeakMap<Office, { at: number; quick: boolean }>()
/**
 * What the office learns changes its work: only where a quick first answer clearly goes together with applications,
 * new students carry a clock for their first half hour. Looked at again every ten minutes.
 */
export function quickMatters(o: Office): boolean {
  const k = learned.get(o),
    now = o.now()
  if (k && now >= k.at && now - k.at < 10 * minute) return k.quick
  const f = winsIn(o, { where: '1=1', values: [] }).factors.find((x) => x.key === 'reply')!,
    share = (g: Group) => g.won / Math.max(1, g.n),
    quick = f.verdict === 'clear' && share(f.groups[0]) > share(f.groups[1])
  learned.set(o, { at: now, quick })
  return quick
}
/** Until when a first answer is a quick one, for a student who has none yet. null: too late for that, or it makes no difference in this office. */
export const quicklyUntil = (o: Office, s: any): number | null =>
  s.waiting_since && !s.first_reply_at && s.created_at > o.now() - quickly && quickMatters(o)
    ? s.created_at + quickly
    : null
