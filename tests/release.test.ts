import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { Refused, unknownDelivery, type Visitor } from '../core/office.ts'
import { planShare, removePerson, savePerson, shareOut, queue, results } from '../core/manage.ts'
import { taken } from '../core/slots.ts'
import { weekOf } from '../core/week.ts'
import { estimate, inText, stillSays } from '../core/estimate.ts'
import { openDb } from '../server/sqlite.ts'
import { prepare } from '../core/db.ts'
import { neverLeft, Post } from '../server/post.ts'
import { specimen } from '../core/specimen.ts'
import { gateway } from '../core/gateway.ts'

/** What the last review before the release found, one test for each repair. Monday, 28 December 2026, 10:00. */
const at = (day: string, time: string) => Date.parse(`${day}T${time}:00+05:30`),
  minute = 60_000,
  tomorrow = at('2026-12-29', '11:15'),
  doc = 'Class 12 marksheet'
const refused = (code: string) => (e: unknown) => e instanceof Refused && e.code === code
function world() {
  const w = makeOffice(),
    o = w.office
  w.clock.at = at('2026-12-28', '10:00')
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager' = 'counsellor'): Visitor => ({
      person: o.person(
        o.addPerson({
          name,
          role,
          team_id: role === 'manager' ? null : 1,
          password: 'long enough 1',
          courses: ['BBA'],
          capacity: 20,
        }),
      )!,
      deviceId: 1,
      address: 'x',
      sessionPrint: '',
    }),
    asha = add('Asha'),
    boss = add('Meera', 'manager'),
    out: { event: number; text: string }[] = []
  o.deliver = (m, event) => {
    out.push({ event, text: m.text })
    o.sent(event, `p${event}`)
  }
  let n = 0
  const file = (text = 'What is the BBA fee?', owner = asha) => {
      const phone = `98100800${10 + n++}`
      const say = (words: string, more: object = {}) => {
        w.clock.at += minute
        return o.receive({
          channel: 'whatsapp',
          kind: 'message',
          from: { phone },
          text: words,
          about: { name: 'Riya S', course: 'BBA', allowed: ['whatsapp', 'email'] },
          ...more,
        })
      }
      const id = say(text).studentId
      o.assign(id, owner.person.id, 'test', w.clock.at, null)
      const send = (words: string, more: object = {}) => {
        w.clock.at += minute
        return o.send(owner, id, 'whatsapp', words, 'student', more).eventId
      }
      const photo = (words = doc) => {
        say(words, { photos: [{ type: 'image/jpeg', data: Buffer.from(specimen, 'base64') }] })
        return o.db.get('SELECT max(id) AS id FROM files WHERE student_id = ?', id)!.id as number
      }
      return {
        id,
        say,
        send,
        photo,
        open: () => o.open(owner, id).questions.map((q) => [q.topic, q.subject].filter(Boolean).join(' ')),
      }
    },
    /** A file that asked for a call, with 11:15 kept free. */
    offer = () => {
      const f = file('Please call me tomorrow at 11 AM'),
        event = o.open(asha, f.id).offer!.event,
        { text } = o.propose(asha, f.id, event, tomorrow)
      return { ...f, event, text, state: () => o.open(asha, f.id).offer?.proposed?.state }
    }
  return { ...w, o, add, asha, boss, out, file, offer }
}

