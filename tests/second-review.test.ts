import test from 'node:test'
import assert from 'node:assert/strict'
import { Computer, makeOffice } from './helpers.ts'
import { prepare } from '../core/db.ts'
import { Refused, day, hour, minute, sameName, type Visitor } from '../core/office.ts'
import * as law from '../core/law.ts'
import * as manage from '../core/manage.ts'
import { gateway } from '../core/gateway.ts'
import { planIn } from '../core/promises.ts'
import { dayInWords } from '../core/quiet.ts'
import { unusual } from '../core/unusual.ts'
import { compare, wins } from '../core/wins.ts'
import { practicePassword, seed } from '../core/seed.ts'
import { wishes } from '../core/wishes.ts'
import type { Channel, Envelope, Outgoing } from '../core/types.ts'

/** What a second outside review and a day of ordinary admission work brought up. */
function office() {
  const w = makeOffice(),
    o = w.office,
    out: (Outgoing & { event: number })[] = []
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager') =>
      o.addPerson({ name, role, team_id: role === 'manager' ? null : 1, password: 'correct horse', courses: ['BBA'] }),
    as = (id: number): Visitor => ({ person: o.person(id)!, deviceId: 1, address: '192.168.1.2', sessionPrint: '' })
  const [asha, bala, lead, manager] = [
    add('Asha', 'counsellor'),
    add('Bala', 'counsellor'),
    add('Rohit', 'lead'),
    add('Meera', 'manager'),
  ].map(as) as [Visitor, Visitor, Visitor, Visitor]
  o.deliver = (x, event) => {
    out.push({ ...x, event })
    o.sent(event)
  }
  const says = (text: string, phone = '9810012345', channel: Channel = 'whatsapp') =>
      o.receive({ channel, kind: 'message', from: { phone }, text }),
    fills = (name: string, phone: string, chat: string, about: Envelope['about'] = {}) =>
      o.receive({
        channel: 'webchat',
        kind: 'form',
        from: { phone, chat },
        text: `Question of ${name}`,
        about: { name, course: 'BBA', allowed: ['whatsapp', 'webchat'], under18: false, ...about },
      }).studentId,
    give = (id: number, to: Visitor) => o.assign(id, to.person.id, 'test', w.clock.at, lead),
    way = (id: number, c: Channel) => o.open(manager, id).ways.find((x) => x.channel === c)!
  return { ...w, o, out, asha, bala, lead, manager, says, fills, give, way }
}
const refused = (code: string) => (e: unknown) => e instanceof Refused && e.code === code

test('no answer of the office, to any role, ever has a full contact in it', async () => {
  const w = makeOffice({ practice: true })
  seed(w.office, w.clock, 80)
  const o = w.office
  // Every phone and email of every student, also those that are hidden inside messages.
  const secrets = [
    ...o.db
      .all("SELECT * FROM contacts WHERE kind <> 'chat'")
      .map((c) => o.keys.unlock(c.value_enc, `contact:${c.student_id}`)),
    ...o.db.all('SELECT * FROM found_contacts').map((c) => o.keys.unlock(c.value_enc, `found:${c.student_id}`)),
  ].map((x) => x.replace('+91', ''))
  assert.ok(secrets.length > 100)
  o.settings.opensPerHour = { counsellor: 999, lead: 999, manager: 999 }
  o.settings.namesPerHour = { counsellor: 9999, lead: 9999, manager: 9999 }
  // The practice pages play the student, who knows their own number.
  const pages = [
    ...new Set(
      w.app.routes
        .filter((r) => r.method === 'GET' && r.path.startsWith('/api/') && !/practice|\*/.test(r.path))
        .map((r) => r.path),
    ),
  ]
  let read = 0
  for (const person of [5, 2, 1]) {
    const c = new Computer(w).register(`Counter ${person}`)
    assert.equal((await c.ask('POST', '/api/login', { person, password: practicePassword })).status, 200)
    const mine = o.db.all(
      person === 5
        ? 'SELECT id FROM students WHERE owner_id = 5'
        : person === 2
          ? 'SELECT id FROM students WHERE team_id = (SELECT team_id FROM people WHERE id = 2)'
          : 'SELECT id FROM students',
    )
    const paths = [...pages.filter((p) => !p.includes(':')), ...mine.map((s) => `/api/students/${s.id}`)]
    for (const path of paths) {
      const r = await c.ask('GET', path)
      if (r.status === 200) read++
      for (const s of secrets) assert.ok(!r.raw.includes(s), `${path} as ${person}`)
      w.clock.at += 1000
    }
  }
  assert.ok(read > 120, `${read} pages read`)
})

