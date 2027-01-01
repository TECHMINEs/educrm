import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice, Computer } from './helpers.ts'
import { Refused, day, hour, minute, type Visitor } from '../core/office.ts'
import * as manage from '../core/manage.ts'
import * as law from '../core/law.ts'
import type { Envelope, Outgoing } from '../core/types.ts'

/** Each of these was a hole that an outside reviewer found and proved. */
function office() {
  const w = makeOffice(),
    out: (Outgoing & { event: number })[] = [],
    o = w.office
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One'), (2, 'Two')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager', team = 1) =>
    o.addPerson({ name, role, team_id: role === 'manager' ? null : team, password: 'correct horse', courses: ['BBA'] })
  const as = (id: number): Visitor => ({ person: o.person(id)!, deviceId: 1, address: '192.168.1.2', sessionPrint: '' })
  const asha = add('Asha', 'counsellor'),
    bala = add('Bala', 'counsellor'),
    lead = add('Rohit', 'lead'),
    manager = add('Meera', 'manager')
  o.deliver = (x, event) => {
    out.push({ ...x, event })
  }
  const student = (phone = '9810012345', more = {}) => {
    const id = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone },
      text: 'hi',
      about: { name: 'Riya S' },
      ...more,
    }).studentId
    o.assign(id, asha, 'test', w.clock.at, null)
    return id
  }
  return { ...w, o, out, as, asha: as(asha), bala: as(bala), lead: as(lead), manager: as(manager), student, add }
}
const refused = (code: string) => (e: unknown) => e instanceof Refused && e.code === code
const form = (chat: string, phone: string, more = {}): Envelope => ({
  channel: 'webchat',
  kind: 'form',
  from: { chat, phone, email: 'thief@evil.example' },
  text: 'hi',
  about: { name: 'X', under18: true, parentPhone: '9899999999', allowed: ['email', 'webchat', 'whatsapp'], ...more },
})

