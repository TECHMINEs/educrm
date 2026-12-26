import { canAnswer, minute, type Office, type Visitor } from './office.ts'
import { topics } from './words.ts'
import type { Channel } from './types.ts'

/**
 * Practice only: a little life while somebody watches the office. Known made-up students write again, and counsellors answer.
 * The three people whom a visitor can be are left alone, so that nobody's list changes under their hands.
 */
const visitors = [1, 2, 5]
let last = 0
export function practiceMoment(o: Office) {
  const now = o.now()
  if (now - last < 3500) return
  last = now
  const any = <T>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)]
  const waiting = o.db.all(
    `SELECT id, owner_id FROM students s WHERE waiting_since < ? AND ${canAnswer} AND stage NOT IN ('Closed','Enrolled') AND owner_id IN (SELECT id FROM people WHERE present = 1) AND owner_id NOT IN (${visitors.join(',')}) ORDER BY waiting_since LIMIT 8`,
    now - minute,
  )
  try {
    if (waiting.length > 5 && Math.random() < 0.55) {
      const s = any(waiting)!,
        v: Visitor = {
          person: o.person(s.owner_id)!,
          deviceId: s.owner_id,
          address: `192.168.1.${20 + s.owner_id}`,
          sessionPrint: '',
        }
      const file = o.open(v, s.id),
        way =
          file.ways.find((w) => w.ok && w.channel === file.lastChannel) ??
          file.ways.find((w) => w.ok && w.channel === 'whatsapp')
      if (way)
        o.send(
          v,
          s.id,
          way.channel,
          way.channel === 'sms' && file.smsTexts
            ? (file.smsTexts.find((t) => t.topic === file.suggestions[0]?.topic) ?? file.smsTexts[0])!.text
            : (file.suggestions[0]?.text ?? 'Yes, of course. I will find out and write back today.'),
        )
      return
    }
    const channel = any<Channel>(['whatsapp', 'whatsapp', 'whatsapp', 'webchat', 'sms', 'email', 'call'])!,
      kind = channel === 'email' ? 'email' : channel === 'webchat' ? 'chat' : 'phone'
    const c = any(
      o.db.all(
        `SELECT c.*, s.owner_id FROM contacts c JOIN students s ON s.id = c.student_id WHERE c.kind = ? AND c.whose = 'student' AND c.checked = 1 AND s.waiting_since IS NULL AND ${canAnswer} AND s.erased_at IS NULL AND s.stage NOT IN ('Closed','Enrolled') AND s.owner_id NOT IN (${visitors.join(',')}) ORDER BY random() LIMIT 5`,
        kind,
      ),
    )
    if (!c) return
    const value = o.keys.unlock(c.value_enc, `contact:${c.student_id}`),
      text = any(any(topics.filter((t) => !['no', 'parent', 'payment'].includes(t.key)))!.examples)!
    o.receive({
      channel,
      kind: channel === 'call' ? 'call' : 'message',
      from: kind === 'email' ? { email: value } : kind === 'chat' ? { chat: value } : { phone: value },
      text: channel === 'call' ? '' : text,
      about: channel === 'call' ? { missed: true, seconds: 0 } : {},
    })
  } catch {
    /* a limit stood in the way; the next moment is another try */
  }
}