test('every page that names a student leaves an entry in the log', async () => {
  const w = makeOffice({ practice: true })
  seed(w.office, w.clock, 60)
  const o = w.office,
    names = new Set(
      o.db
        .all('SELECT * FROM students')
        .map((s) => o.name(s))
        .filter((n) => n.includes(' ')),
    ),
    c = new Computer(w).register('Counter 1')
  await c.ask('POST', '/api/login', { person: 1, password: practicePassword })
  const pages = [
    ...new Set(
      w.app.routes
        .filter((r) => r.method === 'GET' && r.path.startsWith('/api/') && !/practice|\*|:/.test(r.path))
        .map((r) => r.path),
    ),
  ]
  for (const path of pages) {
    w.clock.at += 2 * minute
    const last = o.db.get('SELECT max(id) AS id FROM log')!.id,
      r = await c.ask('GET', path)
    if (r.status === 200 && [...names].some((n) => r.raw.includes(n)))
      assert.ok(
        o.db.get("SELECT 1 FROM log WHERE id > ? AND action IN ('saw list','opened student')", last),
        `${path} names students and logs nothing`,
      )
  }
})

test('a scheduled message asks everything again at the moment it goes', () => {
  const later = { hold: 15 * hour }
  const tries: [string, (w: ReturnType<typeof office>, id: number) => void, string][] = [
    [
      'turns out to be under 18',
      ({ o, asha }, id) => o.edit(asha, id, { under18: true }),
      'A parent has to agree first',
    ],
    ['says no to this channel', ({ says }) => says('please stop'), 'Said no to WhatsApp'],
    [
      'the number was wrong',
      ({ o, asha }, id) => o.endCall(asha, id, o.call(asha, id).eventId, 'Wrong number', '', 0),
      'The number was wrong',
    ],
  ]
  for (const [what, change, why] of tries) {
    const w = office(),
      { o, asha, out, clock, manager } = w,
      id = w.fills('Riya Sharma', '9810012345', 'c1', { allowed: ['whatsapp', 'call', 'webchat'] })
    w.give(id, asha)
    o.send(asha, id, 'whatsapp', 'Good morning', 'student', later)
    change(w, id)
    out.length = 0
    clock.at += 15 * hour
    o.retry()
    assert.equal(out.length, 0, what)
    const e = o.open(manager, id).events.find((x) => x.text === 'Good morning')!
    assert.deepEqual([e.status, e.problem], ['stopped', why], what)
  }
  // The same holds for one that is tried again after a failure. And one that is still fine goes once.
  const { o, asha, out, clock, fills, give } = office(),
    [a, b] = [fills('Riya', '9810012345', 'c1'), fills('Kabir', '9810012346', 'c2')]
  for (const id of [a!, b!]) give(id, asha)
  const deliver = o.deliver
  o.deliver = (_, event) => o.notSent(event, 'No line')
  for (const id of [a!, b!]) o.send(asha, id, 'whatsapp', 'Hello')
  o.edit(asha, a!, { under18: true })
  o.deliver = deliver
  for (let i = 0; i < 4; i++) {
    clock.at += 2 * minute
    o.retry()
  }
  assert.deepEqual(
    out.map((x) => x.to),
    ['+919810012346'],
  )
})

test('a promise of the office stands when the student moves, and the new counsellor can take it back', () => {
  const { o, asha, bala, out, clock, fills, give } = office(),
    [a, b] = [fills('Riya', '9810012345', 'c1'), fills('Kabir', '9810012346', 'c2')]
  for (const id of [a!, b!]) {
    give(id, asha)
    o.open(asha, id)
    o.send(asha, id, 'whatsapp', 'I will send the fee sheet tomorrow', 'student', { hold: 15 * hour })
    give(id, bala)
  }
  // The open screen lets go once, which is nobody's fault. Whoever tries again after that is refused in the log.
  o.open(bala, a!)
  assert.throws(() => o.open(asha, a!), refused('notyours'))
  assert.throws(() => o.open(asha, a!), refused('notyours'))
  assert.deepEqual(
    o.db
      .all(
        "SELECT action FROM log WHERE person_id = ? AND action IN ('screen let go','refused') ORDER BY id",
        asha.person.id,
      )
      .map((l) => l.action),
    ['screen let go', 'refused'],
  )
  const e = o.open(bala, a!).events.find((x) => x.status === 'held')!
  assert.deepEqual([e.person, Boolean(e.goesAt)], ['Asha', true])
  assert.throws(() => o.takeBack(asha, a!, e.id), refused('notyours'))
  o.takeBack(bala, a!, e.id)
  clock.at += 15 * hour
  o.retry()
  assert.deepEqual(
    out.map((x) => x.to),
    ['+919810012346'],
  )
})

