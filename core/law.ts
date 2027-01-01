import { forgetApplications } from './offers.ts'
import { day, hour, Refused, startOfToday, who, writable, type Office, type Visitor } from './office.ts'
import { together } from './db.ts'
import { toB64 } from './crypto.ts'
import { findContacts, hideContacts } from './hide.ts'
import { breachLetter } from './notice.ts'
import { sawList } from './manage.ts'
import type { Channel } from './types.ts'

/** What the Digital Personal Data Protection Act and its Rules of 2025 ask of the office. Each part names its rule. */
export const year = 365 * day

const kinds = ['copy', 'correct', 'delete', 'nominate', 'complaint'] as const
export function privacy(o: Office, v: Visitor) {
  const list = o.db.all('SELECT * FROM privacy_requests ORDER BY done_at IS NOT NULL, due_at LIMIT 50').map((r) => ({
    id: r.id,
    kind: r.kind,
    askedAt: r.asked_at,
    dueAt: r.due_at,
    doneAt: r.done_at,
    /** A copy is done when it has gone out, not when somebody pressed the button. */
    copy: r.event_id ? (o.db.get('SELECT status FROM events WHERE id = ?', r.event_id)?.status ?? null) : null,
    outcome: r.outcome_enc ? o.keys.unlock(r.outcome_enc, `request:${r.id}`) : '',
    student: o.brief(o.db.get('SELECT * FROM students WHERE id = ?', r.student_id)),
  }))
  const n = (sql: string, ...values: unknown[]) => o.db.get(sql, ...values)!.n as number
  sawList(
    o,
    v,
    'Privacy desk',
    0,
    list.map((r) => r.student.id),
  )
  return {
    list,
    contact: o.settings.privacy,
    noParent: n('SELECT count(*) AS n FROM students WHERE under18 = 1 AND parent_ok_at IS NULL AND erased_at IS NULL'),
    under18: n('SELECT count(*) AS n FROM students WHERE under18 = 1 AND erased_at IS NULL'),
    saidNo: n("SELECT count(DISTINCT student_id) AS n FROM consents WHERE allowed = 0 AND how LIKE 'Wrote %'"),
    consents: n('SELECT count(*) AS n FROM consents WHERE allowed = 1'),
    old: oldFiles(o),
    away: n('SELECT count(*) AS n FROM put_away'),
  }
}
export function askPrivacy(o: Office, v: Visitor, studentId: number, kind: string) {
  o.student(v, studentId)
  if (!kinds.includes(kind as 'copy')) throw new Refused(400, 'kind', 'Choose what the student asks for.')
  o.db.run(
    'INSERT INTO privacy_requests (student_id, kind, asked_at, due_at) VALUES (?,?,?,?)',
    studentId,
    kind,
    o.now(),
    o.now() + 90 * day,
  )
  o.log.write(o.now(), who(v), 'privacy request', kind, studentId)
}
/** A deletion is done by EduCRM, a copy when it has left. For everything else a person says what was done. */
export function finishPrivacy(o: Office, v: Visitor, id: number, outcome = '') {
  const r = o.db.get('SELECT * FROM privacy_requests WHERE id = ? AND done_at IS NULL', id)
  if (!r) throw new Refused(404, 'request', 'This request was already done.')
  const said = hideContacts(outcome.trim().slice(0, 300)).text
  if (['correct', 'nominate', 'complaint'].includes(r.kind) && said.length < 5)
    throw new Refused(400, 'outcome', 'Write in a few words what was done and how the student was told.')
  if (r.kind === 'copy' && r.event_id) {
    const status = o.db.get('SELECT status FROM events WHERE id = ?', r.event_id)?.status
    if (['queued', 'retry'].includes(status)) throw new Refused(409, 'way', 'The copy is on its way already.')
  }
  together(o.db, () => {
    if (r.kind === 'copy') {
      o.db.run(
        'UPDATE privacy_requests SET event_id = ?, done_by = ? WHERE id = ?',
        sendCopy(o, v, r.student_id),
        v.person.id,
        id,
      )
      return
    }
    if (r.kind === 'delete') putAway(o, r.student_id, 'Deleted on request')
    o.db.run(
      'UPDATE privacy_requests SET done_at = ?, done_by = ?, outcome_enc = ? WHERE id = ?',
      o.now(),
      v.person.id,
      said ? o.keys.lock(said, `request:${id}`) : null,
      id,
    )
    o.log.write(o.now(), who(v), 'privacy request done', r.kind, r.student_id)
  })
}
/** The copy goes to the student and to nobody else. There is still no export: whoever presses the button never sees it. */
function sendCopy(o: Office, v: Visitor, id: number) {
  // Only to where they have written from themselves. An address that somebody in the office typed proves nothing.
  const channel: Channel | null = o.canReach(id, 'email', 'student', true)
    ? 'email'
    : o.canReach(id, 'whatsapp', 'student', true) && !o.isLate(id, 'student')
      ? 'whatsapp'
      : null
  if (!channel)
    throw new Refused(
      409,
      'way',
      'A copy goes only to an email address that they have written from, or by WhatsApp within a day of their last message. Ask them to write to you first.',
    )
  return o.tell(v, id, 'copy', channel, 'student', `Here is everything ${o.settings.college} keeps about you.`, {
    copy: 1,
  })
}

