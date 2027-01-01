import type { Office } from './office.ts'
import { mask } from './hide.ts'
import { bytes } from './crypto.ts'
import { stateName, type State } from './university.ts'
import { channelNames, type Channel } from './types.ts'

const when = (at: number) =>
  new Date(at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })

/** Everything the office keeps about one student, in plain words (Act, section 11). It is made at the moment it goes out, to them alone. Nobody in the office sees it. */
export function copyOf(o: Office, id: number): Uint8Array {
  const s = o.db.get('SELECT * FROM students WHERE id = ?', id)!,
    open = (locked: string, place: string) => {
      try {
        return o.keys.unlock(locked, place)
      } catch {
        return '(damaged entry)'
      }
    },
    title = (x: string) => ['', x, '-'.repeat(x.length)],
    line = (name: string, value: unknown) => (value ? [`${name}: ${value}`] : [])
  const out = [
    `Your data at ${o.settings.college}`,
    `Made on ${when(o.now())} for ${s.ref}. It was sent to you alone.`,
    ...title('Who you are'),
    ...line('Name', o.name(s)),
    ...line('Course', s.course),
    ...line('City', s.city),
    ...line('Language', s.language),
    ...line('Age', s.age_known ? (s.under18 ? 'under 18' : '18 or older') : 'not known'),
    ...line('Stage', s.stage),
    ...line('Came from', `${s.source}, ${when(s.created_at)}`),
    ...title('How we can reach you'),
    ...o.db.all("SELECT * FROM contacts WHERE student_id = ? AND kind <> 'chat' ORDER BY id", id).map(
      (c) =>
        // Shortened here too. They know their own number, and if this letter ever goes astray, nobody learns it.
        `${c.kind === 'phone' ? 'Phone' : 'Email'}${c.whose === 'parent' ? ' of a parent' : ''}: ${mask(c.kind, open(c.value_enc, `contact:${id}`))}${c.wrong_at ? ' (turned out wrong, not used)' : ''}`,
    ),
    ...title('What you allowed'),
    ...o.db
      .all('SELECT * FROM consents WHERE student_id = ? ORDER BY whose DESC, channel', id)
      .map(
        (c) =>
          `${channelNames[c.channel as Channel]}${c.whose === 'parent' ? ' (parent)' : ''}: ${c.allowed === 1 ? 'yes' : 'no'}, ${c.how}, ${when(c.at)}`,
      ),
    ...title('What was said and written'),
    ...o.db
      .all('SELECT * FROM events WHERE student_id = ? ORDER BY at, id', id)
      .map(
        (e) =>
          `${when(e.at)}, ${e.channel === 'office' ? 'in the office' : channelNames[e.channel as Channel]}, ${e.direction === 'in' ? 'from you' : e.direction === 'out' ? 'to you' : e.kind}: ${e.body_enc ? open(e.body_enc, `event:${id}`) : `(${e.kind})`}`,
      ),
    ...title('Documents'),
    ...o.db
      .all('SELECT kind, at FROM papers WHERE student_id = ?', id)
      .map((p) => `${p.kind}: in order, ${when(p.at)}`),
    ...o.db
      .all(
        'SELECT a.*, x.university, x.course FROM applications a JOIN offers x ON x.id = a.offer_id WHERE a.student_id = ? ORDER BY a.id',
        id,
      )
      .map((a) => `Application: ${a.course}, ${a.university}: ${stateName[a.state as State]}, ${when(a.state_at)}`),
    ...o.db
      .all(
        'SELECT d.*, x.university FROM disclosures d JOIN applications a ON a.id = d.application_id JOIN offers x ON x.id = a.offer_id WHERE d.student_id = ? ORDER BY d.id',
        id,
      )
      .map(
        (d) =>
          `You allowed ${d.university} to get: ${(JSON.parse(d.what) as string[]).join(', ')}, ${when(d.at)}${d.used_at ? `, handed over ${when(d.used_at)}` : ''}${d.ended_at ? `, taken back ${when(d.ended_at)}` : ''}`,
      ),
    `Photos and voice messages that you sent: ${o.db.get('SELECT count(*) AS n FROM files WHERE student_id = ?', id)!.n}`,
    ...title('Who else has carried your data'),
    ...(o.settings.helpers.length ? o.settings.helpers : ['Nobody outside the office.']),
    ...title('Your rights'),
    `You can ask for corrections or deletion, name somebody who acts for you, or complain. Ask: ${o.settings.privacy || o.settings.college}. You get an answer within 90 days. After that you can complain to the Data Protection Board of India.`,
    '',
  ]
  return bytes(out.join('\r\n'))
}