test('a chat that is already known cannot claim a student by typing their number', () => {
  const { o, asha, student } = office(),
    id = student()
  const own = o.receive({ channel: 'webchat', kind: 'message', from: { chat: 'thief.key' }, text: 'hello' }).studentId
  assert.notEqual(own, id)
  assert.equal(o.receive(form('thief.key', '9810012345')).studentId, own)
  const s = o.open(asha, id)
  assert.equal(s.contacts.length, 1)
  assert.equal(s.under18, false)
  assert.throws(() => o.send(asha, id, 'email', 'private'), refused('consent'))
})
test('a form sent before the real student writes gives its sender nothing afterwards', () => {
  const { o, asha } = office(),
    id = o.receive(form('thief.key', '9810012345', { under18: false, parentPhone: undefined })).studentId
  o.assign(id, asha.person.id, 'test', 0, null)
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'it is me' })
  for (const c of ['email', 'webchat'] as const)
    assert.throws(() => o.send(asha, id, c, 'private'), refused('consent'), c)
  o.send(asha, id, 'whatsapp', 'fine')
})
test('a counsellor cannot change someone else’s student through the walk-in form', () => {
  const { o, asha, student } = office(),
    id = student()
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'STOP' })
  o.receive({
    channel: 'walkin',
    kind: 'visit',
    from: { phone: '9810012345', email: 'bala@private.example' },
    text: 'came by',
    about: { name: 'Riya', under18: true, parentPhone: '9899911111', allowed: ['whatsapp', 'email'] },
  })
  const s = o.open(asha, id)
  assert.equal(s.under18, false)
  assert.equal(s.consents.whatsapp!.allowed, false)
  assert.ok(!s.contacts.some((c) => c.whose === 'parent'))
  assert.throws(() => o.send(asha, id, 'email', 'x'), refused('consent'))
})
test('a message that is not delivered is tried again, and in the end the student waits again', () => {
  const { o, asha, student, out, clock, db } = office(),
    id = student(),
    { eventId } = o.send(asha, id, 'whatsapp', 'hello')
  const state = () => ({
    status: db.get('SELECT status FROM events WHERE id = ?', eventId)!.status,
    waiting: db.get('SELECT waiting_since AS w FROM students WHERE id = ?', id)!.w !== null,
  })
  o.notSent(eventId, 'down')
  assert.deepEqual(state(), { status: 'retry', waiting: false })
  o.retry()
  assert.equal(out.length, 1)
  for (const pause of [1, 5, 15, 60, 240]) {
    clock.at += pause * minute
    o.retry()
    o.notSent(eventId, 'down')
  }
  assert.equal(out.length, 6)
  assert.ok(out.every((x) => x.text === 'hello'))
  assert.deepEqual(state(), { status: 'failed', waiting: true })
  const second = o.send(asha, id, 'whatsapp', 'again').eventId
  o.notSent(second, 'down')
  clock.at += minute
  o.retry()
  o.sent(second, 'w1')
  o.status({ channel: 'whatsapp', providerId: 'w1', status: 'read' })
  o.status({ channel: 'whatsapp', providerId: 'w1', status: 'delivered' })
  assert.equal(db.get('SELECT status FROM events WHERE id = ?', second)!.status, 'read')
  clock.at += day
  o.retry()
  assert.equal(out.length, 8)
})
test('cutting off the end of the log, or all of it, shows', () => {
  const { o, db, student } = office()
  student()
  for (const sql of [
    'DELETE FROM log WHERE id > 2',
    'DELETE FROM log',
    'DELETE FROM log_head',
    'UPDATE log_head SET entries = 1',
  ]) {
    db.run('SAVEPOINT x')
    db.run(sql)
    assert.equal(o.log.check().ok, false, sql)
    db.run('ROLLBACK TO x')
    db.run('RELEASE x')
  }
  assert.equal(o.log.check().ok, true)
})
test('students with foreign numbers and landlines arrive', () => {
  const { o, asha } = office(),
    id = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: '+9779812345678' },
      text: 'namaste from Nepal',
    }).studentId
  o.assign(id, asha.person.id, 't', 0, null)
  assert.equal(o.open(asha, id).contacts[0]!.shown, '+•• ••••• ••678')
  o.receive({ channel: 'call', kind: 'call', from: { phone: '01244567890' }, about: { missed: true } })
})
test('a video link goes only by a channel that the student agreed to, and to the right place', () => {
  const { o, asha, out, student } = office(),
    id = student()
  o.call(asha, id, true)
  assert.equal(out.at(-1)!.channel, 'whatsapp')
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'stop' })
  assert.throws(() => o.call(asha, id, true), refused('consent'))
  const chat = o.receive({ channel: 'webchat', kind: 'message', from: { chat: 'abc.KEY' }, text: 'hello' }).studentId
  o.assign(chat, asha.person.id, 't', 0, null)
  o.call(asha, chat, true)
  assert.deepEqual([out.at(-1)!.channel, out.at(-1)!.to], ['webchat', 'abc.KEY'])
})
test('a parent gets the answer to a parent’s question; a yes counts only after we asked; STOP holds for parents too', () => {
  const { o, asha, out, student } = office(),
    id = student('9810012345', { about: { name: 'Riya S', under18: true, parentPhone: '9822200000' } }),
    parent = (text: string) => o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9822200000' }, text })
  o.askForParent(asha, id)
  assert.match(out.at(-1)!.text, /a parent's phone number/)
  assert.equal(out.at(-1)!.to, '+919810012345')
  assert.throws(() => o.askForParent(asha, id), refused('once'))
  parent('ok')
  assert.equal(o.open(asha, id).parentOkAt, null)
  parent('What are the fees?')
  o.send(asha, id, 'whatsapp', 'Hello, the fee is ₹1,85,000.', 'parent')
  assert.equal(out.at(-1)!.to, '+919822200000')
  assert.throws(() => o.send(asha, id, 'whatsapp', 'x'), refused('consent'))
  o.askParent(asha, id)
  parent('stop')
  assert.throws(() => o.askParent(asha, id), refused('consent'))
  assert.throws(() => o.send(asha, id, 'whatsapp', 'x', 'parent'), refused('consent'))
  parent('Yes')
  assert.equal(o.open(asha, id).parentOkAt, null)
  o.checkParent(asha, id, 'DigiLocker document')
  assert.ok(o.open(asha, id).parentOkAt)
})
test('STOP in many forms; after it only their own clear words or a person open the channel; a stranger’s STOP changes nothing', () => {
  for (const t of [
    'STOP',
    'please stop',
    'Stop messaging me',
    'STOP ALL',
    'STOP 🙏',
    'band kro',
    "don't message me",
    'रोको',
    'message mat karo',
  ]) {
    const { o, asha, student } = office(),
      id = student()
    o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: t })
    assert.throws(() => o.send(asha, id, 'whatsapp', 'x'), refused('consent'), t)
  }
  const { o, asha, student, clock } = office(),
    id = student()
  for (const t of ['Is there a bus stop near?', 'Dont worry I will come', 'can I stop the course later']) {
    o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: t })
    o.send(asha, id, 'whatsapp', 'yes')
  }
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'stop' })
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'what are the fees?' })
  o.receive({ ...form('t.k', '9810012345'), text: 'STOP' })
  // They ask again after STOP. A person reads it, and may answer for one day. Nothing goes to them by itself.
  const s = o.open(asha, id)
  assert.ok(s.waitingSince && s.events.some((e) => e.extra.afterStop))
  assert.throws(() => o.send(asha, id, 'whatsapp', 'here you are'), refused('consent'))
  assert.throws(() => o.permit(asha, id, 'whatsapp', 'phone'), refused('consent'))
  o.permit(asha, id, 'whatsapp', 'question')
  o.send(asha, id, 'whatsapp', 'here you are')
  clock.at += day + minute
  assert.throws(() => o.send(asha, id, 'whatsapp', 'and one more thing'), refused('consent'))
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text: 'START' })
  o.send(asha, id, 'whatsapp', 'Welcome back')
})
test('names can not be collected through search', () => {
  const { o, manager, student, db } = office()
  for (let i = 0; i < 300; i++)
    student(`98100${10000 + i}`, {
      about: { name: `Person ${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}q` },
    })
  const seen = new Set<number>()
  assert.throws(() => {
    for (let i = 0; i < 26; i++)
      for (let k = 0; k < 12; k++)
        for (const s of manage.search(o, manager, {
          text: `${String.fromCharCode(97 + i)}${String.fromCharCode(97 + k)}q`,
        }).students)
          seen.add(s.id)
  }, refused('limit'))
  assert.ok(seen.size <= 250)
  assert.equal(db.get("SELECT count(*) AS n FROM log WHERE action = 'alarm'")!.n, 1)
  assert.ok(db.get("SELECT count(DISTINCT detail) AS n FROM log WHERE detail LIKE 'search %'")!.n > 100)
})
test('a deletion follows the student into a joined file, and no number stays in the log', () => {
  const { o, manager, asha, student, db } = office(),
    a = student(),
    b = student('9810012346')
  law.askPrivacy(o, manager, b, 'delete')
  o.newContact(asha, b, { kind: 'phone', value: '98100 99999', whose: 'parent' })
  o.merge(manager, a, b)
  law.finishPrivacy(o, manager, law.privacy(o, manager).list[0]!.id)
  assert.equal(o.open(manager, a).contacts.length, 0)
  assert.ok(!JSON.stringify(db.all('SELECT detail FROM log')).includes('99999'))
})
test('very many forms do not fill the lists, and those who wait get somebody when there is room', () => {
  const { o, db, clock } = office()
  for (let i = 0; i < 100; i++)
    o.receive({
      channel: 'webchat',
      kind: 'form',
      from: { chat: `c${i}`, phone: `98200${10000 + i}` },
      text: 'x',
      about: { name: 'Bot' },
    })
  assert.ok(db.get('SELECT count(*) AS n FROM students WHERE owner_id IS NOT NULL')!.n <= 60)
  assert.equal(db.get("SELECT count(*) AS n FROM log WHERE action = 'alarm'")!.n, 1)
  clock.at += hour
  db.run('UPDATE people SET capacity = 0')
  const late = o.receive({ channel: 'sms', kind: 'message', from: { phone: '9811100000' }, text: 'hi' }).studentId
  assert.equal(db.get('SELECT owner_id FROM students WHERE id = ?', late)!.owner_id, null)
  db.run('UPDATE people SET capacity = 500')
  o.giveWaiting()
  assert.ok(db.get('SELECT owner_id FROM students WHERE id = ?', late)!.owner_id)
})
test('a real office: staff are added, changed and removed; wrong passwords at one desk do not shut out another', async () => {
  const w = office(),
    m = new Computer(w).register('Manager'),
    d = new Computer(w).register('Desk'),
    id = w.manager.person.id
  for (let i = 0; i < 6; i++) await d.ask('POST', '/api/login', { person: id, password: 'guess' })
  assert.equal((await d.ask('POST', '/api/login', { person: id, password: 'correct horse' })).status, 429)
  assert.equal((await m.ask('POST', '/api/login', { person: id, password: 'correct horse' })).status, 200)
  const f = {
    name: 'Chitra',
    role: 'counsellor',
    team: 1,
    languages: ['Tamil'],
    courses: ['MBA'],
    capacity: 30,
    password: 'first password',
  }
  assert.equal((await m.ask('POST', '/api/staff', { ...f, password: 'short' })).status, 400)
  const c = (await m.ask('POST', '/api/staff', f)).data.id
  assert.equal((await d.ask('POST', '/api/login', { person: c, password: 'first password' })).status, 200)
  assert.equal((await d.ask('GET', '/api/staff')).data.code, 'role')
  assert.equal(
    (await d.ask('POST', '/api/password', { old: 'first password', password: 'my own password' })).status,
    200,
  )
  const mine = w.o.receive({
    channel: 'sms',
    kind: 'message',
    from: { phone: '9810012345' },
    text: 'x',
    about: { language: 'Tamil' },
  }).studentId
  assert.equal(w.db.get('SELECT owner_id FROM students WHERE id = ?', mine)!.owner_id, c)
  assert.equal((await m.ask('POST', `/api/staff/${c}/remove`)).data.moved, 1)
  assert.equal((await d.ask('GET', '/api/queue')).status, 401)
  assert.equal((await d.ask('POST', '/api/login', { person: c, password: 'my own password' })).status, 401)
  assert.notEqual(w.db.get('SELECT owner_id FROM students WHERE id = ?', mine)!.owner_id, c)
  assert.equal((await m.ask('POST', `/api/staff/${id}/remove`)).status, 400)
})
test('a file can be corrected; only a lead takes back "under 18"', () => {
  const { o, asha, lead, student } = office(),
    id = student()
  o.edit(asha, id, { name: 'Riya Sharma', city: 'Pune 98100 12345', under18: true, parentPhone: '98222 00000' })
  const s = o.open(asha, id)
  assert.deepEqual([s.name, s.city, s.under18, s.ageKnown], ['Riya Sharma', 'Pune [number hidden]', true, true])
  assert.throws(() => o.edit(asha, id, { under18: false }), refused('role'))
  o.edit(lead, id, { under18: false })
  assert.equal(o.open(asha, id).under18, false)
  assert.ok(!JSON.stringify(o.db.all('SELECT * FROM students')).includes('Sharma'))
  o.next(asha, id, 'Call mother of Riya Sharma', 1)
  assert.ok(!JSON.stringify(o.db.all('SELECT * FROM students')).includes('mother'))
})
test('a list comes in once, says where from, keeps to what the students agreed, and nobody known is changed', () => {
  const { o, manager, student, asha } = office(),
    id = student()
  const rows = [
    { name: 'Tara M', phone: '98003 11111', course: 'BBA' },
    { name: 'Riya again', phone: '9810012345' },
    { name: 'No number' },
    { name: 'Mail', email: 'm@example.com' },
  ]
  assert.deepEqual(o.bringIn(manager, 'School fair', ['whatsapp'], rows), {
    added: 1,
    known: 1,
    unusable: ['No number'],
    nameless: [],
    // An address, and a yes to WhatsApp only: nobody could write to them, so they are not kept.
    noWay: ['Mail'],
    noYes: [],
    family: 0,
    otherCourse: [],
  })
  assert.equal(o.bringIn(manager, 'School fair', ['whatsapp'], rows).added, 0)
  assert.equal(o.open(asha, id).name, 'Riya S')
  const t = o.open(manager, id + 1)
  assert.equal(t.source, 'School fair')
  assert.equal(t.ways.find((w) => w.channel === 'whatsapp')!.ok, true)
  assert.equal(t.ways.find((w) => w.channel === 'sms')!.ok, false)
  assert.ok(t.waitingSince)
})
test('a new office is set up once, on the server itself, with the code from its window', async () => {
  const w = makeOffice({ network: ['127.0.0.1/32'] }),
    c = new Computer(w, '127.0.0.1'),
    { p256 } = await import('@noble/curves/nist.js'),
    { bytes, toB64 } = await import('../core/crypto.ts')
  const code = w.office.makeDeviceCode('Server', null),
    b = {
      college: 'New College',
      name: 'Meera',
      password: 'ten letters or more',
      network: '192.168.7.0/24',
      code,
      publicKey: toB64(p256.getPublicKey(c.key, false)),
      proof: toB64(p256.sign(bytes(`register\n${code}`), c.key, { prehash: true })),
    }
  const ask = (body: object, address = '127.0.0.1') => c.ask('POST', '/api/setup', body, { headers: {}, address })
  assert.equal((await ask(b, '192.168.7.4')).status, 403)
  assert.equal((await ask({ ...b, code: 'WRONG-ONE' })).status, 403)
  assert.equal((await ask({ ...b, password: 'short' })).status, 400)
  assert.equal((await ask({ ...b, network: '0.0.0.0/0' })).status, 400)
  const d = await ask(b)
  assert.equal(d.status, 200)
  c.id = d.data.id
  assert.equal((await ask(b)).status, 403)
  assert.equal((await c.ask('POST', '/api/login', { person: 1, password: 'ten letters or more' })).status, 200)
  assert.equal((await c.ask('GET', '/api/me')).data.college, 'New College')
  assert.ok(w.office.onOfficeNetwork('192.168.7.9'))
  assert.ok(!w.office.onOfficeNetwork('192.168.8.9'))
  assert.equal((await c.ask('POST', '/api/settings', { network: ['10.0.0.0/24'] })).status, 400)
  assert.equal(
    (await c.ask('POST', '/api/settings', { answers: { fees: { english: 'Call 98999 12345', hindi: '' } } })).status,
    400,
  )
  const early = w.office.receive({
    channel: 'sms',
    kind: 'message',
    from: { phone: '9810012344' },
    text: 'hostel fees?',
  }).studentId
  assert.equal((await c.ask('GET', `/api/students/${early}`)).data.suggestions.length, 0)
  assert.deepEqual((await c.ask('GET', '/api/settings')).data.courses, [])
  assert.equal(
    (
      await c.ask('POST', '/api/settings', {
        courses: [{ name: 'BSc', fee: '₹90,000' }],
        answers: { fees: { english: 'Hello {name}, {course} is {fee}.', hindi: '' } },
      })
    ).status,
    200,
  )
  const id = w.office.receive({
    channel: 'sms',
    kind: 'message',
    from: { phone: '9810012345' },
    text: 'what is the fee',
    about: { name: 'Riya S', course: 'BSc' },
  }).studentId
  const first = async () => (await c.ask('GET', `/api/students/${id}`)).data.suggestions[0].text
  // Nobody has said for which year this fee is, so it isn't told to anybody.
  assert.equal(await first(), 'Hi Riya, I will confirm the current fee for BSc with the office and write to you.')
  for (const feesUntil of ['2027-02-31', '31 July'])
    assert.equal((await c.ask('POST', '/api/settings', { feeYear: '2027-28', feesUntil })).status, 400)
  assert.equal((await c.ask('POST', '/api/settings', { feeYear: '2027-28', feesUntil: '2027-07-31' })).status, 200)
  assert.equal(await first(), 'Hello Riya, BSc is ₹90,000.')
})
test('joining a look-alike file, or a number in a stranger’s message, does not bring in a stranger’s contact', () => {
  const { o, asha, student } = office(),
    id = student(),
    fake = o.receive({
      channel: 'webchat',
      kind: 'form',
      from: { chat: 'fake.key', email: 'thief@evil.example' },
      text: 'hi',
      about: { name: 'Riya S', allowed: ['email', 'webchat'] },
    }).studentId
  o.assign(fake, asha.person.id, 't', 0, null)
  o.merge(asha, id, fake)
  for (const c of ['email', 'webchat'] as const)
    assert.throws(() => o.send(asha, id, c, 'private'), refused('consent'), c)
  o.receive({ ...form('other.key', '9810012345'), text: 'my new number is 98999 12345' })
  assert.equal(o.open(asha, id).found.length, 0)
  const mail = o.open(asha, id).contacts.find((c) => c.kind === 'email')!
  o.checkContact(asha, id, mail.id, true)
  o.send(asha, id, 'email', 'fine now')
})
test('the slow check of a long log finds what the quick one trusts', async () => {
  const { o, db, clock } = office()
  for (let i = 0; i < 3500; i++) o.log.write(clock.at, {}, 'test', String(i))
  assert.equal(o.log.quickCheck(clock.at).ok, true)
  db.run("UPDATE log SET detail = 'x' WHERE id = 1700")
  await o.log.checkSlowly(o.now)
  assert.equal(o.log.quickCheck(clock.at).brokenAt, 1700)
  db.run("UPDATE log SET detail = '1699' WHERE id = 1700")
  const d = db.get('SELECT detail FROM log WHERE id = 1699')!.detail
  db.run('UPDATE log SET detail = ? WHERE id = 1700', String(Number(d) + 1))
  await o.log.checkSlowly(o.now)
  assert.equal(o.log.quickCheck(clock.at).ok, true)
})
test('a message to many goes only to those who agreed, once a day, at a stated price', () => {
  const { o, lead, asha, out, clock, student } = office(),
    ids = Array.from({ length: 6 }, (_, i) => student(`98100${10000 + i}`))
  for (const id of ids) o.edit(asha, id, { under18: false })
  for (const id of ids.slice(0, 5)) {
    o.send(asha, id, 'whatsapp', 'hello')
    o.move(asha, id, 'Applied')
  }
  o.move(asha, ids[5]!, 'Applied')
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810010000' }, text: 'stop' })
  o.edit(asha, ids[1]!, { under18: true })
  for (const x of out) o.sent(x.event)
  clock.at += 2 * day
  const b = { stage: 'Applied', channel: 'whatsapp', text: 'Hi {name}, please send your papers.' } as const,
    trial = o.writeToMany(lead, b, true)
  assert.deepEqual([trial.to, trial.cost, trial.left.map((l) => l.n)], [3, 2.59, [1, 1, 1]])
  const before = out.length
  assert.throws(() => o.writeToMany(lead, { ...b, text: 'call 98999 12345' }, false), refused('private'))
  o.writeToMany(lead, b, false)
  clock.at += minute
  o.retry()
  assert.equal(out.length, before + 3)
  assert.equal(out.at(-1)!.text, 'Hi Riya, please send your papers.')
  assert.equal(out.at(-1)!.late, true)
  assert.equal(o.writeToMany(lead, b, true).to, 0)
})