test('a refusal holds for the channel that it names, and a wish opens the one that it names', () => {
  const { o, asha, says, fills, give, way, manager } = office(),
    id = fills('Riya', '9810012345', 'c1')
  give(id, asha)
  assert.equal(way(id, 'call').ok, false)
  says('Please call me back today')
  assert.equal(way(id, 'call').ok, true)
  says('Do not call me. Send the fee chart here.')
  assert.deepEqual([way(id, 'call').ok, way(id, 'whatsapp').ok], [false, true])
  assert.ok(o.open(asha, id).waitingSince)
  // About time, not about calls: nothing changes, and a person is told to read it.
  says("don't message me before 6 pm")
  assert.equal(way(id, 'whatsapp').ok, true)
  assert.equal(o.open(asha, id).events.at(-1)!.extra.wish, 1)
  says('do not call me before 6 pm')
  assert.ok(!o.open(asha, id).suggestions.some((x) => x.topic === 'callme'))
  // A complaint after STOP opens nothing.
  says('stop')
  says('Why are you still messaging me? This is harassment')
  assert.equal(way(id, 'whatsapp').ok, false)
  assert.ok(o.open(manager, id).waitingSince)
  // What was said on the phone or at the desk can be written down, under a name.
  o.permit(asha, id, 'sms', 'phone')
  assert.equal(way(id, 'sms').ok, true)
  assert.match(o.open(asha, id).events.at(-1)!.text, /Agreed to SMS on the phone/)
})
test('wishes in English, Hinglish and Hindi, and sentences that only look like one', () => {
  const read = (text: string) => {
    const w = wishes(text, 'whatsapp')
    return `${w.no.length > 4 ? 'all' : w.no.join('+')}/${w.yes.join('+')}${w.unsure ? '?' : ''}`
  }
  for (const [text, want] of [
    ['mujhe call mat karo, whatsapp karo', 'call/whatsapp'],
    ['मुझे कॉल मत करना, यहीं लिखें', 'call/'],
    ['email me instead, no calls please', 'call/email'],
    ['please do not contact me again', 'all/'],
    ['list se mera naam hata do', 'all/'],
    ["don't forget to call me", '/call'],
    ['abhi call mat karo, class me hu', '/?'],
    ['call nahi aaya abhi tak', '/'],
    ['I never got the email', '/'],
    ['no call received yet', '/'],
    ['can I stop my application and apply next year?', '/'],
    ['are you on WhatsApp?', '/'],
    ['what are the fees?', '/'],
  ])
    assert.equal(read(text!), want, text)
  assert.equal(wishes('please delete my data', 'email').data, 'delete')
  assert.equal(wishes('send me a copy of my data', 'email').data, 'copy')
})

test('brother and sister with one phone are two files with one counsellor, and a message can move between them', () => {
  const { o, asha, bala, lead, out, says, fills, manager } = office(),
    riya = fills('Riya Sharma', '9810012345', 'c1'),
    aman = fills('Aman Sharma', '9810012345', 'c2')
  assert.notEqual(riya, aman)
  assert.equal(fills('riya', '98100 12345', 'c3'), riya)
  const owner = (id: number) => o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id
  assert.equal(owner(riya), owner(aman))
  const mine = [asha, bala].find((v) => v.person.id === owner(riya))!
  assert.ok(!JSON.stringify(o.open(mine, aman).events).includes('Question of Riya'))
  assert.deepEqual(
    o.open(mine, aman).family.map((f) => f.name),
    ['Riya Sharma'],
  )
  // The answer from the shared phone goes to whoever we wrote to last.
  o.send(mine, aman, 'whatsapp', 'Hello Aman')
  const r = says('And what about my sister?')
  assert.equal(r.studentId, aman)
  assert.ok(o.open(mine, aman).events.at(-1)!.extra.shared)
  o.moveMessage(mine, aman, r.eventId, riya)
  assert.equal(o.open(mine, riya).events.find((e) => e.id === r.eventId)!.text, 'And what about my sister?')
  assert.equal(o.open(mine, aman).waitingSince, null)
  assert.throws(() => o.moveMessage(mine, riya, r.eventId, 1), refused('message'))
  // One phone says STOP for both. A third file with this phone begins with that no.
  says('STOP')
  for (const id of [riya, aman, fills('Tara Sharma', '9810012345', 'c4')])
    assert.equal(o.open(manager, id).ways.find((w) => w.channel === 'whatsapp')!.ok, false)
  // Whoever may not open the other file learns only who looks after it.
  o.assign(aman, mine === asha ? bala.person.id : asha.person.id, 'test', 0, lead)
  assert.ok(o.open(mine, riya).family.some((f) => !f.mine && f.name === '' && f.with))
  assert.ok(out.length)
})
test('a stranger who types a known phone under another name sees nothing and is trusted with nothing', () => {
  const { o, manager, says, fills } = office(),
    riya = says('my marks are 92').studentId
  o.edit(manager, riya, { name: 'Riya Sharma' })
  const thief = fills('Somebody Else', '9810012345', 'thief.key')
  assert.notEqual(thief, riya)
  assert.ok(!JSON.stringify(o.open(manager, thief).events).includes('92'))
  // If the real phone then answers there, the chat of the stranger has to be checked before anything more goes to it.
  o.send(manager, thief, 'whatsapp', 'Hello, you asked us something')
  assert.equal(says('It was not me').studentId, thief)
  assert.throws(() => o.send(manager, thief, 'webchat', 'private'), refused('consent'))
})
test('two children, one parent’s phone: the parent answers for each child', () => {
  const { o, asha, says, fills, give } = office(),
    child = (name: string, phone: string, chat: string) => {
      const id = fills(name, phone, chat, { under18: true, parentPhone: '9822200000' })
      give(id, asha)
      return id
    },
    riya = child('Riya', '9810012345', 'c1'),
    aman = child('Aman', '9810012346', 'c2'),
    said = (id: number) => Boolean(o.open(asha, id).parentSaidAt)
  o.askParent(asha, riya)
  o.askParent(asha, aman)
  says('Yes', '9822200000')
  assert.deepEqual([said(riya), said(aman)], [false, true])
  o.checkParent(asha, aman, 'Showed an ID on video')
  o.send(asha, aman, 'whatsapp', 'Hello Aman')
  assert.throws(() => o.send(asha, riya, 'whatsapp', 'Hello Riya'), refused('consent'))
  // A parent at the desk with an ID can say yes there.
  o.checkParent(asha, riya, 'Showed an ID at the desk')
  o.send(asha, riya, 'whatsapp', 'Hello Riya')
})
test('names: the same person or not', () => {
  for (const [a, b, same] of [
    ['Riya Sharma', 'riya', true],
    ['Riya Sharma', 'Sharma Riya', true],
    ['Riya Sharma', 'R. Sharma', true],
    ['Miss Riya Sharma', 'Riya Sharma', true],
    ['New student 1002', 'Riya', true],
    ['Riya Sharma', 'Priya Sharma', false],
    ['Riya Sharma', 'Aman Sharma', false],
    ['रिया शर्मा', 'अमन शर्मा', false],
  ] as const)
    assert.equal(sameName(a, b), same, `${a} and ${b}`)
})

