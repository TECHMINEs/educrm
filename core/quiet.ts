import { day, hour, startOfToday, type Office, type Visitor } from './office.ts'
import { topics } from './words.ts'
import { channelNames, type Channel } from './types.ts'

/**
 * Nobody complains about the student who simply stops writing. These had asked real questions, have an answer, and then went silent,
 * with nothing planned. The furthest along come first: they are the most to lose. Writing to them again is our wish and not theirs, so it is for adults only.
 */
export const quietDays = 4
const quietWhere =
  "s.stage IN ('Contacted','Counselled','Applied','Documents','Offer') AND s.erased_at IS NULL AND s.waiting_since IS NULL AND s.next_at IS NULL AND s.last_at < ? AND s.last_at > ? AND (s.age_known = 1 AND s.under18 = 0)"
const steps = ['Contacted', 'Counselled', 'Applied', 'Documents', 'Offer']
/** Everybody is looked at before the list is cut: with a limit first, the one student with an offer could be the one left out. */
function quietOnes(o: Office, v: Visitor) {
  const scope = o.scope(v.person),
    now = o.now()
  return (
    o.db
      .all(
        `SELECT s.* FROM students s WHERE ${scope.where} AND ${quietWhere} AND NOT EXISTS (SELECT 1 FROM consents c WHERE c.student_id = s.id AND c.allowed = 0 AND c.how LIKE 'Wrote %') AND (SELECT count(*) FROM events e WHERE e.student_id = s.id AND e.direction = 'in') >= 2 ORDER BY s.last_at DESC, s.id`,
        ...scope.values,
        now - quietDays * day,
        now - 45 * day,
      )
      // Whoever wrote STOP, on any channel, has the right to be quiet. The others need a way that is open.
      .filter((s) =>
        o.facts(s.id).ways.some((w) => w.ok && ['whatsapp', 'email', 'webchat', 'call'].includes(w.channel)),
      )
      .sort((a, b) => steps.indexOf(b.stage) - steps.indexOf(a.stage) || b.last_at - a.last_at)
  )
}
export const quietIds = (o: Office, v: Visitor) => quietOnes(o, v).map((s) => s.id as number)
export function wentQuiet(o: Office, v: Visitor, limit = 8) {
  const all = quietOnes(o, v)
  return { list: all.slice(0, limit).map((s) => o.brief(s)), count: all.length }
}
export const isQuiet = (s: any, now: number) =>
  steps.includes(s.stage) &&
  !s.waiting_since &&
  !s.next_at &&
  s.last_at < now - quietDays * day &&
  s.last_at > now - 45 * day
/** Picks up the thread where it was left: with their own last question, not with "just checking in". */
export function threadAgain(first: string, topic: string | null, hindi: boolean): string {
  const t = topics.find((x) => x.key === topic && !['no', 'parent', 'callme', 'payment'].includes(x.key)),
    about: Record<string, string> = {
      fees: 'फ़ीस',
      scholarship: 'छात्रवृत्ति',
      hostel: 'हॉस्टल',
      eligibility: 'योग्यता',
      deadline: 'आख़िरी तारीख़',
      apply: 'आवेदन',
      documents: 'दस्तावेज़',
      placement: 'प्लेसमेंट',
      visit: 'कैंपस देखने',
      course: 'कोर्स',
    },
    words: Record<string, string> = {
      fees: 'the fees',
      scholarship: 'a scholarship',
      hostel: 'the hostel',
      eligibility: 'whether you can apply',
      deadline: 'the last date',
      apply: 'applying',
      documents: 'the documents',
      placement: 'jobs after the course',
      visit: 'visiting the campus',
      course: 'the course',
    }
  return hindi
    ? `नमस्ते${first ? ` ${first}` : ''}, ${t ? `पिछली बार आपने ${about[t.key]} के बारे में पूछा था। क्या वह साफ़ हो गया, या कुछ बाकी है?` : 'क्या दाख़िले के बारे में कोई सवाल बाकी है?'} मैं मदद के लिए यहाँ हूँ।`
    : `Hi${first ? ` ${first}` : ''}, ${t ? `last time you asked about ${words[t.key]}. Is that clear now, or is something still open?` : 'is there anything about admission that is still open?'} I am here to help.`
}

/** When somebody usually writes, if there is a clear habit: "between 6 and 9 PM". */
export function usualHours(times: number[]): { from: number; to: number } | null {
  if (times.length < 4 || new Set(times.map(startOfToday)).size < 2) return null
  const hours = times.map((t) => Math.floor((t - startOfToday(t)) / hour))
  let best = { from: 0, n: 0 }
  for (let from = 6; from <= 20; from++) {
    const n = hours.filter((h) => h >= from && h < from + 3).length
    if (n > best.n) best = { from, n }
  }
  return best.n / hours.length >= 0.6 ? { from: best.from, to: best.from + 3 } : null
}