/**
 * Section 12 gives the right to be deleted, and rule 8(3) wants the data kept for a year after the last use, "even if X deletes her account".
 * So a deleted student is gone from every screen at once, and everything lies in one locked parcel until the year is over. No page of EduCRM opens it.
 */
export function putAway(o: Office, id: number, why: string) {
  const s = o.db.get('SELECT * FROM students WHERE id = ?', id)!,
    now = o.now(),
    all = (table: string) => o.db.all(`SELECT * FROM ${table} WHERE student_id = ?`, id)
  const eraseAt = Math.max(s.last_at, s.created_at) + year
  if (eraseAt > now) {
    const open = (locked: string, place: string) => {
      try {
        return locked ? o.keys.unlock(locked, place) : ''
      } catch {
        return null
      }
    }
    const parcel = {
      ref: s.ref,
      name: o.name(s),
      course: s.course,
      city: s.city,
      contacts: all('contacts').map((c) => ({ ...c, value_enc: open(c.value_enc, `contact:${id}`), print: undefined })),
      consents: all('consents'),
      events: all('events').map((e) => ({ ...e, body_enc: open(e.body_enc, `event:${id}`) })),
      files: all('files').map((f) => ({ ...f, data_enc: toB64(o.keys.unlockBytes(f.data_enc, `file:${id}`)) })),
      papers: all('papers'),
      applications: all('applications').map((a) => ({ ...a, next_enc: open(a.next_enc, `application:${a.id}`) })),
      disclosures: all('disclosures'),
    }
    o.db.run(
      'INSERT INTO put_away (student_id, data_enc, at, erase_at) VALUES (?,?,?,?)',
      id,
      o.keys.lock(JSON.stringify(parcel), `away:${id}`),
      now,
      eraseAt,
    )
  }
  forgetApplications(o, id)
  for (const table of [
    'contacts',
    'found_contacts',
    'consents',
    'files',
    'papers',
    'questions',
    'proposals',
    'paper_state',
  ])
    o.db.run(`DELETE FROM ${table} WHERE student_id = ?`, id)
  o.db.run("UPDATE events SET body_enc = '' WHERE student_id = ?", id)
  o.db.run(
    "UPDATE students SET name_enc = ?, city = '', stage = 'Closed', closed_reason = ?, waiting_since = NULL, next_step_enc = '', next_at = NULL, erased_at = ? WHERE id = ?",
    o.keys.lock('Deleted', `name:${id}`),
    why,
    now,
    id,
  )
}
/** Every day: parcels whose year is over are erased for good. */
export function clearOut(o: Office) {
  const n = o.db.get('SELECT count(*) AS n FROM put_away WHERE erase_at < ?', o.now())!.n as number
  if (!n) return 0
  o.db.run('DELETE FROM put_away WHERE erase_at < ?', o.now())
  o.log.write(o.now(), { address: 'office' }, 'erased for good', `${n} put away for a year`)
  return n
}
/** Only on the server's own keyboard, for the Board or a court. It is written down like everything else. */
export function openParcel(o: Office, ref: string): string | null {
  const p = o.db.get(
    'SELECT p.* FROM put_away p JOIN students s ON s.id = p.student_id WHERE s.ref = ? ORDER BY p.id DESC LIMIT 1',
    ref.toUpperCase(),
  )
  if (!p) return null
  o.log.write(o.now(), { address: 'server keyboard' }, 'opened put-away file', ref.toUpperCase(), p.student_id)
  return o.keys.unlock(p.data_enc, `away:${p.student_id}`)
}
const isOld = "stage <> 'Enrolled' AND erased_at IS NULL AND max(coalesce(closed_at, last_at), last_at) < ?"
export const oldFiles = (o: Office) =>
  o.db.get(`SELECT count(*) AS n FROM students WHERE ${isOld}`, o.now() - year)!.n as number