test('after "Wrong number" nothing goes to that stranger, until there is a new number', () => {
  const { o, asha, out, fills, give, says } = office(),
    id = fills('Riya', '9810012345', 'c1', { allowed: ['whatsapp', 'call', 'webchat'] })
  give(id, asha)
  o.endCall(asha, id, o.call(asha, id).eventId, 'Wrong number', '', 0)
  assert.throws(() => o.send(asha, id, 'whatsapp', 'Your fee is due'), refused('consent'))
  assert.throws(() => o.call(asha, id), refused('consent'))
  o.send(asha, id, 'webchat', 'What is your right number?')
  // If the stranger writes one day, it is a new student and not Riya.
  assert.notEqual(says('Hello, who is this?').studentId, id)
  o.newContact(asha, id, { kind: 'phone', value: '9810055555', whose: 'student' })
  o.call(asha, id)
  assert.equal(out.at(-1)!.to, '+919810055555')
})

test('law: nothing that goes to many reaches a child, also with a parent’s yes', () => {
  const { o, asha, manager, says, fills, give } = office(),
    child = fills('Riya', '9810012345', 'c1', { under18: true, parentPhone: '9822200000' }),
    adult = fills('Kabir', '9810012346', 'c2')
  for (const id of [child, adult]) give(id, asha)
  o.askParent(asha, child)
  says('Yes', '9822200000')
  o.checkParent(asha, child, 'DigiLocker document')
  o.send(asha, child, 'whatsapp', 'Hello')
  o.send(asha, adult, 'whatsapp', 'Hello')
  const r = o.writeToMany(manager, { stage: 'Contacted', channel: 'whatsapp', text: 'Open day on Sunday' }, true)
  assert.deepEqual([r.to, r.left], [1, [{ why: 'Under 18: nothing that goes to many', n: 1 }]])
})
test('law: a student’s copy goes to the student alone, and everybody affected by a breach is told', () => {
  const { o, asha, manager, out, says, fills, give, clock } = office(),
    [a, b, c] = [
      fills('Riya Sharma', '9810012345', 'c1'),
      fills('Kabir', '9810012346', 'c2'),
      fills('Child', '9810012347', 'c3', { under18: true, parentPhone: '9822200000' }),
    ]
  for (const id of [a!, b!, c!]) give(id, asha)
  says('Please send me a copy of my data')
  const wish = law.privacy(o, manager).list.find((r) => !r.doneAt)!
  assert.deepEqual([wish.kind, wish.student.name], ['copy', 'Riya Sharma'])
  out.length = 0
  law.finishPrivacy(o, manager, wish.id)
  o.retry()
  const text = new TextDecoder().decode(out[0]!.file!.data)
  assert.equal(out[0]!.to, '+919810012345')
  // In full nobody needs it, and a letter can go astray.
  assert.match(text, /Phone: \+91 ••••• ••345/)
  assert.ok(!text.includes('9810012345'))
  assert.match(text, /Question of Riya Sharma/)
  assert.match(text, /Meta: WhatsApp messages/)
  assert.match(text, /Data Protection Board/)
  // The office reads only that it was sent.
  assert.ok(!JSON.stringify(o.open(manager, a!)).includes('9810012345'))
  // Asha's computer was stolen.
  for (const id of [a!, b!, c!]) o.open(asha, id)
  says('stop', '9810012346')
  const q = {
    device: 1,
    from: clock.at - hour,
    to: clock.at + minute,
    what: 'A laptop of our office was stolen.',
    means: 'Your name, course and messages may have been read.',
    done: 'The laptop was blocked within the hour.',
  }
  assert.equal(law.breach(o, manager, q).students, 3)
  assert.deepEqual([law.tellAffected(o, manager, q, true).to, out.length], [3, 1])
  out.length = 0
  law.tellAffected(o, manager, q, false)
  clock.at += minute
  o.retry()
  // Also Kabir, who wrote STOP: this is a duty. For the child, the parent hears of it.
  assert.deepEqual(out.map((x) => x.to).sort(), ['+919810012345', '+919810012346', '+919822200000'])
  assert.match(out[0]!.text, /laptop of our office was stolen.*privacy@aravalli\.example/s)
  assert.throws(() => law.tellAffected(o, manager, { ...q, what: 'Call 98111 22334' }, false), refused('private'))
})
test('law: files that were closed a year ago are erased, and what a student reads about it is kept with the permission', () => {
  const { o, asha, manager, fills, give, clock } = office(),
    [old, fresh] = [fills('Riya', '9810012345', 'c1', { notice: 1 }), fills('Kabir', '9810012346', 'c2')]
  assert.match(o.open(manager, old!).consents.whatsapp!.how, /after notice 1/)
  for (const id of [old!, fresh!]) give(id, asha)
  o.move(asha, old!, 'Closed', 'Not interested')
  clock.at += law.year + day
  o.move(asha, fresh!, 'Closed', 'Not interested')
  assert.equal(law.privacy(o, manager).old, 1)
  assert.equal(law.eraseOld(o, manager).erased, 1)
  assert.deepEqual([o.open(manager, old!).name, o.open(manager, fresh!).name], ['Deleted', 'Kabir'])
  assert.equal(o.db.get('SELECT count(*) AS n FROM put_away')!.n, 0)
})

