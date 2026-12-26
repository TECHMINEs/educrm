import { prepare, together, type Db } from './db.ts'
import { Keys, hash, hidePassword, passwordFits, random, signatureFits, toB64, toSign } from './crypto.ts'
import { Log, type Who } from './log.ts'
import { cleanEmail, cleanPhone, findContacts, hideContacts, joinsIntoNumber, mask, shown } from './hide.ts'
import { choose, loads, toPerson } from './allocate.ts'
import { Reader } from './reader.ts'
import { topics } from './words.ts'
import { channelNames, channels, papers, stages, type Channel, type Envelope, type Outgoing, type Person, type Role, type Status } from './types.ts'

export const minute = 60_000, hour = 60 * minute, day = 24 * hour

/** India is five and a half hours ahead of UTC all year. */
export const startOfToday = (at: number) => Math.floor((at + 5.5 * hour) / day) * day - 5.5 * hour

/** An answer the person can act on, with the reason that goes into the log. */
export class Refused extends Error {
  status: 400 | 401 | 403 | 404 | 409 | 429
  code: string
  constructor(status: Refused['status'], code: string, message: string) { super(message); this.status = status; this.code = code }
}
export type Settings = {
  college: string; network: string[]; practice: boolean; outside: boolean; ownNumbers: string[]; opensPerHour: Record<Role, number>
  sessionIdle: number; courses: { name: string; fee: string }[]; lastDate: string; prices: Record<Channel, number>
}
export const defaults: Settings = {
  college: 'Aravalli Institute, Gurgaon', network: ['127.0.0.1/32', '::1/128'], practice: false, outside: false, ownNumbers: ['+918047100100', 'admissions@aravalli.example'],
  opensPerHour: { counsellor: 60, lead: 120, manager: 120 }, sessionIdle: 10 * minute,
  courses: [{ name: 'BBA', fee: '₹1,85,000' }, { name: 'BCA', fee: '₹1,60,000' }, { name: 'B.Com', fee: '₹1,10,000' }, { name: 'B.Tech CSE', fee: '₹2,40,000' }, { name: 'MBA', fee: '₹3,90,000' }, { name: 'BA Design', fee: '₹2,10,000' }],
  lastDate: '31 January', prices: { whatsapp: 0.115, call: 1, sms: 0.2, email: 0, webchat: 0, video: 0, walkin: 0 },
}
/** Channels that a counsellor can write on. */
export const writable: Channel[] = ['whatsapp', 'sms', 'email', 'webchat']
const contactFor: Record<Channel, 'phone' | 'email' | 'chat'> = { whatsapp: 'phone', call: 'phone', sms: 'phone', email: 'email', webchat: 'chat', video: 'phone', walkin: 'phone' }
const stopWords = /^\s*(stop|unsubscribe|band karo|बंद करो|बंद करें|रोकें)\s*[.!]*\s*$/i
const yesWords = /^\s*(?:(?:ok|okay|yes|y|haan?|han|ji|theek hai|agreed?|i agree|हाँ|हां|जी|ठीक है)[\s,.!]*)+$/i

export type Deliver = (out: Outgoing, eventId: number) => void
export type Options = { db: Db; key: Uint8Array; settings?: Partial<Settings>; now?: () => number }
export type Visitor = { person: Person; deviceId: number; address: string; sessionPrint: string }
/** Someone waits for us only if we may answer. Under 18, a parent has to agree first. */
export const canAnswer = '(s.under18 = 0 OR s.parent_ok_at IS NOT NULL)'
export const who = (v: Visitor): Who => ({ personId: v.person.id, deviceId: v.deviceId, address: v.address })

export class Office {
  readonly db: Db
  readonly keys: Keys
  readonly log: Log
  readonly settings: Settings
  readonly reader = new Reader()
  readonly now: () => number
  /** What the outside world gets to see of a message that was sent. The server and the demo each plug in their own. */
  deliver: Deliver = () => {}
  /** Greetings for a video call pass through here. Picture and sound never do. */
  readonly rooms = new Map<string, { at: number; notes: unknown[]; say?: (note: unknown) => void }>()
  private once = new Map<string, number>()
  private startedAt: number

  constructor(options: Options) {
    this.db = options.db
    this.keys = new Keys(options.key)
    this.log = new Log(this.db, this.keys)
    this.now = options.now ?? Date.now
    this.settings = { ...defaults, ...options.settings }
    prepare(this.db)
    this.startedAt = this.now()
  }

  // ─── The gates ────────────────────────────────────────────────────────────────────────────────

  onOfficeNetwork(address: string) { return this.settings.network.some((range) => inRange(address, range)) }