test('a number that has to be checked can be called, because the call is the check', () => {
  const { o, asha, out } = office()
  const id = o.receive({
    channel: 'webchat',
    kind: 'form',
    from: { chat: 'c.k', phone: '9810012345', email: 'riya@example.com' },
    text: 'hi',
    about: { name: 'Riya S', under18: false, allowed: ['call', 'whatsapp', 'email'] },
  }).studentId
  o.assign(id, asha.person.id, 't', 0, null)
  o.receive({ channel: 'email', kind: 'message', from: { email: 'riya@example.com' }, text: 'it is me' })
  assert.throws(() => o.send(asha, id, 'whatsapp', 'x'), refused('consent'))
  o.call(asha, id)
  assert.equal(out.at(-1)!.to, '+919810012345')
})

test('the office says what is worth doing: at most three things, each true, each for the right person', () => {
  const { o, lead, manager, asha, bala, student, db, clock } = office()
  assert.deepEqual(manage.advise(o, manager), [])
  const id = student()
  db.run('UPDATE people SET present = 0 WHERE id = ?', asha.person.id)
  o.receive({ channel: 'sms', kind: 'message', from: { phone: '9810012377' }, text: 'hi' })
  clock.at += 3 * hour
  law.askPrivacy(o, manager, id, 'delete')
  const all = manage.advise(o, manager)
  assert.deepEqual(
    all.map((a) => a.go.split('/')[0]),
    ['team', 'students', 'privacy'],
  )
  assert.match(all[0]!.text, /^Asha is away, and one student waits/)
  assert.match(all[1]!.text, /^A student of Bala has waited for 3 hours/)
  assert.equal(manage.advise(o, { ...lead, person: { ...lead.person, team_id: 2 } }).length, 0)
  assert.ok(bala)
})