const several = (n: number, one: string, many = `${one}s`) =>
  n === 0 ? `No ${one}` : n === 1 ? `One ${one}` : `${n} ${many}`
/** What an owner asks in the evening, in sentences. Every number is counted from the office's own records of that day. */
export function dayInWords(o: Office, v: Visitor, back: number): { at: number; lines: string[] } {
  const from = startOfToday(o.now()) - back * day,
    to = Math.min(from + day, o.now() + 1),
    scope = o.scope(v.person),
    n = (sql: string, ...values: unknown[]) => o.db.get(sql, ...scope.values, ...values)!.n as number,
    where = `FROM students s WHERE ${scope.where}`,
    events = `FROM events e JOIN students s ON s.id = e.student_id WHERE ${scope.where} AND e.at >= ? AND e.at < ?`
  const came = n(`SELECT count(*) AS n ${where} AND s.created_at >= ? AND s.created_at < ?`, from, to),
    quick = n(
      `SELECT count(*) AS n ${where} AND s.created_at >= ? AND s.created_at < ? AND s.first_reply_at - s.created_at <= ?`,
      from,
      to,
      hour,
    ),
    none = n(
      `SELECT count(*) AS n ${where} AND s.created_at >= ? AND s.created_at < ? AND s.first_reply_at IS NULL`,
      from,
      to,
    ),
    enrolled =
      n(`SELECT count(*) AS n ${events} AND e.kind = 'stage' `, from, to) &&
      new Set(
        o.db
          .all(`SELECT e.student_id, e.body_enc ${events} AND e.kind = 'stage'`, ...scope.values, from, to)
          .filter((e) => {
            try {
              return o.keys.unlock(e.body_enc, `event:${e.student_id}`).endsWith('→ Enrolled')
            } catch {
              return false
            }
          })
          .map((e) => e.student_id as number),
      ).size,
    ins = n(`SELECT count(*) AS n ${events} AND e.direction = 'in'`, from, to),
    ways = o.db.all(
      `SELECT e.channel, count(*) AS n ${events} AND e.direction = 'in' GROUP BY e.channel ORDER BY n DESC LIMIT 2`,
      ...scope.values,
      from,
      to,
    ),
    asked = o.db.get(
      `SELECT json_extract(e.extra, '$.topic') AS topic, count(*) AS n ${events} AND e.direction = 'in' AND json_extract(e.extra, '$.topic') IS NOT NULL GROUP BY topic ORDER BY n DESC LIMIT 1`,
      ...scope.values,
      from,
      to,
    ),
    most = o.db.get(
      `SELECT p.name, count(DISTINCT e.student_id) AS n FROM events e JOIN students s ON s.id = e.student_id JOIN people p ON p.id = e.person_id WHERE ${scope.where} AND e.at >= ? AND e.at < ? AND e.direction = 'out' GROUP BY p.id ORDER BY n DESC LIMIT 1`,
      ...scope.values,
      from,
      to,
    ),
    open = n(
      `SELECT count(*) AS n ${where} AND s.waiting_since < ? AND s.waiting_since IS NOT NULL AND s.erased_at IS NULL AND (s.under18 = 0 OR s.parent_ok_at IS NOT NULL)`,
      to,
    ),
    quiet = back === 0 ? wentQuiet(o, v, 0).count : 0,
    lines: string[] = []
  if (!came && !ins) return { at: from, lines: ['Nobody wrote or came on this day.'] }
  lines.push(
    came
      ? `${several(came, 'new student')} arrived. ${quick === came ? 'All had an answer within an hour.' : `${quick} had an answer within an hour${none ? `, ${none} still ${none === 1 ? 'has' : 'have'} none` : ''}.`}`
      : 'No new student arrived.',
  )
  lines.push(
    `${several(ins, 'message or call', 'messages and calls')} came in${ways.length ? `, most by ${ways.map((w) => channelNames[w.channel as Channel]).join(' and ')}` : ''}.${asked ? ` The most common question: ${topics.find((t) => t.key === asked.topic)?.name.toLowerCase() ?? asked.topic}.` : ''}`,
  )
  if (most) lines.push(`${most.name} wrote or spoke to the most students: ${most.n}.`)
  if (enrolled) lines.push(`${several(enrolled, 'student')} enrolled.`)
  if (open)
    lines.push(
      back
        ? `${several(open, 'student from that day is', 'students from that day are')} still waiting now.`
        : `${several(open, 'student is', 'students are')} waiting now.`,
    )
  if (quiet)
    lines.push(
      `${several(quiet, 'student has', 'students have')} gone quiet and ${quiet === 1 ? 'has' : 'have'} no plan. The counsellors see them under Today.`,
    )
  return { at: from, lines }
}