  /** Gates 1 to 3: the network, the computer, the person. Gates 4 and 5 are `needs` and `student`. */
  enter(request: { address: string; method: string; path: string; body: string; device?: string; time?: string; once?: string; signature?: string; session?: string }, needPerson = true): Visitor {
    const now = this.now()
    if (!this.onOfficeNetwork(request.address)) throw this.refuse(request.address, 'network', 'EduCRM opens only on the office network.', 'Not on the office network')
    const device = request.device ? this.db.get('SELECT * FROM devices WHERE id = ?', Number(request.device)) : undefined
    if (!device) throw this.refuse(request.address, 'device', 'This computer is not registered.', 'Computer not registered')
    if (device.blocked_at) throw this.refuse(request.address, 'device', 'This computer has been blocked.', `Blocked computer: ${device.name}`, device.id)
    const time = Number(request.time)
    // Used numbers are remembered in memory, so nothing signed before a restart is accepted after it.
    if (!time || Math.abs(now - time) > minute || time < this.startedAt - 1000) throw this.refuse(request.address, 'late', 'This request is too old. Check the clock of this computer.', 'Request too old', device.id)
    const signed = toSign({ method: request.method, path: request.path, time: request.time!, once: request.once ?? '', body: request.body })
    if (!request.once || !request.signature || !signatureFits(signed, request.signature, device.public_key))
      throw this.refuse(request.address, 'signature', 'This request was not signed by a registered computer.', `Signature does not fit ${device.name}`, device.id)
    const used = `${device.id}:${request.once}`
    if (this.once.has(used)) throw this.refuse(request.address, 'repeat', 'This request was already used once.', 'A copied request was sent again', device.id)
    if (this.once.size > 20_000) for (const [k, until] of this.once) if (until < now) this.once.delete(k)
    this.once.set(used, now + 2 * minute)
    if (now - (device.seen_at ?? 0) > minute) this.db.run('UPDATE devices SET seen_at = ? WHERE id = ?', now, device.id)
    const nobody = { person: null as unknown as Person, deviceId: device.id as number, address: request.address, sessionPrint: '' }
    if (!needPerson) return nobody
    const print = request.session ? hash(request.session) : ''
    const session = this.db.get('SELECT * FROM sessions WHERE print = ? AND ended_at IS NULL', print)
    if (!session) throw new Refused(401, 'person', 'Please sign in.')
    if (session.device_id !== device.id) throw this.refuse(request.address, 'session', 'This sign-in belongs to another computer.', 'A sign-in was used on another computer', device.id)
    if (now - session.seen_at > this.settings.sessionIdle || now - session.started_at > 12 * hour) {
      this.db.run('UPDATE sessions SET ended_at = ? WHERE print = ?', now, print)
      throw new Refused(401, 'idle', 'Locked after a pause. Please sign in again.')
    }
    // The page asks for news by itself. That is not a person at work, so it doesn't keep the sign-in alive.
    if (now - session.seen_at > 20_000 && request.path !== '/api/pulse') this.db.run('UPDATE sessions SET seen_at = ? WHERE print = ?', now, print)
    return { ...nobody, person: this.person(session.person_id)!, sessionPrint: print }
  }
  private refuse(address: string, code: string, message: string, detail: string, deviceId: number | null = null) {
    // Thirty entries a minute from one address say enough. More would only fill the disk.
    const lately = this.db.get("SELECT count(*) AS n FROM log WHERE address = ? AND at > ? AND action = 'refused'", address, this.now() - minute)!.n
    if (lately < 30) this.log.write(this.now(), { address, deviceId }, 'refused', detail)
    return new Refused(403, code, message)
  }
  person(id: number): Person | undefined { const row = this.db.get('SELECT * FROM people WHERE id = ?', id); return row && toPerson(row) }
  needs(v: Visitor, ...roles: Role[]) {
    if (roles.includes(v.person.role)) return
    this.log.write(this.now(), who(v), 'refused', `Not allowed for a ${v.person.role}`)
    throw new Refused(403, 'role', 'Your role does not allow this.')
  }
  /** Gate 5: is this student theirs? */
  student(v: Visitor, id: number) {
    const s = this.db.get('SELECT * FROM students WHERE id = ?', id)
    const p = v.person
    const theirs = s && (p.role === 'manager' || (p.role === 'counsellor' ? s.owner_id === p.id : s.team_id === p.team_id || s.team_id === null))
    if (theirs) return s
    this.log.write(this.now(), who(v), 'refused', s ? 'Not their student' : 'No such student', s ? id : null)
    const tries = this.db.get('SELECT count(*) AS n FROM log WHERE person_id = ? AND action = ? AND at > ?', p.id, 'refused', this.now() - 10 * minute)!.n
    if (tries >= 10) {
      this.db.run('UPDATE sessions SET ended_at = ? WHERE person_id = ? AND ended_at IS NULL', this.now(), p.id)
      this.log.write(this.now(), who(v), 'alarm', 'Signed out after 10 refusals in 10 minutes')
      throw new Refused(401, 'guessing', 'Signed out: too many refused requests. The manager has been told.')
    }
    // The same answer either way, so that nobody learns which students exist.
    throw new Refused(404, 'notyours', 'This student is not on your list.')
  }
  scope(p: Person): { where: string; values: unknown[] } {
    if (p.role === 'manager') return { where: '1=1', values: [] }
    if (p.role === 'lead') return { where: '(s.team_id = ? OR s.team_id IS NULL)', values: [p.team_id] }
    return { where: 's.owner_id = ?', values: [p.id] }
  }

  // ─── Computers and people ─────────────────────────────────────────────────────────────────────

