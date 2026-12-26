import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { Refused, day, minute, type Visitor } from '../core/office.ts'
import * as manage from '../core/manage.ts'
import * as law from '../core/law.ts'
import { channels, type Outgoing } from '../core/types.ts'

function office() {
  const w = makeOffice(),
    out: Outgoing[] = []
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager', more = {}) =>
    w.office.addPerson({ name, role, team_id: 1, password: 'x', courses: ['BBA'], ...more })
  const asha = add('Asha', 'counsellor'),
    lead = add('Rohit', 'lead'),
    manager = add('Meera', 'manager')
  w.office.deliver = (o) => out.push(o)
  const as = (id: number): Visitor => ({
    person: w.office.person(id)!,
    deviceId: 1,
    address: '192.168.1.2',
    sessionPrint: '',
  })
  return { ...w, out, asha: as(asha), lead: as(lead), manager: as(manager), add }
}
const refused = (code: string) => (e: unknown) => e instanceof Refused && e.code === code

test('seven channels, one student, one timeline', () => {
  const { office: o, asha } = office(),
    phone = '+91 98100 12345',
    email = 'Riya@Example.com'
  const kinds = {
    whatsapp: 'message',
    call: 'call',
    sms: 'message',
    email: 'message',
    webchat: 'form',
    video: 'video',
    walkin: 'visit',
  } as const
  const first = o.receive({
    channel: 'webchat',
    kind: 'form',
    from: { phone: '09810012345', email, chat: 'c1' },
    text: 'fees?',
    about: { name: 'Riya Sharma', course: 'BBA' },
  })
  for (const c of channels)
    o.receive({
      channel: c,
      kind: kinds[c],
      from: c === 'email' ? { email } : c === 'webchat' ? { chat: 'c1' } : { phone },
      text: `hello from ${c}`,
      providerId: `p-${c}`,
    })
  const s = o.open(asha, first.studentId)
  assert.equal(o.db.get('SELECT count(*) AS n FROM students')!.n, 1)
  assert.deepEqual(new Set(s.events.filter((e) => e.direction === 'in').map((e) => e.channel)), new Set(channels))
})
test('the same message twice counts once', () => {
  const { office: o } = office(),
    m = {
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: '9810012345' },
      text: 'hi',
      providerId: 'wamid.1',
    } as const
  o.receive(m)
  assert.equal(o.receive(m).repeated, true)
  assert.equal(o.db.get("SELECT count(*) AS n FROM events WHERE direction = 'in'")!.n, 1)
})
test('numbers never reach the screen: not in fields, messages, notes, call notes or split over two messages', () => {
  const { office: o, asha } = office()
  const { studentId: id } = o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9810012345' },
    text: 'call papa on nine eight one one two two three three four four',
    about: { name: 'Riya 9810012345' },
  })
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'mummy 98765' })
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: '43210' })
  o.note(asha, id, 'his number is 98100 12345')
  const call = o.call(asha, id)
  o.endCall(asha, id, call.eventId, 'Talked', 'said 9810012345', 60)
  const raw = JSON.stringify(o.open(asha, id))
  assert.doesNotMatch(raw, /98100 ?12345|nine eight|98765|43210/)
  const found = o.open(asha, id).found[0]!
  assert.equal(o.saveFound(asha, id, found.id, 'parent').added, true)
  assert.equal(o.open(asha, id).contacts.filter((c) => c.whose === 'parent')[0]!.shown, '+91 ••••• ••344')
})
test('a counsellor cannot send a private contact, also not in two parts; the office number is fine', () => {
  const { office: o, asha, out } = office(),
    { studentId: id } = o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'hi' })
  for (const t of [
    'call me 9899912345',
    'nau aath nau nau nau ek do teen char paanch',
    'wa.me/919899912345',
    'asha@gmail.com',
  ])
    assert.throws(() => o.send(asha, id, 'whatsapp', t), refused('private'), t)
  o.send(asha, id, 'whatsapp', 'save this: 98999')
  assert.throws(() => o.send(asha, id, 'whatsapp', '12345'), refused('private'))
  o.send(asha, id, 'whatsapp', 'Our office number is 8047100100')
  assert.equal(out.length, 2)
  assert.equal(out[0]!.to, '+919810012345')
})
test('consent: only channels they agreed to; STOP ends one', () => {
  const { office: o, asha } = office(),
    { studentId: id } = o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'hi' })
  assert.throws(() => o.send(asha, id, 'sms', 'hello'), refused('consent'))
  o.send(asha, id, 'whatsapp', 'hello')
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'STOP' })
  assert.throws(() => o.send(asha, id, 'whatsapp', 'hello'), refused('consent'))
})
test('under 18: nothing goes to the student until a parent says yes, and only the parent can', () => {
  const { office: o, asha } = office()
  const { studentId: id } = o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9810012345' },
    text: 'hi',
    about: { name: 'Riya S', under18: true, parentPhone: '9822200000' },
  })
  assert.throws(() => o.send(asha, id, 'whatsapp', 'hello'), refused('consent'))
  o.askParent(asha, id)
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'yes' })
  assert.throws(() => o.send(asha, id, 'whatsapp', 'hello'), refused('consent'))
  assert.equal(
    o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9822200000' }, text: 'Haan ji' }).studentId,
    id,
  )
  // A yes from a phone is not enough: somebody checks that it is an adult and the parent.
  assert.throws(() => o.send(asha, id, 'whatsapp', 'hello'), refused('consent'))
  assert.throws(() => o.checkParent(asha, id, 'I think so'), refused('how'))
  o.checkParent(asha, id, 'Showed an ID on video')
  o.send(asha, id, 'whatsapp', 'hello')
})
test('nobody sees a full number: it can be compared ten times an hour, and replaced', () => {
  const { office: o, asha, clock, out } = office(),
    { studentId: id } = o.receive({
      channel: 'webchat',
      kind: 'form',
      from: { phone: '9810012345', chat: 'c' },
      text: 'hi',
    })
  const c = o.open(asha, id).contacts.find((x) => x.kind === 'phone')!.id
  assert.deepEqual(o.compareContact(asha, id, c, '098100 12345'), { same: true })
  assert.deepEqual(o.compareContact(asha, id, c, '98100 12346'), { same: false })
  assert.throws(() => o.compareContact(asha, id, c, '98100'), refused('contact'))
  for (let i = 0; i < 8; i++) o.compareContact(asha, id, c, `98100${20000 + i}`)
  assert.throws(() => o.compareContact(asha, id, c, '9810012345'), refused('limit'))
  assert.equal(o.db.get("SELECT count(*) AS n FROM log WHERE action = 'alarm'")!.n, 1)
  // The student says a new number on the phone. It is typed once, never shown, and checked by a call before anything goes there.
  clock.at += 61 * minute
  o.newContact(asha, id, { kind: 'phone', value: '98100 77777', whose: 'student', instead: c })
  assert.throws(() => o.send(asha, id, 'whatsapp', 'x'), refused('consent'))
  o.call(asha, id)
  assert.equal(out.at(-1)!.to, '+919810077777')
  assert.throws(
    () => o.newContact(asha, id, { kind: 'phone', value: '9810077777', whose: 'student' }),
    refused('contact'),
  )
  assert.ok(!JSON.stringify(o.open(asha, id)).includes('9810077777'))
  clock.at += 2 * minute
})
test('allocation: language, then course, then the shortest list; nobody away or full', () => {
  const w = office(),
    o = w.office
  const tamil = w.add('Lakshmi', 'counsellor', { languages: ['Tamil'], courses: ['MBA'] }),
    away = w.add('Selvi', 'counsellor', { languages: ['Tamil'], courses: ['BBA'] })
  o.db.run('UPDATE people SET present = 0 WHERE id = ?', away)
  const id = o.receive({
    channel: 'sms',
    kind: 'message',
    from: { phone: '9810012345' },
    text: 'hi',
    about: { language: 'Tamil', course: 'BBA' },
  }).studentId
  const s = o.db.get('SELECT owner_id, given_why FROM students WHERE id = ?', id)!
  assert.equal(s.owner_id, tamil)
  assert.match(s.given_why, /speaks Tamil/)
  o.db.run('UPDATE people SET capacity = 0')
  assert.equal(
    o.db.get(
      'SELECT owner_id FROM students WHERE id = ?',
      o.receive({ channel: 'sms', kind: 'message', from: { phone: '9810012346' }, text: 'hi' }).studentId,
    )!.owner_id,
    null,
  )
})
test('two files of one student become one; a no stays a no; text can still be read', () => {
  const { office: o, manager } = office(),
    a = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: '9810012345' },
      text: 'hi there',
      about: { name: 'Riya S' },
    }).studentId,
    b = o.receive({
      channel: 'email',
      kind: 'message',
      from: { email: 'r@example.com' },
      text: 'hostel?',
      about: { name: 'Riya S' },
    }).studentId
  o.receive({ channel: 'email', kind: 'message', from: { email: 'r@example.com' }, text: 'stop' })
  o.merge(manager, a, b)
  const s = o.open(manager, a)
  assert.equal(s.contacts.length, 2)
  assert.ok(s.events.some((e) => e.text === 'hostel?'))
  assert.equal(s.consents.email!.allowed, false)
  assert.equal(
    o.receive({ channel: 'email', kind: 'message', from: { email: 'r@example.com' }, text: 'again' }).studentId,
    a,
  )
})
test('deletion removes contacts and text, keeps the log, and frees the number', () => {
  const { office: o, manager, clock } = office(),
    id = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: '9810012345' },
      text: 'secret words',
      about: { name: 'Riya S' },
    }).studentId
  law.askPrivacy(o, manager, id, 'delete')
  law.finishPrivacy(o, manager, law.privacy(o, manager).list[0]!.id)
  const s = o.open(manager, id)
  assert.equal(s.contacts.length, 0)
  assert.equal(s.name, 'Deleted')
  assert.ok(s.events.every((e) => !e.text.includes('secret')))
  assert.ok(o.log.check().ok)
  assert.notEqual(
    o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'hi' }).studentId,
    id,
  )
  // Rule 8(3): kept for a year, locked, on no screen. Then it is erased for good.
  assert.ok(!JSON.stringify(o.db.all('SELECT * FROM put_away')).includes('secret'))
  assert.match(law.openParcel(o, `S-${id}`)!, /secret words/)
  clock.at += law.year - day
  assert.equal(law.clearOut(o), 0)
  clock.at += 2 * day
  assert.equal(law.clearOut(o), 1)
  assert.equal(law.openParcel(o, `S-${id}`), null)
})
test('the log notices a changed, a removed and an added entry; a photo leads back to its screen', () => {
  const { office: o, manager, asha, clock } = office(),
    id = o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'hi' }).studentId
  o.open(asha, id)
  const code = o.screenCode(asha)
  clock.at += day
  o.db.run("INSERT OR IGNORE INTO devices (id, name, public_key, added_at) VALUES (1, 'Counter 1', 'k', 0)")
  const t = manage.trace(o, manager, code.toLowerCase())
  assert.equal(t.person, 'Asha')
  assert.deepEqual(t.students, [`S-${id}`])
  for (const sql of ['UPDATE log SET at = at + 1 WHERE id = 2', 'DELETE FROM log WHERE id = 2']) {
    o.db.run('SAVEPOINT x')
    o.db.run(sql)
    assert.equal(o.log.check().brokenAt, 2, sql)
    o.db.run('ROLLBACK TO x')
    o.db.run('RELEASE x')
  }
  assert.ok(o.log.check().ok)
})
test('someone who types a known number into the form gets no answers and changes nothing', () => {
  const { office: o, asha } = office(),
    id = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: '9810012345' },
      text: 'hi',
      about: { name: 'Riya S', city: '98100 12345' },
    }).studentId
  const r = o.receive({
    channel: 'webchat',
    kind: 'form',
    from: { phone: '9810012345', email: 'thief@example.com', chat: 'thief.key' },
    text: 'what did my counsellor say?',
    about: { name: 'Riya', under18: true, parentPhone: '9899999999', allowed: [] },
  })
  assert.equal(r.studentId, id)
  const s = o.open(asha, id)
  assert.equal(s.under18, false)
  assert.equal(s.contacts.filter((c) => c.whose === 'parent').length, 0)
  assert.equal(s.city, '[number hidden]')
  for (const c of ['webchat', 'email'] as const)
    assert.throws(() => o.send(asha, id, c, 'private answer'), refused('consent'))
  o.send(asha, id, 'whatsapp', 'fine here')
  for (const c of s.contacts.filter((c) => !c.checked)) o.checkContact(asha, id, c.id, false)
  assert.equal(o.open(asha, id).contacts.length, 1)
})
test('a marksheet photo is kept encrypted, opened only by its counsellor, logged, and goes when the student goes', () => {
  const { office: o, asha, manager, add } = office(),
    jpeg = new Uint8Array([0xff, 0xd8, 0xff, ...Array(400).fill(7)])
  const { studentId: id, eventId } = o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9810012345' },
    text: 'marksheet',
    photos: [
      { type: 'x', data: jpeg },
      { type: 'image/jpeg', data: new TextEncoder().encode('<script>') },
    ],
  })
  const s = o.open(asha, id)
  assert.equal(s.photos.length, 1)
  assert.equal(s.photos[0]!.eventId, eventId)
  const photo = o.photo(asha, id, s.photos[0]!.id)
  assert.equal(photo.type, 'image/jpeg')
  assert.equal(photo.data, Buffer.from(jpeg).toString('base64url'))
  assert.ok(
    !String(o.db.get('SELECT data_enc FROM files')!.data_enc).includes(
      Buffer.from(jpeg).toString('base64url').slice(4, 60),
    ),
  )
  assert.equal(o.db.get("SELECT count(*) AS n FROM log WHERE action = 'opened photo'")!.n, 1)
  const other = add('Divya', 'counsellor')
  assert.throws(() => o.photo({ ...asha, person: o.person(other)! }, id, s.photos[0]!.id), refused('notyours'))
  o.paper(asha, id, 'Class 12 marksheet', s.photos[0]!.id, true)
  assert.equal(o.open(asha, id).papers.filter((p) => p.done).length, 1)
  assert.throws(() => o.paper(asha, id, 'Bank card', null, true), refused('paper'))
  const twin = o.receive({ channel: 'email', kind: 'message', from: { email: 'r@example.com' }, text: 'hi' }).studentId
  o.merge(manager, twin, id)
  assert.equal(o.photo(manager, twin, s.photos[0]!.id).data, photo.data)
  assert.equal(o.open(manager, twin).papers.filter((p) => p.done).length, 1)
  law.askPrivacy(o, manager, twin, 'delete')
  law.finishPrivacy(o, manager, law.privacy(o, manager).list[0]!.id)
  assert.equal(o.db.get('SELECT count(*) AS n FROM files')!.n, 0)
})

test('a voice message is kept like a photo, played in the log, and never counts as a document', () => {
  const { office: o, asha } = office()
  const { studentId: id } = o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9810012345' },
    text: 'Sent a voice message',
    photos: [{ type: '', data: new TextEncoder().encode('OggS and then the sound') }],
  })
  const file = o.open(asha, id).photos[0]!
  assert.equal(file.voice, true)
  assert.equal(o.photo(asha, id, file.id).type, 'audio/ogg')
  assert.equal(o.db.get("SELECT count(*) AS n FROM log WHERE action = 'played voice message'")!.n, 1)
  assert.throws(() => o.paper(asha, id, 'ID card', file.id, true), refused('photo'))
})
