import type { Office } from './office.ts'
import { topics } from './words.ts'
import type { Channel } from './types.ts'

/**
 * What a student asked and nobody has answered yet. Each question points to the message it came from; no words are copied.
 * The topic only groups them: "Is there a hostel?" and "What does a room cost?" stay two questions under one name.
 * A reply settles what it covers and nothing else. Whoever sends it can correct what the office took it for.
 */
export type Question = {
  id: number
  event: number
  topic: string
  name: string
  /** The course that it is about, where the answer differs from course to course. Empty: the one in the file. */
  subject: string
  at: number
  channel: Channel
  text: string
  /** The words in it that ask this, where the message says more than that. */
  part: string
  /** An answer is on its way and no provider has taken it yet. Nobody needs to write it again, and it isn't settled either. */
  pending: boolean
}
/** Not a question to answer in words: a call is planned, a parent is a person, a no is a no. */
const none = ['callme', 'parent', 'no']
export const nameOf = (topic: string) => topics.find((t) => t.key === topic)?.name ?? 'Another question'

/** `subjects`: the courses that a topic is asked about in these words. `more`: one of the questions in them could not be sorted. */
export function hear(
  o: Office,
  student: number,
  event: number,
  at: number,
  text: string,
  clear: string[],
  subjects: (topic: string) => string[] = () => [],
  more = false,
) {
  const asked = clear.filter((t) => !none.includes(t))
  // A question mark after words that nobody could sort is still a question. "Really?" is none.
  if (!asked.length && clear.every((t) => t === 'no') && /\?/.test(text) && text.trim().split(/\s+/).length > 2)
    asked.push('other')
  // One question of two was understood. The other one stays open for a person, instead of vanishing with the first answer.
  else if (more) asked.push('other')
  for (const topic of asked)
    for (const subject of subjects(topic).length ? subjects(topic) : [''])
      o.db.run(
        'INSERT OR IGNORE INTO questions (student_id, event_id, topic, subject, at) VALUES (?,?,?,?,?)',
        student,
        event,
        topic,
        subject,
        at,
      )
}
export const openIds = (o: Office, student: number) =>
  o.db.all<{ id: number; topic: string; subject: string; at: number; event_id: number }>(
    'SELECT id, topic, subject, at, event_id FROM questions WHERE student_id = ? AND done_at IS NULL AND done_event IS NULL ORDER BY at, id',
    student,
  )
export function openOnes(
  o: Office,
  student: number,
  read: (event: any) => string,
  where: (text: string) => Map<string, string>,
): Question[] {
  const words = (text: string, topic: string) => {
    const part = where(text).get(topic) ?? ''
    return { text: text.slice(0, 160), part: part.length < text.trim().length ? part.slice(0, 160) : '' }
  }
  return o.db
    .all(
      'SELECT id, topic, subject, at, event_id, done_event FROM questions WHERE student_id = ? AND done_at IS NULL ORDER BY at, id',
      student,
    )
    .flatMap((q) => {
      const e = o.db.get('SELECT * FROM events WHERE id = ?', q.event_id)
      return e
        ? [
            {
              id: q.id,
              event: e.id,
              topic: q.topic,
              name: nameOf(q.topic),
              subject: q.subject,
              at: q.at,
              channel: e.channel,
              ...words(read(e), q.topic),
              pending: q.done_event !== null,
            },
          ]
        : []
    })
}
/** `event`: the reply that answers them. Until a provider has taken it, they are only on their way to being answered. */
export function settle(
  o: Office,
  student: number,
  ids: number[],
  event: number | null,
  person: number | null,
  pending = false,
) {
  for (const id of ids)
    o.db.run(
      'UPDATE questions SET done_at = ?, done_event = ?, done_by = ? WHERE id = ? AND student_id = ? AND done_at IS NULL AND done_event IS NULL',
      pending ? null : o.now(),
      event,
      person,
      id,
      student,
    )
}
/** A provider has taken the reply. */
export const accepted = (o: Office, event: number) =>
  o.db.run('UPDATE questions SET done_at = ? WHERE done_event = ? AND done_at IS NULL', o.now(), event)
/** The reply never arrived, or was taken back. What it covered is open again. */
export const reopen = (o: Office, event: number) =>
  o.db.run('UPDATE questions SET done_at = NULL, done_event = NULL, done_by = NULL WHERE done_event = ?', event)