test('an office that began with the first version goes on with this one, and loses nothing', () => {
  const { o, db, asha, fills, give } = office(),
    id = fills('Riya', '9810012345', 'c1')
  give(id, asha)
  // Back to the tables of the first version.
  db.run(
    'CREATE TABLE old AS SELECT id, student_id, kind, whose, value_enc, print, added_at, proven, checked FROM contacts',
  )
  db.run('DROP TABLE contacts')
  db.run(
    "CREATE TABLE contacts (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id), kind TEXT NOT NULL, whose TEXT NOT NULL DEFAULT 'student', value_enc TEXT NOT NULL, print TEXT NOT NULL UNIQUE, added_at INTEGER NOT NULL, proven INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 1)",
  )
  db.run('CREATE INDEX contacts_student ON contacts (student_id)')
  db.run('INSERT INTO contacts SELECT * FROM old')
  db.run('DROP TABLE old')
  for (const c of ['closed_at', 'parent_said_at', 'parent_checked']) db.run(`ALTER TABLE students DROP COLUMN ${c}`)
  prepare(db)
  prepare(db)
  assert.equal(o.open(asha, id).contacts.length, 2)
  o.send(asha, id, 'whatsapp', 'Still here')
  assert.notEqual(fills('Aman', '9810012345', 'c2'), id)
})