/**
 * Section 8(7), and what the notice promises: no contact for a year, and the data goes. A person presses the button,
 * because a computer with a wrong date must not empty the office by itself.
 */
export function eraseOld(o: Office, v: Visitor) {
  const list = o.db.all(`SELECT id FROM students WHERE ${isOld}`, o.now() - year)
  together(o.db, () => {
    for (const s of list) putAway(o, s.id, 'Kept long enough')
    o.log.write(o.now(), who(v), 'erased old files', `${list.length} without contact for a year`)
  })
  return { erased: list.length }
}

type Span = { person?: number; device?: number; from: number; to: number }
function touched(o: Office, q: Span) {
  if (!(q.from > 0 && q.to >= q.from)) throw new Refused(400, 'time', 'Choose from when to when.')
  const wheres = ['at BETWEEN ? AND ?'],
    values: unknown[] = [q.from, q.to]
  if (q.person) {
    wheres.push('person_id = ?')
    values.push(q.person)
  }
  if (q.device) {
    wheres.push('device_id = ?')
    values.push(q.device)
  }
  const where = wheres.join(' AND ')
  // Whose file was open, and who only stood in a list with name, course and city. Both are affected, and they are told apart.
  const opened = new Set(
      o.db
        .all(
          `SELECT DISTINCT student_id AS id FROM log WHERE ${where} AND student_id IS NOT NULL AND action IN ('opened student','opened photo','played voice message','saw name','compared files','read earlier')`,
          ...values,
        )
        .map((s) => s.id as number),
    ),
    listed = new Set<number>()
  // An entry whose list is missing, was changed or can't be read says that somebody saw a list, and not whom. The report has to admit that.
  let damaged = 0
  for (const x of o.db.all(
    `SELECT l.id, x.ids, x.mac FROM log l LEFT JOIN listed x ON x.log_id = l.id WHERE l.action = 'saw list' AND l.id IN (SELECT id FROM log WHERE ${where})`,
    ...values,
  )) {
    let ids: unknown = null
    try {
      ids = x.ids === null ? null : JSON.parse(x.ids)
    } catch {
      /* counted below */
    }
    if (!Array.isArray(ids) || o.keys.fingerprint('listed', `${x.id}:${x.ids}`) !== x.mac) damaged++
    if (Array.isArray(ids)) for (const id of ids) if (Number.isInteger(id) && !opened.has(id)) listed.add(id)
  }
  return { where, values, opened: [...opened], listed: [...listed], students: [...opened, ...listed], damaged }
}
/** Rule 7(2): everything the Board's 72-hour report needs that the log can answer. The office writes the rest. */
export function breach(o: Office, v: Visitor, q: Span & { known?: number; other?: boolean }) {
  const { where, values, students, opened, listed, damaged } = touched(o, q)
  const stopped = o.db.get(`SELECT count(*) AS n FROM log WHERE ${where} AND action IN ('refused','alarm')`, ...values)!
    .n as number
  const under18 = students.filter((id) => o.db.get('SELECT under18 FROM students WHERE id = ?', id)?.under18).length
  // The 72 hours begin when the office learned of it, once. Looking at the report again, also with a later window, moves nothing,
  // unless the manager says that this is another incident.
  const known = Math.min(q.known && q.known > q.from ? q.known : o.now(), o.now()),
    same = q.other
      ? undefined
      : o.db.get(
          'SELECT id FROM incidents WHERE person_id = ? AND device_id = ? AND from_at <= ? AND known_at >= ? ORDER BY known_at LIMIT 1',
          q.person ?? 0,
          q.device ?? 0,
          q.to,
          q.from - 72 * hour,
        )
  if (same) o.db.run('UPDATE incidents SET known_at = min(known_at, ?) WHERE id = ?', known, same.id)
  else
    o.db.run(
      'INSERT INTO incidents (from_at, person_id, device_id, known_at, first_by) VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET known_at = excluded.known_at',
      q.from,
      q.person ?? 0,
      q.device ?? 0,
      known,
      v.person.id,
    )
  const incident = same
    ? o.db.get('SELECT * FROM incidents WHERE id = ?', same.id)!
    : o.db.get(
        'SELECT * FROM incidents WHERE from_at = ? AND person_id = ? AND device_id = ?',
        q.from,
        q.person ?? 0,
        q.device ?? 0,
      )!
  o.log.write(o.now(), who(v), 'prepared breach report', `${students.length} students`)
  return {
    students: students.length,
    opened: opened.length,
    listed: listed.length,
    damaged,
    stopped,
    under18,
    incident: incident.id as number,
    again: Boolean(same),
    knownAt: incident.known_at as number,
    toldAt: incident.told_at as number | null,
    reportBy: (incident.known_at as number) + 72 * hour,
    log: o.log.quickCheck(o.now()),
    person: q.person ? o.person(q.person)?.name : null,
    device: q.device ? o.db.get('SELECT name FROM devices WHERE id = ?', q.device)?.name : null,
    from: q.from,
    to: q.to,
  }
}
/** Rule 7(1): everybody affected hears of it without delay, by a way they gave us. This is a duty and no advertising, so STOP doesn't hold it back. */
export function tellAffected(
  o: Office,
  v: Visitor,
  q: Span & { what: string; means: string; done: string; incident?: number },
  trial: boolean,
) {
  const say = { what: q.what.trim(), means: q.means.trim(), done: q.done.trim() },
    about = { college: o.settings.college, contact: o.settings.privacy },
    span =
      startOfToday(q.from) === startOfToday(q.to)
        ? new Date(q.to).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' })
        : `${new Date(q.from).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' })} to ${new Date(q.to).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' })}`,
    letter = (hindi: boolean) => breachLetter(hindi, about, { when: span, ...say })
  const go: { id: number; channel: Channel; whose: 'student' | 'parent'; hindi: boolean }[] = []
  let nobody = 0
  for (const id of touched(o, q).students) {
    const s = o.db.get('SELECT * FROM students WHERE id = ? AND erased_at IS NULL', id)
    if (!s) continue
    // For a child, the parent is the one to be told.
    const parent = Boolean(s.under18) && o.canReach(id, 'whatsapp', 'parent'),
      channel = parent
        ? 'whatsapp'
        : (['email', 'whatsapp', 'webchat'] as Channel[]).find((c) => writable.includes(c) && o.canReach(id, c))
    if (channel) go.push({ id, channel, whose: parent ? 'parent' : 'student', hindi: s.language === 'Hindi' })
    else nobody++
  }
  const answer = { to: go.length, nobody, letter: letter(false) }
  if (trial) return answer
  if (!about.contact)
    throw new Refused(400, 'contact', 'Write in Settings first whom students can ask about their data.')
  if (!say.what || !say.means || !say.done) throw new Refused(400, 'text', 'Fill in all three parts.')
  if (letter(false).length > 900 || letter(true).length > 900)
    throw new Refused(400, 'text', 'This is too long for WhatsApp. Please say it in fewer words.')
  if (o.straysIn(Object.values(say).join('\n')).length)
    throw new Refused(400, 'private', 'There is a number or address in it that is not the office’s own.')
  together(o.db, () => {
    go.forEach((g, i) => o.tell(v, g.id, 'notice', g.channel, g.whose, letter(g.hindi), {}, i * 200))
    if (q.incident) o.db.run('UPDATE incidents SET told_at = coalesce(told_at, ?) WHERE id = ?', o.now(), q.incident)
    o.log.write(o.now(), who(v), 'told those affected', `${go.length} told, ${nobody} can’t be reached`)
  })
  return answer
}