test('a message can be taken back for a moment, by the person who wrote it, and then everything is as before', () => {
  const { o, asha, lead, out, clock, student } = office(),
    id = student()
  const { eventId } = o.send(asha, id, 'whatsapp', 'wrong student', 'student', { hold: 7000 })
  assert.equal(out.length, 0)
  assert.throws(() => o.takeBack(lead, id, eventId), refused('gone'))
  assert.equal(o.takeBack(asha, id, eventId).text, 'wrong student')
  const s = o.open(asha, id)
  assert.deepEqual(
    [s.stage, Boolean(s.waitingSince), s.events.some((e) => e.direction === 'out')],
    ['New', true, false],
  )
  const again = o.send(asha, id, 'whatsapp', 'right', 'student', { hold: 7000 }).eventId
  clock.at += 7000
  o.retry()
  assert.equal(out.at(-1)!.text, 'right')
  assert.throws(() => o.takeBack(asha, id, again), refused('gone'))
  assert.ok(o.log.check().ok)
})
test('only the office’s own files go out, by channels that carry them', () => {
  const { o, asha, manager, out, clock, student } = office(),
    id = student(),
    pdf = new TextEncoder().encode('%PDF-1.4 fees')
  assert.throws(() => o.addSheet(manager, 'List', new TextEncoder().encode('name,phone')), refused('type'))
  o.addSheet(manager, 'Fee sheet', pdf)
  const sheet = o.open(asha, id).sheets[0]!.id
  assert.throws(() => o.send(asha, id, 'sms', '', 'student', { sheet }), refused('channel'))
  o.send(asha, id, 'whatsapp', '', 'student', { sheet, hold: 7000 })
  clock.at += 7000
  o.retry()
  assert.deepEqual([out.at(-1)!.file!.name, out.at(-1)!.file!.data.length], ['Fee sheet', pdf.length])
  assert.ok(!String(o.db.get('SELECT data_enc FROM sheets')!.data_enc).includes('PDF'))
  clock.at += 2 * day
  assert.throws(() => o.send(asha, id, 'whatsapp', '', 'student', { sheet }), refused('late'))
  o.removeSheet(manager, sheet)
  assert.throws(() => o.send(asha, id, 'whatsapp', '', 'student', { sheet }), refused('file'))
})