test('from inside: a copy can’t be steered to a counsellor, and no field answers more than ten guesses an hour', () => {
  const { o, asha, manager, out, says, give, clock } = office(),
    id = says('my plans').studentId
  give(id, asha)
  // Asha writes her own address into the file, says it was checked, and asks for "the student's copy".
  o.newContact(asha, id, { kind: 'email', value: 'asha@private.example', whose: 'student' })
  o.checkContact(asha, id, o.open(asha, id).contacts.find((c) => c.kind === 'email')!.id, true)
  clock.at += 2 * day
  law.askPrivacy(o, asha, id, 'copy')
  assert.throws(() => law.finishPrivacy(o, manager, law.privacy(o, manager).list[0]!.id), refused('way'))
  says('hello again')
  law.finishPrivacy(o, manager, law.privacy(o, manager).list[0]!.id)
  o.retry()
  assert.equal(out.at(-1)!.to, '+919810012345')
  // Adding, replacing and comparing all count. The eleventh number in an hour gets no answer, right or wrong.
  clock.at += 2 * hour
  const phone = o.open(asha, id).contacts.find((c) => c.kind === 'phone')!.id
  for (let i = 0; i < 5; i++) {
    o.newContact(asha, id, { kind: 'phone', value: `98200${10000 + i}`, whose: 'student' })
    o.compareContact(asha, id, phone, `98300${10000 + i}`)
  }
  assert.throws(
    () => o.newContact(asha, id, { kind: 'phone', value: '9810012345', whose: 'student' }),
    refused('limit'),
  )
  assert.throws(() => o.compareContact(asha, id, phone, '9810012345'), refused('limit'))
  assert.throws(() => o.edit(asha, id, { parentPhone: '9810012345' }), refused('limit'))
})

test('the manager hears what somebody did that they don’t usually do, and nothing about an ordinary day', () => {
  const { o, asha, bala, manager, clock, says } = office()
  // Monday, 11 AM in India. Asha has opened four students on each of ten days.
  clock.at = Date.UTC(2026, 11, 28, 5, 30)
  const ids = Array.from({ length: 40 }, (_, i) => says('hi', `98100${10000 + i}`).studentId)
  for (const id of ids) o.assign(id, asha.person.id, 't', clock.at, null)
  for (let d = 0; d < 10; d++) {
    for (const id of ids.slice(0, 4)) o.open(asha, id)
    clock.at += day
  }
  assert.deepEqual(unusual(o), [])
  // Then twenty-five on one day, a private number, and six files at night.
  for (const id of ids.slice(0, 25)) o.open(asha, id)
  assert.throws(() => o.send(asha, ids[0]!, 'whatsapp', 'call me on 98222 33445'), refused('private'))
  clock.at += 10 * hour
  for (const id of ids.slice(0, 6)) o.open(asha, id)
  const said = unusual(o)
  assert.deepEqual(
    said.map((u) => u.text),
    [
      'Tried once to send a private number or address to a student. It was stopped.',
      'Opened 25 students in a day. 4 is usual.',
      'Opened 6 students while the office was closed.',
    ],
  )
  assert.ok(said.every((u) => u.name === 'Asha'))
  assert.match(manage.advise(o, manager)[0]!.text, /^Asha: Tried once/)
  assert.ok(!said.some((u) => u.person === bala.person.id))
})

test('the case in short: what is open, what was said, what they wish, and only words from the file', () => {
  const { o, asha, bala, says, give } = office(),
    id = says('What is the total fee for BBA?').studentId
  give(id, asha)
  assert.deepEqual(o.open(asha, id).short!.asked, [{ name: 'Fees', open: true }])
  o.send(asha, id, 'whatsapp', 'It is ₹1,85,000 a year.')
  o.endCall(asha, id, o.call(asha, id).eventId, 'Talked', 'Father is worried about the hostel.', 200)
  says('Is there a hostel for girls?')
  says('do not call me before 6 pm')
  give(id, bala)
  const s = o.open(bala, id)
  assert.equal(s.newHere, true)
  assert.deepEqual(s.short!.asked, [
    { name: 'Fees', open: false },
    { name: 'Hostel', open: true },
  ])
  assert.deepEqual([s.short!.note!.text, s.short!.note!.person], ['Father is worried about the hostel.', 'Asha'])
  assert.equal(s.short!.wish!.text, 'do not call me before 6 pm')
  o.send(bala, id, 'whatsapp', 'Yes, there is.')
  const after = o.open(bala, id)
  assert.equal(after.newHere, false)
  assert.ok(after.short!.asked.every((a) => !a.open))
})

test('the gateway page says what is connected, what came and went, what failed and what it cost', () => {
  const { o, asha, says, give, clock } = office(),
    id = says('hi').studentId,
    row = (c: Channel) => gateway(o).list.find((w) => w.channel === c)!
  give(id, asha)
  o.connected = { whatsapp: 'on', call: 'off' }
  assert.deepEqual([row('whatsapp').state, row('call').state, row('walkin').state], ['on', 'off', 'own'])
  o.send(asha, id, 'whatsapp', 'one')
  o.endCall(asha, id, o.call(asha, id).eventId, 'Talked', '', 130)
  assert.deepEqual([row('whatsapp').came, row('whatsapp').went], [1, 1])
  // 130 seconds are three minutes for the phone company.
  assert.equal(row('call').cost, 3 * o.settings.prices.call)
  assert.equal(row('whatsapp').cost, o.settings.prices.whatsapp)
  // Two days of silence later, WhatsApp costs more.
  clock.at += 2 * day
  o.send(asha, id, 'whatsapp', 'two')
  assert.equal(row('whatsapp').cost, o.settings.prices.whatsapp + o.settings.lateWhatsApp)
  const deliver = o.deliver
  o.deliver = (_, event) => o.notSent(event, 'whatsapp: 401 token expired')
  o.send(asha, id, 'whatsapp', 'three')
  assert.equal(row('whatsapp').trouble, 'whatsapp: 401 token expired')
  o.deliver = deliver
  clock.at += 2 * minute
  o.retry()
  assert.equal(row('whatsapp').trouble, '')
  assert.ok(!JSON.stringify(gateway(o)).includes('Riya'))
})