  makeDeviceCode(name: string, by: Who | null) {
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
    const code = [...random(8)].map((b) => alphabet[b % alphabet.length]).join('')
    this.db.run('INSERT INTO device_codes (print, name, made_by, expires_at) VALUES (?,?,?,?)', this.keys.fingerprint('device', code), name, by?.personId ?? null, this.now() + 10 * minute)
    this.log.write(this.now(), by ?? {}, 'computer code made', name)
    return `${code.slice(0, 4)}-${code.slice(4)}`
  }
  register(address: string, code: string, publicKey: string, proof: string) {
    const now = this.now()
    if (!this.onOfficeNetwork(address)) { this.log.write(now, { address }, 'refused', 'Not on the office network'); throw new Refused(403, 'network', 'EduCRM opens only on the office network.') }
    const wrong = this.db.get("SELECT count(*) AS n FROM log WHERE action = 'refused' AND detail = 'Wrong computer code' AND address = ? AND at > ?", address, now - 10 * minute)!.n
    if (wrong >= 5) throw new Refused(429, 'wait', 'Too many wrong codes. Wait ten minutes.')
    const print = this.keys.fingerprint('device', code.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    const row = this.db.get('SELECT * FROM device_codes WHERE print = ? AND used_at IS NULL AND expires_at > ?', print, now)
    if (!row || !signatureFits(`register\n${code}`, proof, publicKey)) { this.log.write(now, { address }, 'refused', 'Wrong computer code'); throw new Refused(403, 'code', 'This code is wrong or too old. Ask the manager for a new one.') }
    return together(this.db, () => {
      this.db.run('UPDATE device_codes SET used_at = ? WHERE print = ?', now, print)
      this.db.run('INSERT INTO devices (name, public_key, added_by, added_at, seen_at) VALUES (?,?,?,?,?)', row.name, publicKey, row.made_by, now, now)
      const id = this.db.get('SELECT max(id) AS id FROM devices')!.id as number
      this.log.write(now, { deviceId: id, address }, 'computer registered', row.name)
      return { id, name: row.name as string }
    })
  }
  signIn(v: Visitor, personId: number, password: string) {
    const now = this.now(), row = this.db.get('SELECT * FROM people WHERE id = ? AND hidden = 0', personId)
    if (row && row.locked_until > now) throw new Refused(429, 'wait', 'Too many wrong passwords. Wait 15 minutes, or ask the manager.')
    if (!row || !passwordFits(password, row.pass)) {
      if (row) { const fails = row.fails + 1; this.db.run('UPDATE people SET fails = ?, locked_until = ? WHERE id = ?', fails >= 5 ? 0 : fails, fails >= 5 ? now + 15 * minute : 0, row.id) }
      this.log.write(now, { personId: row?.id, deviceId: v.deviceId, address: v.address }, 'refused', 'Wrong password')
      throw new Refused(401, 'password', 'The password is not right.')
    }
    this.db.run('UPDATE people SET fails = 0, locked_until = 0 WHERE id = ?', row.id)
    return this.startSession(row.id, v.deviceId, v.address)
  }
  startSession(personId: number, deviceId: number, address: string) {
    const token = toB64(random(32)), now = this.now()
    this.db.run('INSERT INTO sessions (print, person_id, device_id, started_at, seen_at) VALUES (?,?,?,?,?)', hash(token), personId, deviceId, now, now)
    this.log.write(now, { personId, deviceId, address }, 'signed in')
    return token
  }
  signOut(v: Visitor) { this.db.run('UPDATE sessions SET ended_at = ? WHERE print = ?', this.now(), v.sessionPrint); this.log.write(this.now(), who(v), 'signed out') }
  addPerson(p: { name: string; role: Role; team_id?: number | null; languages?: string[]; courses?: string[]; capacity?: number; password: string; hashed?: string; hidden?: boolean }) {
    this.db.run('INSERT INTO people (name, role, team_id, languages, courses, capacity, pass, hidden) VALUES (?,?,?,?,?,?,?,?)', p.name, p.role, p.team_id ?? null, JSON.stringify(p.languages ?? ['English', 'Hindi']), JSON.stringify(p.courses ?? []), p.capacity ?? 40, p.hashed ?? hidePassword(p.password), p.hidden ? 1 : 0)
    return this.db.get('SELECT max(id) AS id FROM people')!.id as number
  }
  /** The faint code on the screen. It changes every five minutes and leads back to one person at one computer. */
  screenCode(v: Visitor) {
    const from = Math.floor(this.now() / (5 * minute)) * 5 * minute
    const row = this.db.get('SELECT code FROM screen_codes WHERE person_id = ? AND device_id = ? AND from_at = ?', v.person.id, v.deviceId, from)
    if (row) return row.code as string
    const alphabet = 'ACDEFHJKMNPRTUVWXY3479'
    const code = [...random(6)].map((b) => alphabet[b % alphabet.length]).join('')
    this.db.run('INSERT INTO screen_codes (code, person_id, device_id, from_at) VALUES (?,?,?,?)', code, v.person.id, v.deviceId, from)
    return code
  }

  // ─── The gateway: every channel comes in here ─────────────────────────────────────────────────

  receive(e: Envelope): { studentId: number; eventId: number; created: boolean; repeated: boolean } {
    return together(this.db, () => {
      const at = e.at ?? this.now()
      if (e.providerId) {
        const seen = this.db.get('SELECT id, student_id FROM events WHERE channel = ? AND provider_id = ?', e.channel, e.providerId)
        if (seen) return { studentId: seen.student_id, eventId: seen.id, created: false, repeated: true }
      }
      const known = this.contactsOf(e.from)
      let match = known.map((c) => this.db.get('SELECT * FROM contacts WHERE print = ?', c.print)).find(Boolean)
      let created = false
      let studentId: number
      if (match) studentId = match.student_id
      else { studentId = this.addStudent(e, at); created = true }
      const fromParent = match?.whose === 'parent'
      // Anybody can type a phone number into a form. If it belongs to a student we know, the message joins their timeline,
      // but this chat gets no answer until a counsellor has checked that it is really them.
      const claims = !created && e.channel === 'webchat' && known.some((c) => c.kind !== 'chat') && !known.some((c) => c.kind === 'chat' && c.print === match!.print) && !this.db.get("SELECT 1 FROM contacts WHERE print = ?", known.find((c) => c.kind === 'chat')?.print ?? '')
      for (const c of known) this.addContact(studentId, c.kind, c.value, 'student', at, !claims)
      if (e.about?.parentPhone && !claims) { const p = cleanPhone(e.about.parentPhone); if (p) this.addContact(studentId, 'phone', p, 'parent', at) }
      if (!claims) this.learn(studentId, e)

      const raw = (e.text ?? '').slice(0, 4000)
      const { text, found } = hideContacts(raw)
      let body = text
      const before = this.db.get("SELECT * FROM events WHERE student_id = ? AND direction = 'in' AND at > ? ORDER BY id DESC LIMIT 1", studentId, at - 10 * minute)
      if (!found.length && before && raw) {
        const earlier = this.keys.unlock(before.body_enc, `event:${studentId}`)
        if (joinsIntoNumber(earlier, raw)) { body = shown.phone; this.db.run('UPDATE events SET body_enc = ? WHERE id = ?', this.keys.lock(earlier.replace(/[\d\s+().-]+$/, ` ${shown.phone}`).trim(), `event:${studentId}`), before.id) }
      }
      const extra: Record<string, unknown> = {}
      if (e.about?.seconds !== undefined) extra.seconds = e.about.seconds
      if (e.about?.missed) extra.missed = true
      if (fromParent) extra.parent = true
      if (found.length) extra.hidden = found.length
      const eventId = this.addEvent({ studentId, at, channel: e.channel, direction: 'in', kind: e.kind, body, extra, providerId: e.providerId })
      for (const f of found) if (f.kind === 'phone' || f.kind === 'email') this.db.run('INSERT INTO found_contacts (event_id, student_id, kind, value_enc) VALUES (?,?,?,?)', eventId, studentId, f.kind, this.keys.lock(f.value, `found:${studentId}`))

      for (const photo of (e.photos ?? []).slice(0, 5)) this.addPhoto(studentId, eventId, photo.data, at)

      const topic = raw && (e.kind === 'message' || e.kind === 'form') ? this.reader.read(text)[0]?.topic : undefined
      const finished = e.channel === 'walkin' || (e.kind === 'call' && !e.about?.missed) || e.kind === 'video'
      this.db.run(`UPDATE students SET last_at = max(last_at, ?), last_channel = ?, topic = coalesce(?, topic), waiting_since = ${finished ? 'waiting_since' : 'coalesce(waiting_since, ?)'} WHERE id = ?`,
        ...[at, e.channel, topic ?? null, ...(finished ? [] : [at]), studentId])
      this.consentFrom(studentId, claims ? { ...e, about: undefined } : e, at, raw, fromParent)
      if (created) this.give(studentId, at)
      this.log.write(at, { address: 'gateway' }, created ? 'student arrived' : 'message arrived', channelNames[e.channel], studentId)
      return { studentId, eventId, created, repeated: false }
    })
  }
  status(s: Status) {
    this.db.run('UPDATE events SET status = ? WHERE channel = ? AND provider_id = ?', s.status, s.channel, s.providerId)
    if (s.seconds !== undefined) this.db.run("UPDATE events SET extra = json_set(extra, '$.seconds', ?) WHERE channel = ? AND provider_id = ?", s.seconds, s.channel, s.providerId)
  }
  /** Keeps a picture, encrypted. What it is gets read from the first bytes, not from what the sender says. */
  addPhoto(studentId: number, eventId: number, data: Uint8Array, at = this.now()) {
    const starts = (...b: number[]) => b.every((x, i) => data[i] === x)
    const type = starts(0xff, 0xd8, 0xff) ? 'image/jpeg' : starts(0x89, 0x50, 0x4e, 0x47) ? 'image/png' : starts(0x52, 0x49, 0x46, 0x46) && data[8] === 0x57 ? 'image/webp' : null
    if (!type || data.length > 6_000_000) { this.log.write(at, { address: 'gateway' }, 'refused', type ? 'Photo larger than 6 MB' : 'A file that is not a photo', studentId); return null }
    this.db.run('INSERT INTO files (student_id, event_id, type, size, data_enc, at) VALUES (?,?,?,?,?,?)', studentId, eventId, type, data.length, this.keys.lockBytes(data, `file:${studentId}`), at)
    return this.db.get('SELECT max(id) AS id FROM files')!.id as number
  }
  private contactsOf(from: Envelope['from']) {
    const out: { kind: string; value: string; print: string }[] = []
    const add = (kind: string, value: string | null) => { if (value) out.push({ kind, value, print: this.keys.fingerprint(kind, value) }) }
    if (from.phone) add('phone', cleanPhone(from.phone))
    if (from.email) add('email', cleanEmail(from.email))
    if (from.chat) add('chat', from.chat)
    if (!out.length) throw new Refused(400, 'contact', 'This message has no usable phone number, email or chat.')
    return out
  }
  addContact(studentId: number, kind: string, value: string, whose: string, at: number, checked = true) {
    const print = this.keys.fingerprint(kind, value)
    if (this.db.get('SELECT 1 FROM contacts WHERE print = ?', print)) return false
    this.db.run('INSERT INTO contacts (student_id, kind, whose, value_enc, print, added_at, checked) VALUES (?,?,?,?,?,?,?)', studentId, kind, whose, this.keys.lock(value, `contact:${studentId}`), print, at, checked ? 1 : 0)
    return true
  }
  private addStudent(e: Envelope, at: number) {
    // The log keeps numbers of files that are gone, so those are never given out again.
    const id = (this.db.get('SELECT max(coalesce((SELECT max(id) FROM students), 1000), coalesce((SELECT max(student_id) FROM log), 1000)) AS id')!.id as number) + 1
    this.db.run('INSERT INTO students (id, ref, name_enc, source, created_at, last_at) VALUES (?,?,?,?,?,?)', id, `S-${id}`, this.keys.lock(hideContacts((e.about?.name ?? '').slice(0, 80)).text || `New student ${id}`, `name:${id}`), e.about?.source ?? channelNames[e.channel], at, at)
    return id
  }
  private learn(id: number, e: Envelope) {
    const a = e.about ?? {}, s = this.db.get('SELECT * FROM students WHERE id = ?', id)!
    if (a.name && this.keys.unlock(s.name_enc, `name:${id}`).startsWith('New student ')) this.db.run('UPDATE students SET name_enc = ? WHERE id = ?', this.keys.lock(hideContacts(a.name.slice(0, 80)).text, `name:${id}`), id)
    if (a.course && !s.course) this.db.run('UPDATE students SET course = ? WHERE id = ?', hideContacts(a.course.slice(0, 60)).text, id)
    if (a.city && !s.city) this.db.run('UPDATE students SET city = ? WHERE id = ?', hideContacts(a.city.slice(0, 60)).text, id)
    if (a.language) this.db.run('UPDATE students SET language = ? WHERE id = ?', hideContacts(a.language.slice(0, 30)).text, id)
    if (a.under18) this.db.run('UPDATE students SET under18 = 1 WHERE id = ?', id)
  }
  addEvent(e: { studentId: number; at: number; channel: string; direction: 'in' | 'out' | 'office'; kind: string; personId?: number | null; body?: string; extra?: object; status?: string; providerId?: string | null }) {
    this.db.run('INSERT INTO events (student_id, at, channel, direction, kind, person_id, body_enc, extra, status, provider_id) VALUES (?,?,?,?,?,?,?,?,?,?)', e.studentId, e.at, e.channel, e.direction, e.kind, e.personId ?? null,
      e.body ? this.keys.lock(e.body, `event:${e.studentId}`) : '', JSON.stringify(e.extra ?? {}), e.status ?? '', e.providerId ?? null)
    return this.db.get('SELECT max(id) AS id FROM events')!.id as number
  }
  private consentFrom(id: number, e: Envelope, at: number, text: string, fromParent: boolean) {
    const set = (channel: string, allowed: number, how: string, force = false) => this.db.run(`INSERT INTO consents (student_id, channel, allowed, at, how) VALUES (?,?,?,?,?) ON CONFLICT DO ${force ? 'UPDATE SET allowed = excluded.allowed, at = excluded.at, how = excluded.how' : 'NOTHING'}`, id, channel, allowed, at, how)
    if (stopWords.test(text)) { set(e.channel, 0, 'Wrote STOP', true); this.db.run('UPDATE students SET waiting_since = NULL WHERE id = ?', id); this.log.write(at, { address: 'gateway' }, 'consent withdrawn', channelNames[e.channel], id); return }
    if (e.about?.allowed) for (const c of channels) set(c, e.about.allowed.includes(c) ? 1 : 0, 'Ticked on the form', true)
    set(e.channel, 1, 'Wrote to us first')
    const s = this.db.get('SELECT under18, parent_ok_at FROM students WHERE id = ?', id)!
    if (s.under18 && !s.parent_ok_at && fromParent && yesWords.test(text)) {
      this.db.run('UPDATE students SET parent_ok_at = ? WHERE id = ?', at, id)
      this.addEvent({ studentId: id, at: at + 1, channel: 'office', direction: 'office', kind: 'consent', body: 'A parent agreed. You can write to the student now.' })
      this.log.write(at, { address: 'gateway' }, 'parent agreed', channelNames[e.channel], id)
    }
  }
  /** Finds a counsellor for a new student and writes down why. */
  give(id: number, at = this.now()) {
    const s = this.db.get('SELECT language, course FROM students WHERE id = ?', id)!
    const pick = choose(loads(this.db), { language: s.language, course: s.course })
    if (!pick) { this.db.run("UPDATE students SET owner_id = NULL, team_id = NULL, given_why = 'Nobody has room' WHERE id = ?", id); return null }
    this.assign(id, pick.person.id, pick.why, at, null)
    return pick
  }
  assign(id: number, personId: number, why: string, at: number, by: Visitor | null) {
    const p = this.person(personId)!
    this.db.run('UPDATE students SET owner_id = ?, team_id = ?, given_why = ? WHERE id = ?', p.id, p.team_id, why, id)
    this.addEvent({ studentId: id, at, channel: 'office', direction: 'office', kind: 'given', personId: by?.person.id ?? null, body: `Given to ${p.name}: ${why}` })
    this.log.write(at, by ? who(by) : { address: 'gateway' }, 'student given', `${p.name}: ${why}`, id)
  }

  // ─── What a person does with a student ────────────────────────────────────────────────────────

  name(row: any): string { return this.keys.unlock(row.name_enc, `name:${row.id}`) }
  brief(row: any) {
    return { id: row.id, ref: row.ref, name: this.name(row), course: row.course, city: row.city, language: row.language, source: row.source, stage: row.stage, ownerId: row.owner_id, teamId: row.team_id, waitingSince: row.waiting_since, lastAt: row.last_at, lastChannel: row.last_channel,
      createdAt: row.created_at, nextStep: row.next_step, nextAt: row.next_at, topic: row.topic, needsParent: Boolean(row.under18 && !row.parent_ok_at) }
  }
  open(v: Visitor, id: number) {
    const s = this.student(v, id), now = this.now()
    const since = now - hour
    const opened = this.db.all('SELECT DISTINCT student_id AS id FROM log WHERE person_id = ? AND action = ? AND at > ?', v.person.id, 'opened student', since)
    const limit = this.settings.opensPerHour[v.person.role]
    if (opened.length >= limit && !opened.some((o) => o.id === id)) {
      this.log.write(now, who(v), 'alarm', `Tried to open more than ${limit} students in an hour`, id)
      throw new Refused(429, 'limit', `You have opened ${limit} students in the last hour. Ask your team lead if you need more.`)
    }
    const last = this.db.get('SELECT at FROM log WHERE person_id = ? AND action = ? AND student_id = ? ORDER BY id DESC LIMIT 1', v.person.id, 'opened student', id)
    if (!last || now - last.at > minute) this.log.write(now, who(v), 'opened student', `Screen ${this.screenCode(v)}`, id)
    const contacts = this.db.all('SELECT * FROM contacts WHERE student_id = ? ORDER BY whose DESC, id', id).map((c) => ({ id: c.id, kind: c.kind, whose: c.whose, checked: Boolean(c.checked), shown: mask(c.kind, this.keys.unlock(c.value_enc, `contact:${id}`)) }))
    const consents = Object.fromEntries(this.db.all('SELECT * FROM consents WHERE student_id = ?', id).map((c) => [c.channel, { allowed: Boolean(c.allowed), at: c.at, how: c.how }]))
    const names = new Map(this.db.all('SELECT id, name FROM people').map((p) => [p.id, p.name]))
    const events = this.db.all('SELECT * FROM events WHERE student_id = ? ORDER BY at DESC, id DESC LIMIT 200', id).reverse().map((e) => ({ id: e.id, at: e.at, channel: e.channel, direction: e.direction, kind: e.kind, person: e.person_id ? names.get(e.person_id) : null, text: this.keys.unlock(e.body_enc, `event:${id}`), extra: JSON.parse(e.extra), status: e.status }))
    const found = this.db.all('SELECT id, event_id, kind FROM found_contacts WHERE student_id = ? AND saved_at IS NULL', id)
    const request = this.db.get('SELECT * FROM number_requests WHERE student_id = ? AND asked_by = ? ORDER BY id DESC LIMIT 1', id, v.person.id)
    return { ...this.brief(s), owner: s.owner_id ? names.get(s.owner_id) : null, givenWhy: s.given_why, closedReason: s.closed_reason, under18: Boolean(s.under18), parentOkAt: s.parent_ok_at, contacts, consents, events, found, ways: this.ways(s, contacts, consents), suggestions: this.suggest(s, events),
      photos: this.db.all('SELECT id, event_id, at FROM files WHERE student_id = ? ORDER BY id', id).map((f) => ({ id: f.id, eventId: f.event_id, at: f.at })),
      papers: papers.map((kind) => { const p = this.db.get('SELECT * FROM papers WHERE student_id = ? AND kind = ?', id, kind); return { kind, done: Boolean(p), photo: p?.file_id ?? null, by: p ? names.get(p.checked_by) : null } }),
      request: request ? { id: request.id, contactId: request.contact_id, allowed: request.allowed === null ? null : Boolean(request.allowed), decidedAt: request.decided_at, openedAt: request.opened_at } : null, twins: this.twins(s, v) }
  }
  /** Which channels can be used now, and if not, why. */
  private ways(s: any, contacts: { kind: string; whose: string; checked: boolean | number }[], consents: Record<string, { allowed: boolean }>) {
    return channels.filter((c) => c !== 'walkin').map((channel) => {
      const own = contacts.filter((c) => c.kind === contactFor[channel] && c.whose === 'student'), reach = own.length > 0, checked = own.some((c) => c.checked)
      const why = s.erased_at ? 'The student asked to be deleted' : s.under18 && !s.parent_ok_at ? 'A parent has to agree first' : !reach && channel !== 'video' ? `No ${contactFor[channel] === 'phone' ? 'phone number' : contactFor[channel] === 'email' ? 'email address' : 'open web chat'}` : reach && !checked ? 'Check first that it is them' : consents[channel]?.allowed === false ? `Said no to ${channelNames[channel]}` : !consents[channel] && !['call', 'video'].includes(channel) ? `Hasn't agreed to ${channelNames[channel]}` : ''
      return { channel, name: channelNames[channel], ok: !why, why, price: this.settings.prices[channel] }
    })
  }
  private twins(s: any, v: Visitor) {
    const scope = this.scope(v.person)
    const name = this.name(s).toLowerCase()
    if (name.startsWith('new student')) return []
    return this.db.all(`SELECT * FROM students s WHERE ${scope.where} AND s.id <> ? AND s.erased_at IS NULL AND s.course = ? AND s.city = ? LIMIT 50`, ...scope.values, s.id, s.course, s.city)
      .filter((o) => this.name(o).toLowerCase() === name).map((o) => this.brief(o))
  }
  private suggest(s: any, events: { direction: string; text: string; kind: string }[]) {
    const last = events.filter((e) => e.direction !== 'office').at(-1)
    if (!last || last.direction !== 'in' || !last.text || !['message', 'form'].includes(last.kind) || s.stage === 'Closed') return []
    const course = this.settings.courses.find((c) => c.name === s.course)
    const hindi = s.language === 'Hindi' || /\p{Script=Devanagari}/u.test(last.text)
    const first = this.name(s).split(' ')[0]!
    return this.reader.read(last.text).map(({ topic, sure }) => {
      const t = topics.find((x) => x.key === topic)!
      if ((topic === 'fees' || topic === 'eligibility' || topic === 'deadline') && !course) return null
      const fill = (x: string) => x.replaceAll('{name}', first.startsWith('New') ? '' : first).replaceAll('{course}', s.course || (hindi ? 'कोर्स' : 'the course')).replaceAll('{fee}', course?.fee ?? '').replaceAll('{date}', this.settings.lastDate).replace('Hi ,', 'Hi,').replace('नमस्ते ,', 'नमस्ते,')
      return { topic, name: t.name, sure: Math.round(sure * 100), text: fill(hindi ? t.hindi : t.answer) }
    }).filter((x) => x !== null)
  }
  private contactValue(studentId: number, kind: string, whose = 'student') {
    const c = this.db.get('SELECT * FROM contacts WHERE student_id = ? AND kind = ? AND whose = ? AND checked = 1 ORDER BY id DESC LIMIT 1', studentId, kind, whose)
    return c ? this.keys.unlock(c.value_enc, `contact:${studentId}`) : null
  }
  practiceContact(studentId: number, kind: string, whose: string) { return this.settings.practice ? this.contactValue(studentId, kind, whose) : null }
  /** Gives a message to the outside world, and to nobody in the office. */
  private queue(eventId: number, channel: Channel, studentId: number, text: string, more: Partial<Outgoing> = {}, whose = 'student') {
    const to = this.contactValue(studentId, contactFor[channel], whose) ?? this.contactValue(studentId, 'chat') ?? ''
    this.db.run('INSERT INTO outbox (event_id, channel, next_try) VALUES (?,?,?)', eventId, channel, this.now())
    // WhatsApp lets an office write freely only for a day after the student's last message. Later it has to be an approved template.
    const late = channel === 'whatsapp' && !this.db.get("SELECT 1 FROM events WHERE student_id = ? AND channel = 'whatsapp' AND direction = 'in' AND at > ?", studentId, this.now() - day)
    this.deliver({ channel, to, text, late, ref: this.db.get('SELECT ref FROM students WHERE id = ?', studentId)!.ref, ...more }, eventId)
  }
  sent(eventId: number, providerId?: string) { this.db.run('UPDATE outbox SET sent_at = ?, problem = NULL WHERE event_id = ?', this.now(), eventId); this.db.run("UPDATE events SET status = CASE WHEN status = '' THEN 'sent' ELSE status END, provider_id = coalesce(?, provider_id) WHERE id = ?", providerId ?? null, eventId) }
  notSent(eventId: number, problem: string) { this.db.run('UPDATE outbox SET tries = tries + 1, problem = ?, next_try = ? WHERE event_id = ?', problem.slice(0, 200), this.now() + minute, eventId); this.db.run("UPDATE events SET status = 'failed' WHERE id = ?", eventId) }

  private answered(id: number, at: number) {
    this.db.run("UPDATE students SET waiting_since = NULL, first_reply_at = coalesce(first_reply_at, ?), last_at = ?, stage = CASE WHEN stage = 'New' THEN 'Contacted' ELSE stage END WHERE id = ?", at, at, id)
  }
  private way(v: Visitor, id: number, channel: Channel) {
    const s = this.student(v, id)
    const contacts = this.db.all('SELECT kind, whose, checked FROM contacts WHERE student_id = ?', id) as { kind: string; whose: string; checked: number }[]
    const consents = Object.fromEntries(this.db.all('SELECT * FROM consents WHERE student_id = ?', id).map((c) => [c.channel, { allowed: Boolean(c.allowed) }]))
    const way = this.ways(s, contacts, consents).find((w) => w.channel === channel)
    if (!way?.ok) { this.log.write(this.now(), who(v), 'refused', `${channelNames[channel]}: ${way?.why ?? 'not possible'}`, id); throw new Refused(403, 'consent', `${way?.why ?? 'This channel is not possible'}.`) }
    return s
  }
  send(v: Visitor, id: number, channel: Channel, text: string) {
    text = text.trim()
    if (!writable.includes(channel)) throw new Refused(400, 'channel', 'Choose WhatsApp, SMS, email or web chat.')
    if (!text || text.length > 4000) throw new Refused(400, 'text', 'Write a message first.')
    this.way(v, id, channel)
    const mine = findContacts(text).filter((f) => !this.settings.ownNumbers.includes(f.value))
    const before = this.db.get("SELECT body_enc FROM events WHERE student_id = ? AND direction = 'out' AND at > ? ORDER BY id DESC LIMIT 1", id, this.now() - 10 * minute)
    const split = before && joinsIntoNumber(this.keys.unlock(before.body_enc, `event:${id}`), text)
    if (mine.length || split) {
      this.log.write(this.now(), who(v), 'alarm', 'Tried to send a private number or address to a student', id)
      throw new Refused(403, 'private', 'This message has a private number, email or account in it. Students reach you here, so it was not sent.')
    }
    return together(this.db, () => {
      const at = this.now()
      const eventId = this.addEvent({ studentId: id, at, channel, direction: 'out', kind: 'message', personId: v.person.id, body: text })
      this.answered(id, at)
      this.log.write(at, who(v), 'sent message', channelNames[channel], id)
      this.queue(eventId, channel, id, text)
      return { eventId }
    })
  }
  call(v: Visitor, id: number, video = false) {
    const channel: Channel = video ? 'video' : 'call'
    this.way(v, id, channel)
    return together(this.db, () => {
      const at = this.now(), room = video ? toB64(random(16)) : undefined
      const eventId = this.addEvent({ studentId: id, at, channel, direction: 'out', kind: channel, personId: v.person.id, extra: { open: true, ...(room ? { room } : {}) } })
      this.log.write(at, who(v), video ? 'started video' : 'started call', '', id)
      this.queue(eventId, video ? 'video' : 'call', id, video ? 'Your counsellor is waiting for you in a video call.' : '', { desk: `desk-${v.deviceId}`, link: room })
      return { eventId, room }
    })
  }
  room(v: Visitor, id: number, eventId: number) {
    this.student(v, id)
    const e = this.db.get("SELECT extra FROM events WHERE id = ? AND student_id = ? AND kind = 'video'", eventId, id)
    const name = e && JSON.parse(e.extra).room
    if (!name || !JSON.parse(e.extra).open) throw new Refused(404, 'room', 'This video call is over.')
    for (const [k, r] of this.rooms) if (this.now() - r.at > 3 * hour) this.rooms.delete(k)
    let r = this.rooms.get(name)
    if (!r) { r = { at: this.now(), notes: [] }; this.rooms.set(name, r) }
    return r
  }
  endCall(v: Visitor, id: number, eventId: number, outcome: string, note: string, seconds: number) {
    this.student(v, id)
    const e = this.db.get("SELECT * FROM events WHERE id = ? AND student_id = ? AND kind IN ('call','video')", eventId, id)
    if (!e) throw new Refused(404, 'call', 'This call was not found.')
    const outcomes = ['Talked', 'No answer', 'Call back later', 'Wrong number']
    if (!outcomes.includes(outcome)) throw new Refused(400, 'outcome', 'Choose how the call went.')
    this.db.run('UPDATE events SET extra = ?, body_enc = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(e.extra), open: false, outcome, seconds: Math.max(0, Math.min(14400, Math.round(seconds))) }), note ? this.keys.lock(hideContacts(note).text, `event:${id}`) : '', eventId)
    if (outcome === 'Talked') this.answered(id, this.now())
    this.log.write(this.now(), who(v), 'ended call', outcome, id)
  }
  note(v: Visitor, id: number, text: string) {
    this.student(v, id)
    if (!text.trim()) throw new Refused(400, 'text', 'Write a note first.')
    // Notes are read by others in the office, so numbers are hidden there too.
    this.addEvent({ studentId: id, at: this.now(), channel: 'office', direction: 'office', kind: 'note', personId: v.person.id, body: hideContacts(text.slice(0, 4000)).text })
    this.log.write(this.now(), who(v), 'wrote note', '', id)
  }
  move(v: Visitor, id: number, stage: string, reason?: string) {
    const s = this.student(v, id)
    if (!(stages as readonly string[]).includes(stage)) throw new Refused(400, 'stage', 'This stage does not exist.')
    if (stage === 'Closed' && !reason) throw new Refused(400, 'reason', 'Choose why this file is closed.')
    if (s.stage === stage) return
    this.db.run('UPDATE students SET stage = ?, closed_reason = ?, waiting_since = CASE WHEN ? = \'Closed\' THEN NULL ELSE waiting_since END WHERE id = ?', stage, stage === 'Closed' ? reason : null, stage, id)
    this.addEvent({ studentId: id, at: this.now(), channel: 'office', direction: 'office', kind: 'stage', personId: v.person.id, body: stage === 'Closed' ? `Closed: ${reason}` : `${s.stage} → ${stage}` })
    this.log.write(this.now(), who(v), 'moved stage', `${s.stage} → ${stage}`, id)
  }
  next(v: Visitor, id: number, step: string, at: number | null) {
    this.student(v, id)
    this.db.run('UPDATE students SET next_step = ?, next_at = ? WHERE id = ?', hideContacts(step.slice(0, 200)).text, at, id)
    this.log.write(this.now(), who(v), 'set next step', '', id)
  }
  saveFound(v: Visitor, id: number, foundId: number, whose: 'student' | 'parent') {
    this.student(v, id)
    const f = this.db.get('SELECT * FROM found_contacts WHERE id = ? AND student_id = ? AND saved_at IS NULL', foundId, id)
    if (!f) throw new Refused(404, 'found', 'This contact was already saved.')
    const added = this.addContact(id, f.kind, this.keys.unlock(f.value_enc, `found:${id}`), whose, this.now())
    this.db.run('UPDATE found_contacts SET saved_at = ? WHERE id = ?', this.now(), foundId)
    this.log.write(this.now(), who(v), 'saved contact', `${f.kind}, unseen`, id)
    return { added }
  }
  /** The counsellor called the known number and the student confirmed that the new chat or address is theirs. Or not. */
  checkContact(v: Visitor, id: number, contactId: number, theirs: boolean) {
    this.student(v, id)
    if (!this.db.get('SELECT 1 FROM contacts WHERE id = ? AND student_id = ? AND checked = 0', contactId, id)) throw new Refused(404, 'contact', 'This was already checked.')
    if (theirs) this.db.run('UPDATE contacts SET checked = 1 WHERE id = ?', contactId)
    else this.db.run('DELETE FROM contacts WHERE id = ?', contactId)
    this.log.write(this.now(), who(v), theirs ? 'checked contact' : 'removed contact', theirs ? 'It is them' : 'It is not them', id)
  }
  /** One picture for the screen. Every look is in the log. */
  photo(v: Visitor, id: number, fileId: number) {
    this.student(v, id)
    const f = this.db.get('SELECT * FROM files WHERE id = ? AND student_id = ?', fileId, id)
    if (!f) throw new Refused(404, 'photo', 'This photo was not found.')
    const code = this.screenCode(v)
    this.log.write(this.now(), who(v), 'opened photo', `Screen ${code}`, id)
    return { type: f.type as string, data: toB64(this.keys.unlockBytes(f.data_enc, `file:${id}`)), code }
  }
  paper(v: Visitor, id: number, kind: string, fileId: number | null, done: boolean) {
    this.student(v, id)
    if (!(papers as readonly string[]).includes(kind)) throw new Refused(400, 'paper', 'This document is not on the list.')
    if (fileId && !this.db.get('SELECT 1 FROM files WHERE id = ? AND student_id = ?', fileId, id)) throw new Refused(404, 'photo', 'This photo was not found.')
    if (done) this.db.run('INSERT INTO papers (student_id, kind, file_id, checked_by, at) VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET file_id = coalesce(excluded.file_id, file_id), checked_by = excluded.checked_by, at = excluded.at', id, kind, fileId, v.person.id, this.now())
    else this.db.run('DELETE FROM papers WHERE student_id = ? AND kind = ?', id, kind)
    this.addEvent({ studentId: id, at: this.now(), channel: 'office', direction: 'office', kind: 'paper', personId: v.person.id, body: done ? `${kind} is in order` : `${kind} is missing again` })
    this.log.write(this.now(), who(v), done ? 'accepted document' : 'took back document', kind, id)
  }
  askParent(v: Visitor, id: number) {
    const s = this.student(v, id)
    if (!s.under18 || s.parent_ok_at) throw new Refused(400, 'parent', 'No parent has to agree here.')
    if (!this.contactValue(id, 'phone', 'parent')) throw new Refused(400, 'parent', "Add a parent's number first.")
    const text = `Hello, this is ${this.settings.college}. ${this.name(s).split(' ')[0]} asked us about ${s.course || 'a course'} and is under 18. May we guide them about admission? Reply YES to agree. Reply STOP and we will not write again.`
    const eventId = this.addEvent({ studentId: id, at: this.now(), channel: 'whatsapp', direction: 'out', kind: 'message', personId: v.person.id, body: text, extra: { parent: true } })
    this.log.write(this.now(), who(v), 'asked parent', '', id)
    this.queue(eventId, 'whatsapp', id, text, {}, 'parent')
  }
  merge(v: Visitor, keep: number, drop: number) {
    if (keep === drop) throw new Refused(400, 'same', 'These are the same file.')
    const a = this.student(v, keep), b = this.student(v, drop)
    together(this.db, () => {
      // Text is locked to its own student, so it has to be unlocked and locked again for the other file.
      for (const e of this.db.all('SELECT id, body_enc FROM events WHERE student_id = ?', drop)) this.db.run('UPDATE events SET student_id = ?, body_enc = ? WHERE id = ?', keep, e.body_enc ? this.keys.lock(this.keys.unlock(e.body_enc, `event:${drop}`), `event:${keep}`) : '', e.id)
      for (const c of this.db.all('SELECT id, value_enc FROM contacts WHERE student_id = ?', drop)) this.db.run('UPDATE contacts SET student_id = ?, value_enc = ? WHERE id = ?', keep, this.keys.lock(this.keys.unlock(c.value_enc, `contact:${drop}`), `contact:${keep}`), c.id)
      for (const f of this.db.all('SELECT id, value_enc FROM found_contacts WHERE student_id = ?', drop)) this.db.run('UPDATE found_contacts SET student_id = ?, value_enc = ? WHERE id = ?', keep, this.keys.lock(this.keys.unlock(f.value_enc, `found:${drop}`), `found:${keep}`), f.id)
      for (const f of this.db.all('SELECT id, data_enc FROM files WHERE student_id = ?', drop)) this.db.run('UPDATE files SET student_id = ?, data_enc = ? WHERE id = ?', keep, this.keys.lockBytes(this.keys.unlockBytes(f.data_enc, `file:${drop}`), `file:${keep}`), f.id)
      this.db.run('UPDATE OR IGNORE papers SET student_id = ? WHERE student_id = ?', keep, drop)
      // A "no" on either file stays a "no".
      for (const c of this.db.all('SELECT * FROM consents WHERE student_id = ?', drop)) this.db.run('INSERT INTO consents (student_id, channel, allowed, at, how) VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET allowed = min(allowed, excluded.allowed)', keep, c.channel, c.allowed, c.at, c.how)
      this.db.run('DELETE FROM consents WHERE student_id = ?', drop)
      this.db.run('UPDATE students SET waiting_since = coalesce(min(waiting_since, ?), waiting_since, ?), created_at = min(created_at, ?), last_at = max(last_at, ?), under18 = max(under18, ?) WHERE id = ?', b.waiting_since, b.waiting_since, b.created_at, b.last_at, b.under18, keep)
      this.db.run("UPDATE students SET stage = 'Closed', closed_reason = ?, waiting_since = NULL, name_enc = ?, erased_at = ? WHERE id = ?", `Joined with ${a.ref}`, this.keys.lock('Joined file', `name:${drop}`), this.now(), drop)
      this.addEvent({ studentId: keep, at: this.now(), channel: 'office', direction: 'office', kind: 'joined', personId: v.person.id, body: `Joined with ${b.ref}` })
      this.log.write(this.now(), who(v), 'joined files', `${b.ref} into ${a.ref}`, keep)
    })
  }

  // ─── Seeing a full number: a reason, a second person, one minute ──────────────────────────────

  askNumber(v: Visitor, id: number, contactId: number, reason: string) {
    this.student(v, id)
    if (reason.trim().length < 5) throw new Refused(400, 'reason', 'Say why you need the number.')
    if (!this.db.get("SELECT 1 FROM contacts WHERE id = ? AND student_id = ? AND kind <> 'chat'", contactId, id)) throw new Refused(404, 'contact', 'This contact was not found.')
    this.db.run('INSERT INTO number_requests (student_id, contact_id, asked_by, reason, asked_at) VALUES (?,?,?,?,?)', id, contactId, v.person.id, hideContacts(reason.slice(0, 200)).text, this.now())
    this.log.write(this.now(), who(v), 'asked for number', hideContacts(reason.slice(0, 80)).text, id)
    return { id: this.db.get('SELECT max(id) AS id FROM number_requests')!.id }
  }
  decideNumber(v: Visitor, requestId: number, allowed: boolean) {
    const r = this.db.get('SELECT r.*, s.team_id FROM number_requests r JOIN students s ON s.id = r.student_id WHERE r.id = ?', requestId)
    if (!r || r.decided_at) throw new Refused(404, 'request', 'This request was already answered.')
    if (r.asked_by === v.person.id) { this.log.write(this.now(), who(v), 'refused', 'Tried to approve their own request', r.student_id); throw new Refused(403, 'own', 'Someone else has to approve your request.') }
    this.needs(v, 'lead', 'manager')
    this.student(v, r.student_id)
    this.db.run('UPDATE number_requests SET decided_by = ?, decided_at = ?, allowed = ? WHERE id = ?', v.person.id, this.now(), allowed ? 1 : 0, requestId)
    this.log.write(this.now(), who(v), allowed ? 'allowed number' : 'declined number', '', r.student_id)
  }
  showNumber(v: Visitor, requestId: number) {
    const now = this.now(), r = this.db.get('SELECT * FROM number_requests WHERE id = ? AND asked_by = ?', requestId, v.person.id)
    if (!r || !r.allowed) { this.log.write(now, who(v), 'refused', 'Number not allowed'); throw new Refused(403, 'request', 'This has not been allowed.') }
    this.student(v, r.student_id)
    if (now - r.decided_at > 15 * minute || (r.opened_at && now - r.opened_at > minute)) throw new Refused(403, 'over', 'The minute is over. Ask again if you still need it.')
    if (!r.opened_at) { this.db.run('UPDATE number_requests SET opened_at = ? WHERE id = ?', now, requestId); this.log.write(now, who(v), 'saw full number', `Screen ${this.screenCode(v)}`, r.student_id) }
    const c = this.db.get('SELECT * FROM contacts WHERE id = ?', r.contact_id)!
    return { value: this.keys.unlock(c.value_enc, `contact:${r.student_id}`), until: (r.opened_at ?? now) + minute }
  }
}

// ─── Addresses ──────────────────────────────────────────────────────────────────────────────────

function toBits(address: string): string | null {
  const plain = address.replace(/^::ffff:(?=\d+\.)/i, '').replace(/%.*$/, '')
  if (/^\d+\.\d+\.\d+\.\d+$/.test(plain)) {
    const parts = plain.split('.').map(Number)
    return parts.every((n) => n < 256) ? '4' + parts.map((n) => n.toString(2).padStart(8, '0')).join('') : null
  }
  if (!plain.includes(':')) return null
  const [head = '', tail] = plain.split('::') as [string, string | undefined]
  const a = head ? head.split(':') : [], b = tail ? tail.split(':') : []
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b]
  return full.length === 8 && full.every((x) => /^[0-9a-f]{1,4}$/i.test(x)) ? '6' + full.map((x) => parseInt(x, 16).toString(2).padStart(16, '0')).join('') : null
}
export function inRange(address: string, range: string): boolean {
  const [base, size] = range.split('/') as [string, string | undefined]
  const a = toBits(address), b = toBits(base)
  if (!a || !b || a[0] !== b[0]) return false
  const length = 1 + (size === undefined ? a.length - 1 : Number(size))
  return a.slice(0, length) === b.slice(0, length)
}