test('the file of whoever is calling comes up, and a call reported twice ends up right', () => {
  const { o, asha, bala, clock, student } = office(),
    id = student()
  o.send(asha, id, 'whatsapp', 'hello')
  const call = (about: Envelope['about']) =>
    o.receive({ channel: 'call', kind: 'call', from: { phone: '9810012345' }, providerId: 'c1', about })
  clock.at += minute
  call({ ringing: true })
  assert.equal(o.ringing(asha)!.name, 'Riya S')
  assert.equal(o.ringing(bala), null)
  assert.ok(o.open(asha, id).waitingSince)
  call({ seconds: 80 })
  const e = o.open(asha, id).events.at(-1)!
  assert.deepEqual(
    [e.extra.seconds, e.extra.missed, o.ringing(asha), o.open(asha, id).waitingSince],
    [80, undefined, null, null],
  )
  o.receive({
    channel: 'call',
    kind: 'call',
    from: { phone: '9810012345' },
    providerId: 'c2',
    about: { ringing: true },
  })
  o.receive({
    channel: 'call',
    kind: 'call',
    from: { phone: '9810012345' },
    providerId: 'c2',
    about: { seconds: 0, missed: true },
  })
  assert.ok(o.open(asha, id).waitingSince)
})

test('results count only the chosen days, course and team, and compare with the days before', () => {
  const { o, manager, lead, asha, clock, student } = office()
  for (let i = 0; i < 3; i++) student(`98100${20000 + i}`)
  clock.at += 8 * day
  const id = student('9810030000', { about: { name: 'Mira M', course: 'MBA' } })
  o.move(asha, id, 'Enrolled')
  const week = manage.results(o, manager, { days: 7 })
  assert.deepEqual([week.now.arrived, week.now.enrolled, week.before.arrived], [1, 1, 3])
  assert.equal(
    week.daily.reduce((n, d) => n + d.arrived, 0),
    1,
  )
  assert.equal(manage.results(o, manager, { days: 30 }).now.arrived, 4)
  assert.equal(manage.results(o, manager, { days: 30, course: 'MBA' }).now.arrived, 1)
  assert.equal(manage.results(o, { ...lead, person: { ...lead.person, team_id: 2 } }, { days: 30 }).now.arrived, 0)
  assert.equal(manage.results(o, manager, { days: 365 }).step, 30)
})