test('promises and appointments are read out of messages with their time, and nothing else is', () => {
  const now = Date.UTC(2026, 11, 28, 5, 50), // Monday, 11:20 AM in India
    hours = { days: [1, 2, 3, 4, 5, 6], from: 570, to: 1110 },
    read = (text: string, ours: boolean) => {
      const p = planIn(text, ours, now, hours)
      return p
        ? `${p.what} ${new Date(p.at).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit' })}`
        : '-'
    }
  for (const [text, want] of [
    ['Hi Riya, I will call you tomorrow at 11.', 'call Tue 11:00'],
    ['Kal subah call karungi aapko', 'call Tue 10:00'],
    ['मैं शाम को फ़ोन करूँगी।', 'call Mon 18:00'],
    ["We'll share the list on Friday.", 'send Fri 11:00'],
    ['Let me check with the hostel.', 'find Tue 11:00'],
    ['Shall I send you the full fee sheet?', '-'],
    ['The fee is ₹1,85,000 a year.', '-'],
  ])
    assert.equal(read(text!, true), want, text)
  for (const [text, want] of [
    ['please call me tomorrow at 4', 'call Tue 16:00'],
    ['call me after 5 pm', 'call Mon 17:00'],
    ["don't call me before 6 pm", 'call Mon 18:05'],
    ['कल 11 बजे कॉल कीजिए', 'call Tue 11:00'],
    ['hum shanivar ko aa sakte hai kya', 'visit Sat 11:00'],
    ['Can we visit on Sunday morning?', 'visit Sun 10:00'],
    ['when is the last date', '-'],
    ['exam at 10 so cannot talk', '-'],
    ['I got 92 in 12th', '-'],
    ['call me', '-'],
  ])
    assert.equal(read(text!, false), want, text)
})
test('an offer is made once, goes into the plan with its time, and comes up when it is due', () => {
  const { o, asha, bala, says, give, clock } = office()
  clock.at = Date.UTC(2026, 11, 28, 5, 50)
  const id = says('Is there a hostel? Please call me tomorrow at 4').studentId
  give(id, asha)
  const offer = o.open(asha, id).offer!
  assert.deepEqual([offer.what, offer.ours], ['call', false])
  o.settlePlan(asha, id, offer.event, true)
  assert.equal(o.open(asha, id).offer, null)
  assert.equal(o.open(asha, id).nextAt, offer.at)
  clock.at = offer.at + minute
  assert.equal(o.dueNow(asha)!.id, id)
  // What we promise ourselves counts as well. Put aside, it doesn't come back.
  o.next(asha, id, '', null)
  o.send(asha, id, 'whatsapp', 'I will find out and write back tomorrow.')
  const mine = o.open(asha, id).offer!
  assert.deepEqual([mine.what, mine.ours], ['find', true])
  o.settlePlan(asha, id, mine.event, false)
  assert.deepEqual([o.open(asha, id).offer, o.open(asha, id).nextAt], [null, null])
  assert.throws(() => o.settlePlan(bala, id, mine.event, true), refused('notyours'))
})
test('who went quiet comes back on the list with a word about their own question, and nobody who said no', () => {
  const { o, asha, says, give, clock, out } = office(),
    talk = (phone: string, stop = false) => {
      const id = says('Is there a hostel for girls?', phone).studentId
      give(id, asha)
      o.edit(asha, id, { under18: false })
      says('What does it cost?', phone)
      // This one sentence answers both questions, and Asha says so.
      o.send(asha, id, 'whatsapp', 'It is ₹96,000 a year.', 'student', {
        covers: o.open(asha, id).questions.map((q) => q.id),
      })
      if (stop) says('stop', phone)
      return id
    },
    quiet = talk('9810012345'),
    planned = talk('9810012346')
  talk('9810012347', true)
  o.next(asha, planned, 'Call', clock.at + 30 * day)
  assert.equal(manage.queue(o, asha).quiet.count, 0)
  clock.at += 5 * day
  assert.deepEqual(
    manage.queue(o, asha).quiet.list.map((s) => s.id),
    [quiet],
  )
  const s = o.open(asha, quiet)
  assert.match(s.suggestions[0]!.text, /last time you asked about the (hostel|fees)\. Is that clear now/)
  o.send(asha, quiet, 'whatsapp', s.suggestions[0]!.text)
  assert.equal(out.at(-1)!.late, true)
  assert.equal(manage.queue(o, asha).quiet.count, 0)
})
test('the day in words counts what really happened, for the own team only', () => {
  const { o, asha, lead, manager, says, give, clock } = office()
  assert.deepEqual(dayInWords(o, manager, 0).lines, ['Nobody wrote or came on this day.'])
  const id = says('What is the fee?').studentId
  give(id, asha)
  says('Is there a hostel?', '9810012346')
  clock.at += 10 * minute
  o.send(asha, id, 'whatsapp', 'The BBA fee is ₹1,85,000 a year.')
  const day0 = dayInWords(o, manager, 0).lines.join(' ')
  assert.match(
    day0,
    /^2 new students arrived\. 1 had an answer within an hour, one still|^2 new students arrived\. 1 had an answer within an hour, 1 still has none\./,
  )
  assert.match(day0, /Asha wrote or spoke to the most students: 1\./)
  assert.match(day0, /One student is waiting now\./)
  assert.ok(!/Riya|New student 1/.test(day0))
  assert.equal(dayInWords(o, { ...lead, person: { ...lead.person, team_id: 9 } }, 0).lines.length, 1)
})

