import type { Office } from './office.ts'
import type { Channel, Outgoing } from './types.ts'

/**
 * Practice only. A made-up student has the phone in hand: the message arrives, is read, and a few seconds later there is an answer.
 * Whoever still waits for something asks for it again, everybody else says thank you. Students that a visitor plays answer for themselves.
 */
type Tongue = 'english' | 'hinglish' | 'hindi'
/** Plain thanks. "Okay" or "accha" after "Shall I send photos?" could mean yes, and then somebody would have to act. */
export const thanks: Record<Tongue, string[]> = {
    english: ['Thank you so much 🙏', 'Got it, thank you!', 'Thank you for the quick reply!', 'Thanks a lot!'],
    hinglish: [
      'Bahut bahut dhanyavaad 🙏',
      'Shukriya, thank you so much',
      'Thank you so much 🙏',
      'Aapka bahut dhanyavaad',
    ],
    hindi: ['बहुत बहुत धन्यवाद 🙏', 'शुक्रिया, बहुत धन्यवाद', 'आपका बहुत धन्यवाद 🙏', 'धन्यवाद, बहुत शुक्रिया'],
  },
  /** What is still open, in the words of somebody who asks a second time. */
  still: Record<Tongue, Record<string, string>> = {
    english: {
      fees: 'Thank you! And what is the fee for a year?',
      deadline: 'Thank you! And what is the last date to apply?',
      hostel: 'Thank you! And is there a hostel?',
      scholarship: 'Thank you! And is there a scholarship?',
      documents: 'Thank you! And which documents do I need?',
      placement: 'Thank you! And how are the placements?',
      visit: 'Thank you! And when can I visit the campus?',
    },
    hinglish: {
      fees: 'Dhanyavaad! Aur ek saal ki fees kitni hai?',
      deadline: 'Dhanyavaad! Aur last date kab hai?',
      hostel: 'Dhanyavaad! Aur hostel hai kya?',
      scholarship: 'Dhanyavaad! Aur scholarship milegi kya?',
      documents: 'Dhanyavaad! Aur kaun se documents chahiye?',
      placement: 'Dhanyavaad! Aur placement kaisa hai?',
      visit: 'Dhanyavaad! Aur campus kab aa sakte hain?',
    },
    hindi: {
      fees: 'धन्यवाद! और एक साल की फ़ीस कितनी है?',
      deadline: 'धन्यवाद! और आख़िरी तारीख़ कब है?',
      hostel: 'धन्यवाद! और क्या हॉस्टल है?',
      scholarship: 'धन्यवाद! और क्या छात्रवृत्ति मिलेगी?',
      documents: 'धन्यवाद! और कौन से काग़ज़ चाहिए?',
      placement: 'धन्यवाद! और प्लेसमेंट कैसा है?',
      visit: 'धन्यवाद! और कैंपस कब आ सकते हैं?',
    },
  }
const speaks = (text: string, language: string): Tongue =>
  /[\u0900-\u097f]/.test(text)
    ? 'hindi'
    : language === 'Hindi' ||
        /\b(?:hai|kya|kitni|kitna|kab|mera|meri|papa|chahiye|chahte|kijiye|kijiyega|batao|bataiye|aur|nahi)\b/i.test(
          text,
        )
      ? 'hinglish'
      : 'english'

/** What this student writes back to this message, or null when silence is right. */
export function replyTo(o: Office, eventId: number, opened: number): { channel: Channel; text: string } | null {
  const e = o.db.get('SELECT * FROM events WHERE id = ?', eventId)
  if (!e || e.direction !== 'out' || e.kind !== 'message' || !e.person_id) return null
  const extra = JSON.parse(e.extra)
  if (extra.many || extra.auto || extra.parent || !['sent', 'delivered', 'read'].includes(e.status)) return null
  const s = o.db.get(
    "SELECT id, language FROM students WHERE id = ? AND created_at < ? AND erased_at IS NULL AND stage NOT IN ('Closed','Enrolled')",
    e.student_id,
    opened,
  )
  if (!s) return null
  // Somebody wrote again meanwhile, or this student has said enough for today.
  if (
    o.db.get(
      "SELECT 1 FROM events WHERE student_id = ? AND id > ? AND direction IN ('in','out') AND kind = 'message'",
      s.id,
      eventId,
    )
  )
    return null
  const since = o.db.all("SELECT id FROM events WHERE student_id = ? AND direction = 'in' AND at >= ?", s.id, opened)
  if (since.length >= 3) return null
  const last = o.db.get(
      "SELECT body_enc FROM events WHERE student_id = ? AND direction = 'in' AND kind = 'message' ORDER BY id DESC LIMIT 1",
      s.id,
    ),
    tongue = speaks(last ? o.keys.unlock(last.body_enc, `event:${s.id}`) : '', String(s.language ?? '')),
    open = o.db
      .all('SELECT topic FROM questions WHERE student_id = ? AND done_at IS NULL ORDER BY id', s.id)
      .map((q) => q.topic as string),
    again = open.map((t) => still[tongue][t]).find(Boolean)
  // An open question that has no words of its own here is left alone: "thank you" would sound as if it was answered.
  if (open.length && !again) return null
  return { channel: e.channel as Channel, text: again ?? thanks[tongue][Number(s.id) % 4]! }
}

/** Everything that happens on the other side after a message has left the practice office. */
export function otherSide(o: Office, out: Outgoing, eventId: number, opened: number) {
  if (!['whatsapp', 'sms', 'email', 'webchat'].includes(out.channel)) return
  const later = (ms: number, f: () => void) => {
    const t = setTimeout(() => {
      try {
        f()
      } catch {
        /* the office was closed meanwhile, or a limit stood in the way */
      }
    }, ms) as unknown as { unref?: () => void }
    t.unref?.()
  }
  const status = (s: 'delivered' | 'read') =>
    o.status({ channel: out.channel, providerId: `practice-${eventId}`, status: s })
  if (out.channel !== 'webchat') later(700, () => status('delivered'))
  if (out.channel === 'whatsapp') later(1700, () => status('read'))
  later(3600, () => {
    const r = replyTo(o, eventId, opened)
    if (!r) return
    const e = o.db.get('SELECT student_id FROM events WHERE id = ?', eventId)!,
      kind = r.channel === 'email' ? 'email' : r.channel === 'webchat' ? 'chat' : 'phone',
      value = o.practiceContact(e.student_id, kind, 'student')
    if (!value) return
    o.receive({
      channel: r.channel,
      kind: 'message',
      from: kind === 'email' ? { email: value } : kind === 'chat' ? { chat: value } : { phone: value },
      text: r.text,
    })
  })
}