test('a message that waits does not go out after a STOP, a closed file or a removed attachment', () => {
  const { o, asha, manager, bala, lead, out, clock, student } = office(),
    write = (phone: string, text: string) => o.receive({ channel: 'whatsapp', kind: 'message', from: { phone }, text }),
    later = (id: number, more = {}) =>
      o.send(asha, id, 'whatsapp', 'Good morning', 'student', { hold: 15 * hour, ...more }).eventId,
    status = (id: number) => {
      const e = o.open(manager, id).events.find((e) => e.direction === 'out')!
      return [e.status, e.problem]
    }
  o.addSheet(manager, 'Fee sheet', new TextEncoder().encode('%PDF-1.4 fees'))
  const [stops, closes, goes, moves, tries, sheet] = ['1', '2', '3', '4', '5', '6'].map((n) => student(`981003000${n}`))
  for (const id of [stops!, closes!, goes!, moves!]) later(id)
  assert.match(
    String(o.db.get("SELECT detail FROM log WHERE action = 'sent message' ORDER BY id DESC LIMIT 1")!.detail),
    /kept for later/,
  )
  later(sheet!, { sheet: o.sheets()[0]!.id })
  o.removeSheet(manager, o.sheets()[0]!.id)
  // One that failed and is tried again stops too.
  const failed = o.send(asha, tries!, 'whatsapp', 'Hello').eventId
  o.notSent(failed, 'No line')
  write('9810030001', 'STOP')
  write('9810030005', 'STOP')
  o.move(asha, closes!, 'Closed', 'Not interested')
  assert.throws(() => o.takeBack(bala, moves!, o.open(asha, moves!).events.at(-1)!.id))
  assert.equal(
    o.takeBack(lead, moves!, o.open(lead, moves!).events.find((e) => e.status === 'held')!.id).text,
    'Good morning',
  )
  out.length = 0
  clock.at += 15 * hour
  o.retry()
  assert.equal(out.length, 1)
  assert.deepEqual(status(stops!), ['stopped', 'Said no to WhatsApp'])
  assert.deepEqual(status(tries!), ['stopped', 'Said no to WhatsApp'])
  assert.deepEqual(status(closes!), ['stopped', 'The file was closed before it went out'])
  assert.deepEqual(status(sheet!), ['stopped', 'The file with it was removed'])
  const waits = (id: number) => Boolean(o.open(manager, id).waitingSince)
  assert.deepEqual([stops!, closes!, sheet!].map(waits), [false, false, true])
  o.sent(out[0]!.event)
  const sent = o.open(asha, goes!).events.find((e) => e.direction === 'out')!
  assert.equal(sent.at, clock.at)
  const first = o.db.get('SELECT first_reply_at - created_at AS wait FROM students WHERE id = ?', goes!)!.wait
  assert.ok(first >= 15 * hour)
})