test('what wins students: the two groups are counted right, chance is named, and few students say nothing', () => {
  // By hand: 50 against 30 of 100 gives z = 2.89, 45 against 35 gives 1.44.
  assert.equal(compare({ n: 100, won: 50 }, { n: 100, won: 30 }), 'clear')
  assert.equal(compare({ n: 100, won: 45 }, { n: 100, won: 35 }), 'chance')
  assert.equal(compare({ n: 19, won: 19 }, { n: 100, won: 0 }), 'few')
  assert.equal(compare({ n: 50, won: 0 }, { n: 50, won: 0 }), 'chance')
  const { o, asha, manager, lead, says, give, clock } = office()
  // Monday, 11 AM. Thirty get an answer after ten minutes, thirty after three hours. Of the first 24 apply, of the others 6.
  clock.at = Date.UTC(2026, 11, 28, 5, 30)
  const from = clock.at,
    ids = Array.from({ length: 60 }, (_, i) => says('What is the fee for BBA?', `98100${10000 + i}`).studentId)
  for (const id of ids) {
    give(id, asha)
    o.edit(asha, id, { under18: false })
  }
  // What the provider takes counts as an answer.
  o.deliver = (_, event) => o.sent(event)
  const answer = o.open(asha, ids[0]!).suggestions.find((s) => s.topic === 'fees')!.text
  clock.at = from + 10 * minute
  for (const id of ids.slice(0, 30)) o.send(asha, id, 'whatsapp', answer)
  // Ten of them write again.
  clock.at += minute
  for (let i = 0; i < 10; i++) says('ok thank you', `98100${10000 + i}`)
  clock.at = from + 3 * hour
  for (const id of ids.slice(30)) o.send(asha, id, 'whatsapp', 'In my own words: BBA costs ₹1,85,000 a year')
  for (const id of [...ids.slice(0, 24), ...ids.slice(30, 36)]) o.move(asha, id, 'Applied')
  // One of them is closed later. It still applied once.
  o.move(asha, ids[0]!, 'Closed', 'Joined another college')
  assert.equal(wins(o, manager).students, 0)
  clock.at = from + 20 * day
  const w = wins(o, manager),
    reply = w.factors.find((f) => f.key === 'reply')!
  assert.deepEqual(
    reply.groups.map((g) => [g.won, g.n]),
    [
      [24, 30],
      [6, 30],
    ],
  )
  assert.deepEqual([reply.verdict, w.best, w.students, w.won], ['clear', 'reply', 60, 30])
  // Nobody visited, so that group is empty and says nothing.
  assert.equal(w.factors.find((f) => f.key === 'visited')!.verdict, 'few')
  const fees = w.answers.find((a) => a.topic === 'fees')!
  assert.deepEqual([fees.n, fees.back, w.answers.length], [30, 10, 1])
  // What was learned changes the work: a new student now carries a clock for half an hour.
  const fresh = says('Is there a hostel?', '9820000001').studentId
  give(fresh, asha)
  const row = () => manage.queue(o, asha).waiting.find((s) => s.id === fresh)!
  assert.equal(row().quickUntil, clock.at + 30 * minute)
  clock.at += 31 * minute
  assert.equal(row().quickUntil, null)
  // Another team sees nothing of it, and no name is in it.
  assert.equal(wins(o, { ...lead, person: { ...lead.person, team_id: 9 } }).students, 0)
  assert.ok(!/Asha|New student/.test(JSON.stringify(w)))
})