test('1: while the office is on hold after a backup, no student page changes, and afterwards only the newest state goes', () => {
  const { o, boss, asha, clock } = world(),
    shown: [string, number][] = []
  o.show = (chat, s) => shown.push([chat, s.step])
  const form = (chat: string, phone: string) => {
      clock.at += minute
      const { studentId } = o.receive({
        channel: 'webchat',
        kind: 'form',
        from: { chat, phone },
        text: 'Fees?',
        about: { name: chat, allowed: ['webchat'] },
      })
      o.assign(studentId, asha.person.id, 'test', clock.at, null)
      return studentId
    },
    a = form('a.key', '9810081001'),
    b = form('b.key', '9810081002')
  assert.deepEqual(new Set(shown.map((x) => x[1])), new Set([0]))
  shown.length = 0
  o.restored('copy of Sunday')
  for (const s of ['Applied', 'Documents', 'Offer']) o.move(asha, a, s)
  o.move(asha, b, 'Offer')
  assert.equal(o.standingNow(a, 'a.key'), null)
  assert.deepEqual(shown, [])
  // While it is on hold, the manager enters that b has said no.
  o.db.run("UPDATE consents SET allowed = 0 WHERE student_id = ? AND channel = 'webchat'", b)
  o.resume(boss)
  assert.deepEqual(shown, [['a.key', 3]])
  assert.equal(o.standingNow(a, 'somebody.else'), null)
})
test('1: a state that could not be delivered is worked out again before it is tried again', async () => {
  const { o, asha, clock } = world(),
    real = globalThis.fetch,
    timer = globalThis.setTimeout,
    later: (() => void)[] = [],
    bodies: string[] = []
  globalThis.setTimeout = ((f: () => void) => {
    later.push(f)
    return { unref() {} }
  }) as never
  globalThis.fetch = (async (_: string, r: { body: string }) => {
    bodies.push(r.body)
    throw new TypeError('no line')
  }) as never
  try {
    const { p256 } = await import('@noble/curves/nist.js')
    const { x25519 } = await import('@noble/curves/ed25519.js').catch(() => ({ x25519: null }) as never)
    void p256
    new Post(o, {}, 'https://box.example', { sign: '1'.repeat(64) } as never, false)
    const key = x25519 ? Buffer.from(x25519.getPublicKey(new Uint8Array(32).fill(7))).toString('base64') : 'x'
    clock.at += minute
    const { studentId } = o.receive({
      channel: 'webchat',
      kind: 'form',
      from: { chat: `abc.${key}`, phone: '9810081003' },
      text: 'Fees?',
      about: { name: 'A', allowed: ['webchat'] },
    })
    o.assign(studentId, asha.person.id, 'test', clock.at, null)
    await new Promise((r) => setImmediate(r))
    const before = bodies.length
    o.db.run("UPDATE consents SET allowed = 0 WHERE student_id = ? AND channel = 'webchat'", studentId)
    for (const f of later.splice(0)) f()
    await new Promise((r) => setImmediate(r))
    assert.equal(bodies.length, before)
  } finally {
    globalThis.fetch = real
    globalThis.setTimeout = timer
  }
})
test('2: a message that was taken back takes its offer along, and its number is never used again', () => {
  const { o, asha, offer } = world(),
    f = offer(),
    first = f.send(f.text, { hold: 7000 })
  o.takeBack(asha, f.id, first)
  const second = f.send('Can I share our brochure?')
  assert.ok(second > first)
  f.say('Yes')
  assert.notEqual(f.state(), 'agreed')
  assert.throws(() => o.settlePlan(asha, f.id, f.event, true, { how: 'reply', at: tomorrow }), refused('check'))
  // The same offer once more is a new one, also when something came in between.
  f.say('What is the hostel fee?')
  o.propose(asha, f.id, f.event, tomorrow)
  f.send(f.text)
  f.say('Yes')
  assert.equal(f.state(), 'agreed')
  o.settlePlan(asha, f.id, f.event, true, { how: 'reply', at: tomorrow })
  assert.equal(o.open(asha, f.id).nextAt, tomorrow)
})
test('2: an offer that waits for its hour goes out only while it still holds', () => {
  for (const [change, why] of [
    ['holiday', /closed/],
    ['dismiss', /settled/],
    ['replace', /Another time/],
    ['taken', /not free/],
    ['phone', /settled/],
    ['', /^$/],
  ] as const) {
    const w = world(),
      { o, asha, boss, clock, out } = w,
      f = w.offer(),
      event = f.send(f.text, { hold: 10 * minute })
    if (change === 'holiday')
      o.set(boss, { hours: { ...o.settings.hours, off: [{ day: '2026-12-29', name: 'Holiday' }] } })
    if (change === 'dismiss') o.settlePlan(asha, f.id, f.event, false)
    if (change === 'replace') o.propose(asha, f.id, f.event, tomorrow + 30 * minute)
    if (change === 'phone') o.settlePlan(asha, f.id, f.event, true, { how: 'call', at: tomorrow })
    if (change === 'taken')
      o.db.run("UPDATE students SET next_at = ?, next_kind = 'call' WHERE id = ?", tomorrow, w.file('Hello, fees?').id)
    clock.at += 11 * minute
    o.retry()
    assert.equal(out.length, change ? 0 : 1, change)
    if (change) {
      const e = o.db.get(
        'SELECT e.status, b.problem FROM events e JOIN outbox b ON b.event_id = e.id WHERE e.id = ?',
        event,
      )!
      assert.equal(e.status, 'stopped', change)
      assert.match(e.problem as string, why)
    }
  }
})
test('2: a no frees the hour at once, a new request keeps its kind, and an old window decides nothing', () => {
  const { o, asha, offer } = world(),
    f = offer()
  f.send(f.text)
  assert.ok(taken(o, asha.person.id, tomorrow, -1))
  f.say('No')
  assert.ok(!taken(o, asha.person.id, tomorrow, -1))
  // "Actually it is fine" is looked at again, against the calendar.
  f.say('Actually 11:15 is fine')
  assert.equal(f.state(), 'agreed')
  o.settlePlan(asha, f.id, f.event, true, { how: 'reply', at: tomorrow })

  const w = world(),
    g = w.offer(),
    visit = g.say('Can I visit the campus tomorrow at 3 PM?').eventId
  w.o.propose(w.asha, g.id, visit, tomorrow + 4 * 60 * minute)
  assert.deepEqual(
    { ...w.o.db.get('SELECT kind, event_id FROM proposals WHERE student_id = ?', g.id)! },
    { kind: 'visit', event_id: visit },
  )
  assert.throws(() => w.o.settlePlan(w.asha, g.id, g.event, false), refused('newer'))
  assert.ok(w.o.db.get('SELECT 1 FROM proposals WHERE student_id = ?', g.id))
})
test('2: an office from before learns to free an hour', () => {
  const db = openDb(':memory:')
  prepare(db)
  db.run('DROP TABLE proposals')
  db.run(
    'CREATE TABLE proposals (student_id INTEGER PRIMARY KEY, event_id INTEGER, kind TEXT NOT NULL, wish INTEGER NOT NULL, at INTEGER NOT NULL, made_at INTEGER NOT NULL, out_event INTEGER)',
  )
  db.run("INSERT INTO proposals VALUES (1, 2, 'call', 3, 4, 5, 6)")
  prepare(db)
  assert.deepEqual({ ...db.get('SELECT freed, at FROM proposals')! }, { freed: 0, at: 4 })
})
test('3: only what certainly never left is tried again', () => {
  const error = (name: string, more: object = {}) =>
    Object.assign(name === 'TypeError' ? new TypeError('fetch failed') : new Error('x'), { name, ...more })
  for (const [e, never] of [
    [error('TimeoutError'), false],
    [error('TypeError'), false],
    [error('TypeError', { cause: { code: 'ECONNRESET' } }), false],
    [error('TypeError', { cause: { code: 'UND_ERR_SOCKET' } }), false],
    [error('TypeError', { cause: { code: 'ECONNREFUSED' } }), true],
    [error('TypeError', { cause: { code: 'ENOTFOUND' } }), true],
    [error('Error', { code: 'EAUTH', command: 'AUTH PLAIN' }), true],
    [error('Error', { code: 'ECONNECTION', command: 'CONN' }), true],
    [error('Error', { code: 'ESOCKET', command: 'DATA' }), false],
    [error('Error', { code: 'ESOCKET' }), false],
    [new Error('whatsapp: 400 (#131047) Re-engagement message'), true],
  ] as const)
    assert.equal(neverLeft(e as Error), never, JSON.stringify(e))
})
test('3: a lost or unreadable receipt is never followed by a second message, and never counts as an answer', async () => {
  const real = globalThis.fetch
  for (const [what, answer, calls, status] of [
    [
      'line lost',
      () => {
        throw new TypeError('fetch failed')
      },
      1,
      'failed',
    ],
    ['no receipt', () => new Response('welcome', { status: 200 }), 1, 'failed'],
    ['gateway gave up', () => new Response('<html>', { status: 502 }), 1, 'failed'],
    ['refused', () => Response.json({ error: { message: 'no' } }, { status: 400 }), 2, 'retry'],
    ['busy', () => new Response('', { status: 503 }), 2, 'retry'],
    ['taken', () => Response.json({ messages: [{ id: 'wamid.1' }] }), 1, 'sent'],
  ] as const) {
    const { o, clock, file } = world(),
      f = file()
    let n = 0
    globalThis.fetch = (async () => {
      n++
      return answer()
    }) as never
    try {
      new Post(
        o,
        { whatsapp: { token: 't', phoneId: '1', template: 'x', language: 'en' } } as never,
        '',
        {} as never,
        false,
      )
      const event = f.send('The BBA fee is ₹1,85,000 a year.')
      for (let i = 0; i < 3; i++) {
        await new Promise((r) => setTimeout(r, 2))
        if (i === 1) {
          clock.at += 2 * minute
          o.retry()
        }
      }
      const e = o.db.get(
        'SELECT e.status, b.problem FROM events e JOIN outbox b ON b.event_id = e.id WHERE e.id = ?',
        event,
      )!
      assert.deepEqual([n, e.status], [calls, status], what)
      if (status === 'failed') assert.equal(e.problem, unknownDelivery)
      assert.deepEqual(f.open(), status === 'sent' ? [] : status === 'retry' ? f.open() : ['fees BBA'], what)
    } finally {
      globalThis.fetch = real
    }
  }
})
test('3: a delivery that is reported after a failure closes what it answered, and nothing that is newer', () => {
  const { o, asha, file } = world(),
    status = (event: number, s: 'failed' | 'delivered') =>
      o.status({ channel: 'whatsapp', providerId: `p${event}`, status: s }),
    waits = (id: number) => queue(o, asha).waiting.some((s) => s.id === id)
  const a = file(),
    e = a.send('The BBA fee is ₹1,85,000 a year.')
  status(e, 'failed')
  assert.deepEqual([a.open(), waits(a.id)], [['fees BBA'], true])
  assert.equal(o.db.get('SELECT first_reply_at FROM students WHERE id = ?', a.id)!.first_reply_at, null)
  status(e, 'delivered')
  assert.deepEqual([a.open(), waits(a.id)], [[], false])
  assert.ok(o.db.get('SELECT first_reply_at FROM students WHERE id = ?', a.id)!.first_reply_at)
  // The same news twice changes nothing.
  status(e, 'delivered')
  assert.deepEqual([a.open(), waits(a.id)], [[], false])
  // With a new question in between, that one stays open.
  const b = file(),
    g = b.send('The BBA fee is ₹1,85,000 a year.')
  status(g, 'failed')
  b.say('Is there a hostel?')
  status(g, 'delivered')
  assert.deepEqual([b.open(), waits(b.id)], [['hostel'], true])
})
test('4: an estimate counts as approved only while each amount stands beside its own name, and the year is the same', () => {
  const { o, clock } = world()
  for (const hindi of [false, true]) {
    const e = estimate(o.fees(), 'BBA', true, clock.at)
    if ('why' in e) throw new Error(e.why)
    const text = inText(e, 'Riya', hindi)
    assert.ok(stillSays(text, e))
    const swapped = text.replace('₹1,85,000', '§').replace('₹96,000', '₹1,85,000').replace('§', '₹96,000')
    assert.ok(!stillSays(swapped, e), swapped)
    for (const year of ['2028–29', '2028-2029', '2028/29', '2028 – 29'])
      assert.ok(!stillSays(text.replace(e.year, year), e), year)
    for (const year of ['2027–28', '2027-2028']) assert.ok(stillSays(text.replace(e.year, year), e), year)
    assert.ok(!stillSays(text.replace('₹2,81,000', '₹2,80,000'), e))
  }
  // Said in one's own words, it still counts.
  const e = estimate(o.fees(), 'BBA', true, clock.at)
  assert.ok(
    !('why' in e) &&
      stillSays(
        'For BBA in 2027-28, tuition is ₹1,85,000 and a shared room with meals ₹96,000. Together ₹2,81,000.',
        e,
      ),
  )
})
test('5: whoever comes back has somebody who works here, and what was open waits again', () => {
  const { o, add, asha, boss, out, file } = world(),
    a = file()
  o.move(asha, a.id, 'Closed', 'Contact later')
  assert.equal(queue(o, asha).waiting.length, 0)
  o.move(asha, a.id, 'Contacted')
  assert.ok(queue(o, asha).waiting.some((s) => s.id === a.id))
  // The one who had the file has left meanwhile.
  o.move(asha, a.id, 'Closed', 'Contact later')
  const bala = add('Bala')
  removePerson(o, boss, asha.person.id)
  o.move(boss, a.id, 'Contacted')
  assert.equal(o.db.get('SELECT owner_id FROM students WHERE id = ?', a.id)!.owner_id, bala.person.id)
  assert.equal(out.length, 0)
})
test('5: a counsellor who becomes a lead hands on their students, and nobody is reported as moved who wasn’t', () => {
  const { o, add, asha, boss, file } = world(),
    ids = [file().id, file().id],
    form = {
      id: asha.person.id,
      name: 'Asha',
      role: 'lead' as const,
      team: 1,
      languages: ['English'],
      courses: ['BBA'],
      capacity: 5,
    }
  assert.deepEqual(savePerson(o, boss, form), { id: asha.person.id, moved: 0, left: 2 })
  assert.ok(ids.every((id) => o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id === null))
  const bala = add('Bala')
  o.giveWaiting()
  assert.ok(ids.every((id) => o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id === bala.person.id))
  assert.deepEqual(removePerson(o, boss, bala.person.id), { moved: 0, left: 2 })
})
test('6: an appointment goes to a colleague who has that hour free, also in the preview', () => {
  for (const apart of [0, 14, 15]) {
    const w = world(),
      { o, asha, boss } = w,
      bala = w.add('Bala'),
      slot = at('2026-12-28', '15:00'),
      mine = w.file().id,
      theirs = w.file('Fees?', bala).id,
      reva = w.add('Reva')
    // By the shortest list alone, Bala would come first.
    for (let i = 0; i < 3; i++) w.file('Fees?', reva)
    o.db.run("UPDATE students SET next_at = ?, next_kind = 'visit' WHERE id = ?", slot, mine)
    o.db.run("UPDATE students SET next_at = ?, next_kind = 'call' WHERE id = ?", slot + apart * minute, theirs)
    const [plan] = planShare(o, boss, asha.person.id)
    shareOut(o, boss, asha.person.id)
    const got = o.db.get('SELECT owner_id FROM students WHERE id = ?', mine)!.owner_id
    assert.equal(plan!.to!.id, got)
    assert.equal(got, apart < 15 ? reva.person.id : bala.person.id, `${apart} minutes apart`)
    assert.equal(o.open(boss, mine).clash, null)
  }
})
test('6: two visits at the same hour go to two people, and where nobody is free the reason says so', () => {
  const w = world(),
    { o, asha, boss } = w,
    slot = at('2026-12-28', '15:00'),
    mine = [w.file().id, w.file().id, w.file().id],
    others = [w.add('Bala'), w.add('Reva')]
  for (const id of mine) o.db.run("UPDATE students SET next_at = ?, next_kind = 'visit' WHERE id = ?", slot, id)
  const plan = planShare(o, boss, asha.person.id)
  assert.deepEqual(new Set(plan.slice(0, 2).map((p) => p.to!.id)), new Set(others.map((p) => p.person.id)))
  assert.deepEqual(
    plan.map((p) => /another appointment at that time/.test(p.why)),
    [false, false, true],
  )
  shareOut(o, boss, asha.person.id)
  assert.deepEqual(
    mine.map((id) => o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id),
    plan.map((p) => p.to!.id),
  )
})
test('6: a holiday that is entered later shows which appointments fall into it, and takes none away', () => {
  const { o, asha, boss, file } = world(),
    { id } = file()
  o.next(asha, id, 'Call Riya', tomorrow, 'call')
  assert.equal(o.open(asha, id).clash, null)
  o.set(boss, { hours: { ...o.settings.hours, off: [{ day: '2026-12-29', name: 'Holiday' }] } })
  const { clash, nextAt } = o.open(asha, id)
  assert.ok(clash!.closed && clash!.free.length && nextAt === tomorrow)
  assert.ok(weekOf(o, asha).days[1]!.list[0]!.closed)
})
test('the week says how far an offer is, and keeps a visit a visit', () => {
  const { o, asha, offer } = world(),
    f = offer(),
    look = () => weekOf(o, asha).days[1]!.list.map((x) => [x.what, x.asked, x.state])
  assert.deepEqual(look(), [])
  f.send(f.text)
  assert.deepEqual(look(), [['call', true, 'offered']])
  f.say('Yes')
  assert.deepEqual(look(), [['call', true, 'agreed']])
  f.say('Sorry, no')
  assert.deepEqual(look(), [])
  const v = f.say('Can I visit the campus tomorrow at 3 PM?').eventId
  f.send(o.propose(asha, f.id, v, tomorrow + 4 * 60 * minute).text)
  assert.deepEqual(look(), [['visit', true, 'offered']])
  assert.equal(weekOf(o, asha).visits, 0)
})
test('8: the price of a WhatsApp message follows the same clock as its way, for each receiver', () => {
  for (const [wait, late] of [
    [1439, 0],
    [1440, 1],
    [1441, 1],
  ] as const) {
    const { o, asha, clock, file } = world(),
      f = file(),
      e = o.db.get('SELECT max(at) AS at FROM events WHERE student_id = ? AND direction = ?', f.id, 'in')!.at as number
    clock.at = e + wait * minute
    assert.equal(o.isLate(f.id, 'student'), Boolean(late))
    o.send(asha, f.id, 'whatsapp', 'Hello')
    const { cost } = gateway(o).list.find((c) => c.channel === 'whatsapp')!
    assert.equal((cost ?? 0) > 0.5, Boolean(late), `${wait} minutes: ${cost}`)
  }
})
test('8: attempts that were stopped are no traffic', () => {
  const { o, asha, boss, file } = world(),
    f = file()
  f.send('Hello', { hold: 10 * minute })
  o.move(asha, f.id, 'Closed', 'Contact later')
  assert.equal(
    (results(o, boss, { days: 30 }).byChannel as { channel: string; n: number }[]).find(
      (c) => c.channel === 'whatsapp',
    )!.n,
    1,
  )
})
test('9: a yes answers a yes-or-no question, and no question about a sum or a day', () => {
  for (const [question, reply, left] of [
    ['How much is the annual BBA fee?', 'Yes.', ['fees BBA']],
    ['फ़ीस कितनी है?', 'जी हाँ।', ['fees']],
    ['What is the last date to apply?', 'Yes, I received your message.', ['deadline']],
    ['Admission ki last date kya hai?', 'Haan ji', ['deadline']],
    ['What is the last date for applications?', 'Our campus tour is on 12 June.', ['deadline']],
    ['Is there a hostel for girls?', 'You can get a 40% scholarship.', ['hostel']],
    ['What is the BBA course fee?', 'You need 50% in Class 12.', ['fees BBA']],
    ['How much is the tuition fee?', 'A shared room costs ₹96,000 a year.', ['fees']],
    ['How much does a hostel room cost?', 'Yes, we have a hostel for girls.', ['hostel']],
    [
      'What are the fees for BCA and MBA?',
      'The BCA fee is ₹3,90,000 and the MBA fee is ₹1,60,000.',
      ['fees BCA', 'fees MBA'],
    ],
    ['What are the fees for BCA? Am I eligible for MBA?', 'The BCA fee is ₹1,60,000 a year.', ['eligibility MBA']],
    // And what does answer.
    ['Is there a hostel for girls?', 'Yes.', []],
    ['Hostel hai kya?', 'Haan', []],
    ['How much is the annual BBA fee?', 'It is 1.85 lakh.', []],
    ['What is the last date?', '31 January.', []],
    ['How much does a hostel room cost?', '₹96,000 with meals.', []],
    ['What is the last date?', 'Hi Riya, 31 January.', []],
    ['How much is the BBA fee?', '₹1,85,000', []],
    ['Is there a scholarship?', 'Up to 40%.', []],
    ['What are the fees for BCA and MBA?', 'BCA is ₹1,60,000 and MBA is ₹3,90,000.', []],
    ['What are the fees for BCA and MBA?', '₹1,60,000 for BCA and ₹3,90,000 for MBA.', []],
    ['Can I pay the fee in parts?', 'Yes, in two parts, July and December.', []],
  ] as const) {
    const { file } = world(),
      f = file(question)
    f.send(reply)
    assert.deepEqual(f.open(), left, `${question} → ${reply}`)
  }
})
test('10: a decision about a document belongs to the photo that was seen', () => {
  const { o, asha, file } = world(),
    f = file(),
    state = () => o.paperStates(f.id).find((p) => p.kind === doc)!,
    first = f.photo()
  o.paper(asha, f.id, doc, first, true)
  const second = f.photo()
  // The accepted one stays accepted, and the newer one asks to be looked at.
  assert.deepEqual([state().state, state().photo, state().newest, state().needsReview], ['done', first, second, true])
  o.paper(asha, f.id, doc, second, true)
  assert.equal(state().needsReview, false)
  assert.throws(() => o.paper(asha, f.id, doc, null, false, first), refused('newer'))
  assert.equal(state().done, true)
  o.paper(asha, f.id, doc, null, false, second)
  assert.equal(state().done, false)
})
test('10: a receipt is no marksheet', () => {
  for (const [words, answers] of [
    ['Receipt for my registration payment', false],
    ['रसीद', false],
    ['Sent a photo', true],
    ['Here it is, sir', true],
  ] as const) {
    const { o, asha, file } = world(),
      f = file(),
      first = f.photo()
    o.paperAgain(asha, f.id, doc, 'glare', first)
    f.photo(words)
    const p = o.paperStates(f.id).find((x) => x.kind === doc)!
    assert.deepEqual([p.state, p.reason], answers ? ['review', null] : ['again', 'glare'], words)
  }
})
test('10: joining two files keeps the newest photo of each document, says what differs, and looks again if something changed', () => {
  for (const end of ['again', 'review'] as const) {
    const { o, asha, file } = world(),
      a = file(),
      b = file(),
      x = a.photo()
    o.paper(asha, a.id, doc, x, true)
    const y = b.photo()
    if (end === 'again') o.paperAgain(asha, b.id, doc, 'cut', y)
    assert.match(
      o.joinPreview(asha, a.id, b.id).say.join(' '),
      /Class 12 marksheet: in order in S-\d+, (?:asked for again|not looked at yet) in S-\d+/,
    )
    b.photo()
    assert.throws(() => o.merge(asha, a.id, b.id), refused('newer'))
    o.joinPreview(asha, a.id, b.id)
    o.merge(asha, a.id, b.id)
    const p = o.paperStates(a.id).find((q) => q.kind === doc)!
    assert.deepEqual([p.done, p.photo, p.needsReview, o.open(asha, a.id).photos.length], [true, x, true, 3])
  }
})
test('whoever starts without all documents is pointed out, and nobody is held up', () => {
  const { o, asha, file } = world(),
    f = file()
  assert.deepEqual(o.move(asha, f.id, 'Enrolled'), { missing: 4 })
  assert.equal(o.open(asha, f.id).stage, 'Enrolled')
})
test('a question that was marked as answered by mistake can be opened again, by the same person and for an hour', () => {
  const { o, add, asha, clock, file } = world(),
    f = file(),
    q = o.open(asha, f.id).questions[0]!.id,
    since = o.open(asha, f.id).waitingSince
  o.settleQuestion(asha, f.id, q)
  assert.deepEqual([f.open(), o.open(asha, f.id).waitingSince], [[], null])
  assert.throws(() => o.unsettleQuestion(add('Bala'), f.id, q))
  o.unsettleQuestion(asha, f.id, q)
  assert.deepEqual([f.open(), o.open(asha, f.id).waitingSince], [['fees BBA'], since])
  o.settleQuestion(asha, f.id, q)
  clock.at += 61 * minute
  assert.throws(() => o.unsettleQuestion(asha, f.id, q), refused('question'))
  // What a message has answered isn't opened by this.
  const g = file()
  const h = o.open(asha, g.id).questions[0]!.id
  g.send('The BBA fee is ₹1,85,000 a year.')
  assert.throws(() => o.unsettleQuestion(asha, g.id, h), refused('question'))
})