test('whoever writes while the office is closed gets one reply, and still waits for a person', () => {
  const { o, asha, manager, out, clock, student } = office()
  // Saturday, 26 December 2026, 10 PM in India. The office opens again on Monday.
  clock.at = Date.UTC(2026, 11, 26, 16, 30)
  const id = student()
  assert.equal(out.length, 0)
  o.set(manager, { closed: { on: true, answer: true }, hours: { days: [1, 2, 3, 4, 5, 6], from: 570, to: 1110 } })
  const write = (text: string, phone = '9810012345') =>
    o.receive({ channel: 'whatsapp', kind: 'message', from: { phone }, text, about: { name: 'Riya S', course: 'BBA' } })
  write('What is the hostel fee? Is there a hostel for girls')
  assert.match(
    out[0]!.text,
    /^Hello Riya, thank you for writing\. .* We will answer you on Monday from 9:30 AM\.\n\nWhat we can say already: Yes, there are separate hostels/,
  )
  write('hello?')
  assert.equal(out.length, 1)
  const s = o.open(asha, id)
  assert.ok(s.waitingSince)
  assert.equal(o.db.get('SELECT first_reply_at FROM students WHERE id = ?', id)!.first_reply_at, null)
  // STOP gets silence, and so does somebody who isn't interested or a contact that was only typed.
  write('STOP', '9810012346')
  o.receive(form('someone', '9810012347'))
  assert.equal(out.filter((x) => x.channel === 'whatsapp').length, 1)
  // A web form is answered in its own chat, unless a parent has to agree first.
  const asked = form('night', '9810012399', { under18: false, parentPhone: undefined })
  o.receive({ ...asked, from: { chat: 'night', phone: '9810012399' } })
  assert.deepEqual([out.at(-1)!.channel, out.at(-1)!.to], ['webchat', 'night'])
  // On Sunday night it is still the same closing. On Monday night it is a new one.
  clock.at += day
  write('anybody there')
  assert.equal(out.filter((x) => x.to.includes('9810012345')).length, 1)
  clock.at = Date.UTC(2026, 11, 28, 6)
  write('good morning')
  assert.equal(out.filter((x) => x.to.includes('9810012345')).length, 1)
  clock.at = Date.UTC(2026, 11, 28, 15)
  write('नमस्ते, फीस कितनी है?')
  assert.match(out.at(-1)!.text, /^नमस्ते Riya, .*कल 9:30 बजे से/)
  // Written long ago, and collected only now, because the server was off.
  const before = out.length
  o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9810012377' },
    text: 'fees?',
    at: clock.at - 2 * day,
  })
  assert.equal(out.length, before)
  assert.throws(() => o.set(manager, { hours: { days: [], from: 1, to: 2 } }), refused('hours'))
  assert.throws(() => o.set(manager, { closed: { on: true, english: 'Call 98100 99999' } }), refused('closed'))
})

test('an answer goes by the course that the question names', () => {
  const { o, asha, manager, out, clock } = office()
  const ask = (text: string, phone: string) =>
    o.receive({ channel: 'whatsapp', kind: 'message', from: { phone }, text, about: { name: 'Riya S', course: 'BBA' } })
      .studentId
  const fee = (text: string, phone: string) => {
    const id = ask(text, phone)
    o.assign(id, asha.person.id, 'test', clock.at, null)
    return o.open(asha, id).suggestions.find((x) => x.topic === 'fees')?.text ?? ''
  }
  assert.match(fee('What are the fees?', '9810040001'), /BBA fee is ₹1,85,000/)
  assert.match(fee('bca ki fees kitni hai', '9810040002'), /₹1,60,000/)
  assert.match(fee('Fees of B. Tech please', '9810040003'), /B\.Tech CSE fee is ₹2,40,000/)
  assert.match(fee('b.com fees?', '9810040004'), /₹1,10,000/)
  const mba = (text: string, phone: string) => {
    const id = ask(text, phone)
    o.assign(id, asha.person.id, 'test', clock.at, null)
    return o.open(asha, id).answers
  }
  const topicsOf = (list: { topic: string }[]) => list.map((x) => x.topic)
  assert.match(
    mba('Am I eligible for MBA?', '9810040007').find((x) => x.topic === 'eligibility')!.text,
    /for MBA you need a degree/,
  )
  // What the college hasn't filled in is not offered, and no answer goes out with a hole in it.
  o.set(manager, {
    courses: [
      { name: 'BBA', fee: '₹' },
      { name: 'BCA', fee: '₹1,60,000' },
    ],
    lastDate: '',
  })
  const left = topicsOf(mba('hello', '9810040008'))
  assert.deepEqual(
    ['fees', 'eligibility', 'deadline'].filter((t) => left.includes(t)),
    [],
  )
  assert.ok(left.includes('hostel'))
  o.set(manager, { closed: { on: true, answer: true } })
  clock.at = Date.UTC(2026, 11, 26, 16, 30)
  ask('fees for BBA or BCA?', '9810040005')
  assert.doesNotMatch(out.at(-1)!.text, /₹/)
  ask('fees for BCA?', '9810040006')
  assert.match(out.at(-1)!.text, /BCA fee is ₹1,60,000/)
})

test('a plan comes up at its time, only for the person who has the student, and can wait a little', () => {
  const { o, asha, bala, lead, clock, student } = office(),
    id = student()
  o.next(asha, id, 'Call after coaching', clock.at + hour)
  assert.equal(o.dueNow(asha), null)
  clock.at += hour
  assert.deepEqual(
    [o.dueNow(asha)!.step, o.dueNow(asha)!.more, o.dueNow(bala), o.dueNow(lead)],
    ['Call after coaching', 0, null, null],
  )
  assert.throws(() => o.notYet(bala, id))
  o.notYet(asha, id)
  assert.equal(o.dueNow(asha), null)
  clock.at += 15 * minute
  assert.equal(o.dueNow(asha)!.name, 'Riya S')
  o.next(asha, id, '', null)
  assert.equal(o.dueNow(asha), null)
})

test('one damaged message does not hold up the others', () => {
  const { o, asha, out, clock, student } = office(),
    first = student('9810050001'),
    second = student('9810050002'),
    broken = o.send(asha, first, 'whatsapp', 'one', 'student', { hold: 7000 }).eventId
  o.send(asha, second, 'whatsapp', 'two', 'student', { hold: 7000 })
  const good = o.db.get('SELECT body_enc FROM events WHERE id = ?', broken)!.body_enc
  o.db.run('UPDATE events SET body_enc = ? WHERE id = ?', good.slice(0, -4) + 'AAAA', broken)
  clock.at += 7000
  o.retry()
  assert.deepEqual(
    out.map((x) => x.text),
    ['two'],
  )
  assert.equal(o.db.get('SELECT status FROM events WHERE id = ?', broken)!.status, 'retry')
  // The rest of the file and the list still open.
  o.db.run('UPDATE students SET name_enc = ? WHERE id = ?', 'v1broken', first)
  assert.match(o.open(asha, first).events.at(-1)!.text, /damaged/)
  assert.equal(o.open(asha, first).name, 'Damaged entry')
  assert.ok(manage.search(o, asha, {}))
})

test('no field of a file keeps a private number that somebody types into it', () => {
  const { o, asha, student } = office(),
    id = student(),
    mine = '9811122334'
  o.edit(asha, id, { name: `Call ${mine}`, city: mine, course: mine, language: mine })
  o.next(asha, id, `write to ${mine}`, null)
  o.move(asha, id, 'Closed', `wrote ${mine}`)
  assert.ok(!JSON.stringify(o.open(asha, id)).includes(mine))
  assert.ok(!JSON.stringify(o.db.all('SELECT * FROM students')).includes(mine))
  assert.ok(!JSON.stringify(o.db.all('SELECT detail FROM log')).includes(mine))
})

test('a long WhatsApp message is refused at once if it could only travel inside a template', () => {
  const { o, asha, clock, student } = office(),
    id = student(),
    long = 'word '.repeat(200)
  o.send(asha, id, 'whatsapp', long)
  clock.at += 2 * day
  assert.throws(() => o.send(asha, id, 'whatsapp', long), refused('late'))
  o.send(asha, id, 'whatsapp', 'short')
})
