import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeOffice } from './helpers.ts'
import { Office, Refused, day, hour, minute, unknownDelivery, type Visitor } from '../core/office.ts'
import * as manage from '../core/manage.ts'
import { seed } from '../core/seed.ts'
import * as law from '../core/law.ts'
import { gateway } from '../core/gateway.ts'
import { standingOf } from '../core/standing.ts'
import { endOf, estimate, figure, inText, type Estimate } from '../core/estimate.ts'
import { published, seatCost } from '../core/seatcost.ts'
import { readers } from '../core/channels/index.ts'
import { random } from '../core/crypto.ts'
import { backUp, restore } from '../server/backup.ts'
import { openDb } from '../server/sqlite.ts'
import type { Channel, Envelope, Outgoing } from '../core/types.ts'

/** The last review of version 43886a9: what it proved wrong, and the behaviour that is right. */
function office(at = '2026-12-28T10:00:00+05:30') {
  const w = makeOffice(),
    o = w.office,
    out: (Outgoing & { event: number })[] = []
  w.clock.at = Date.parse(at)
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager'): Visitor => ({
    person: o.person(
      o.addPerson({ name, role, team_id: role === 'manager' ? null : 1, password: 'correct horse', courses: ['BBA'] }),
    )!,
    deviceId: 1,
    address: '192.168.1.2',
    sessionPrint: '',
  })
  const asha = add('Asha', 'counsellor'),
    lead = add('Rohit', 'lead'),
    manager = add('Meera', 'manager')
  o.deliver = (x, event) => {
    out.push({ ...x, event })
    o.sent(event, `p${event}`)
  }
  const says = (text: string, phone = '9810012345', more: Partial<Envelope> = {}) => {
      w.clock.at += minute
      return o.receive({
        channel: 'whatsapp',
        kind: 'message',
        from: { phone },
        text,
        about: { name: 'Riya S', course: 'BBA' },
        ...more,
      })
    },
    student = (text: string, phone = '9810012345') => {
      const id = says(text, phone).studentId
      o.assign(id, asha.person.id, 'test', w.clock.at, null)
      return id
    },
    open = (id: number) => o.open(asha, id).questions,
    waits = (id: number) => Boolean(w.db.get('SELECT waiting_since AS at FROM students WHERE id = ?', id)!.at)
  return { ...w, o, out, asha, lead, manager, says, student, open, waits }
}
const refused = (code: string) => (e: unknown) => e instanceof Refused && e.code === code
const eleven = Date.parse('2026-12-29T11:00:00+05:30')

test('01: a screen code that chance picks twice keeps its first owner, and the second screen gets another', () => {
  const w = office(),
    run = w.db.run
  let taken = ''
  w.db.run = (sql: string, ...args: any[]) => {
    if (!taken && /INSERT INTO screen_codes/.test(sql)) {
      taken = args[0]
      run.call(
        w.db,
        'INSERT INTO screen_codes (code, person_id, device_id, from_at) VALUES (?,?,?,?)',
        taken,
        99,
        98,
        1,
      )
    }
    return run.call(w.db, sql, ...args)
  }
  const code = w.o.screenCode(w.asha)
  assert.notEqual(code, taken)
  assert.equal(w.db.get('SELECT person_id AS p FROM screen_codes WHERE code = ?', taken)!.p, 99)
  assert.equal(w.db.get('SELECT person_id AS p FROM screen_codes WHERE code = ?', code)!.p, w.asha.person.id)
  assert.equal(w.o.screenCode(w.asha), code)
  assert.notEqual(w.o.screenCode({ ...w.asha, deviceId: 2 }), code)
  w.clock.at += 5 * minute
  assert.notEqual(w.o.screenCode(w.asha), code)
  // Any other fault of the database is not swallowed.
  w.clock.at += 5 * minute
  w.db.run = (sql: string, ...args: any[]) => {
    if (/INSERT INTO screen_codes/.test(sql)) throw new Error('disk full')
    return run.call(w.db, sql, ...args)
  }
  assert.throws(() => w.o.screenCode(w.asha), /disk full/)
})
test('01: without a code nothing is shown', () => {
  const w = office(),
    id = w.student('hi'),
    run = w.db.run
  w.clock.at += 10 * minute
  w.db.run = (sql: string, ...args: any[]) =>
    (/INSERT INTO screen_codes/.test(sql) ? undefined : run.call(w.db, sql, ...args)) as any
  assert.throws(() => w.o.open(w.asha, id), refused('code'))
})

test('02: whoever is named beside a file, compared with it or shown in a reminder is in the report, for each computer', () => {
  const w = office(),
    a = w.student('Course fees?'),
    b = w.student('Hostel fees?', '9810012346')
  w.clock.at += minute
  const from = w.clock.at,
    of = (more: object = {}) => law.breach(w.o, w.manager, { from, to: w.clock.at + 1, ...more })
  const twin = w.o.open(w.asha, a).twins
  // Only what the question needs.
  assert.deepEqual(twin, [{ id: b, ref: twin[0]!.ref, name: 'Riya S' }])
  assert.deepEqual([of().opened, of().listed], [1, 1])
  w.o.joinPreview(w.asha, a, b)
  assert.deepEqual([of().opened, of().listed], [2, 0])
  w.o.next(w.asha, a, 'Check the file', w.clock.at + minute)
  w.clock.at += 2 * minute
  for (const deviceId of [1, 1, 2, 2]) assert.ok(w.o.dueNow({ ...w.asha, deviceId }))
  assert.equal(w.db.get("SELECT count(*) AS n FROM log WHERE action = 'saw name'")!.n, 2)
  assert.equal(of({ device: 2 }).students, 1)
})
test('02: comparing counts towards the limit of an hour, and a list without its proof is admitted in the report', () => {
  const w = office()
  w.o.settings.opensPerHour = { counsellor: 1, lead: 9, manager: 9 }
  const a = w.student('hi'),
    b = w.student('hi', '9810012346')
  assert.throws(() => w.o.joinPreview(w.asha, a, b), refused('limit'))
  w.clock.at += 2 * hour
  const from = w.clock.at
  w.clock.at += minute
  manage.queue(w.o, w.asha)
  const of = () => law.breach(w.o, w.manager, { from, to: w.clock.at + 1 })
  assert.deepEqual([of().listed, of().damaged], [2, 0])
  w.db.run("UPDATE listed SET ids = 'not a list'")
  assert.equal(of().damaged, 1)
  w.db.run('DELETE FROM listed')
  assert.equal(of().damaged, 1)
  assert.throws(() => law.breach(w.o, w.manager, { from, to: from - 1 }), refused('time'))
})

test('03: “in 15 minutes” moves the reminder and never the appointment', () => {
  const w = office(),
    a = w.student('hi'),
    b = w.student('hi', '9810012346'),
    at = w.clock.at + 10 * minute
  w.o.next(w.asha, a, 'Call A', at, 'call')
  w.o.next(w.asha, b, 'Call B', at + 15 * minute, 'call')
  w.clock.at = at
  assert.deepEqual([w.o.dueNow(w.asha)!.id, w.o.dueNow(w.asha)!.at], [a, at])
  w.o.notYet(w.asha, a)
  assert.equal(w.o.dueNow(w.asha), null)
  assert.deepEqual(
    w.db.all("SELECT next_at AS at FROM students WHERE next_kind = 'call' ORDER BY id").map((s) => s.at),
    [at, at + 15 * minute],
  )
  w.clock.at = at + 15 * minute
  const due = w.o.dueNow(w.asha)!
  assert.deepEqual([due.more, w.db.get('SELECT next_at AS at FROM students WHERE id = ?', a)!.at], [1, at])
  // A new plan rings at its own time.
  w.o.next(w.asha, a, 'Call A again', at + 2 * hour, 'call')
  assert.equal(w.db.get('SELECT remind_at AS at FROM students WHERE id = ?', a)!.at, null)
})
test('03: a yes counts only as an answer to the offer that went out, and the last clear word wins', () => {
  const run = (replies: [string, Channel?][], sent = true) => {
    const w = office(),
      id = w.student('Please call me tomorrow at 11 AM'),
      o = w.o.open(w.asha, id).offer!,
      { text } = w.o.propose(w.asha, id, o.event, eleven + 15 * minute)
    if (sent) w.o.send(w.asha, id, 'whatsapp', text)
    w.o.addContact(id, 'email', 'riya@example.com', 'student', w.clock.at, true, true)
    for (const [text, channel] of replies)
      w.says(text, undefined, channel ? { channel, from: { email: 'riya@example.com' } } : {})
    return { ...w, id, event: o.event, state: w.o.open(w.asha, id).offer!.proposed!.state }
  }
  assert.equal(run([['Yes']], false).state, 'draft')
  assert.equal(run([]).state, 'offered')
  assert.equal(run([['Yes']]).state, 'agreed')
  assert.equal(run([['haan theek hai']]).state, 'agreed')
  assert.equal(run([['11:15 is fine']]).state, 'agreed')
  assert.equal(run([['Yes'], ['Actually I cannot make that time. Please cancel.']]).state, 'declined')
  assert.equal(run([['No'], ['ok yes']]).state, 'agreed')
  assert.equal(run([['Can we do 4 pm on Thursday?']]).state, 'check')
  assert.equal(run([['Yes', 'email']]).state, 'check')
  assert.equal(run([['Yes'], ['What is the hostel fee?']]).state, 'agreed')
  const no = run([['Yes'], ['Please cancel']])
  assert.throws(() => no.o.settlePlan(no.asha, no.id, no.event, true, { how: 'reply' }), refused('check'))
  assert.equal(standingOf(no.o, no.id)!.appointment, null)
  // Somebody phoned: who heard the yes, and when, is written down.
  no.o.settlePlan(no.asha, no.id, no.event, true, { how: 'call' })
  assert.match(no.o.open(no.asha, no.id).events.at(-1)!.text, /^Agreed on the phone: 11:15 AM on Tuesday/)
  assert.equal(no.o.open(no.asha, no.id).events.at(-1)!.person, 'Asha')
})
test('03: an old window can’t take a newer offer, an unsent one frees its time soon, and a call ends before the office does', () => {
  const w = office(),
    a = w.student('Please call me tomorrow at 11 AM'),
    b = w.student('hi', '9810012346'),
    event = w.o.open(w.asha, a).offer!.event
  w.o.propose(w.asha, a, event, eleven + 15 * minute)
  w.o.propose(w.asha, a, event, eleven + 30 * minute)
  assert.throws(
    () => w.o.settlePlan(w.asha, a, event, true, { how: 'call', at: eleven + 15 * minute }),
    refused('newer'),
  )
  assert.throws(() => w.o.next(w.asha, b, 'Call', eleven + 30 * minute, 'call'), refused('busy'))
  w.clock.at += 11 * minute
  assert.equal(w.o.open(w.asha, a).offer!.proposed!.state, 'lapsed')
  w.o.next(w.asha, b, 'Call', eleven + 30 * minute, 'call')
  // The office closes at half past six: a quarter of an hour from 6:20 doesn't fit.
  const late = Date.parse('2026-12-29T18:20:00+05:30')
  assert.throws(() => w.o.next(w.asha, b, 'Call', late, 'call'), refused('closed'))
  w.o.next(w.asha, b, 'Call', late - 5 * minute, 'call')
  w.o.next(w.asha, b, 'Look at the file', late)
})

test('04: “I will check” answers nothing, one word about something else answers nothing, and a parent’s message answers nothing', () => {
  for (const text of [
    'I will check and get back to you.',
    'I will check the fee and write to you.',
    'We are open on Saturday.',
    'Thank you for writing to us.',
    'मैं पता करके बताऊँगी।',
  ]) {
    const w = office(),
      id = w.student('Course fees?')
    w.says('What is the BBA fee?')
    w.o.send(w.asha, id, 'whatsapp', text)
    assert.deepEqual([w.open(id).length, w.waits(id)], [2, true], text)
    // Somebody did write, so it is a first answer all the same.
    assert.ok(w.db.get('SELECT first_reply_at AS at FROM students WHERE id = ?', id)!.at)
  }
  for (const text of ['₹1,85,000 a year', 'BBA costs 185000', 'The fee for BBA is 1.85 lakh a year.']) {
    const w = office(),
      id = w.student('Course fees?')
    w.o.send(w.asha, id, 'whatsapp', text)
    assert.deepEqual([w.open(id).length, w.waits(id)], [0, false], text)
  }
})
test('04: an answer on its way is neither open nor settled until a provider has taken it', () => {
  const w = office(),
    id = w.student('Course fees?'),
    since = w.db.get('SELECT waiting_since AS at FROM students WHERE id = ?', id)!.at,
    held = w.o.send(w.asha, id, 'whatsapp', 'Tuition is ₹1,85,000.', 'student', { hold: hour }).eventId
  assert.deepEqual(
    w.open(id).map((q) => q.pending),
    [true],
  )
  assert.deepEqual([w.out.length, w.waits(id)], [0, false])
  w.o.takeBack(w.asha, id, held)
  assert.deepEqual(
    [w.open(id)[0]!.pending, w.db.get('SELECT waiting_since AS at FROM students WHERE id = ?', id)!.at],
    [false, since],
  )
  w.o.send(w.asha, id, 'whatsapp', 'Tuition is ₹1,85,000.', 'student', { hold: hour })
  w.clock.at += hour
  w.o.retry()
  assert.deepEqual([w.out.length, w.open(id).length], [1, 0])
  // It fails after all: the question is as old as it was.
  w.o.status({ channel: 'whatsapp', providerId: `p${w.out[0]!.event}`, status: 'failed' })
  assert.equal(w.db.get('SELECT waiting_since AS at FROM students WHERE id = ?', id)!.at, since)
})
test('04: ticks changed by hand count, and everything else is read from the words that are really sent', () => {
  const w = office(),
    id = w.student('Course fees?')
  w.says('Is there a hostel?')
  w.says('What is the last date?')
  const of = (topic: string) => w.open(id).find((q) => q.topic === topic)!.id
  // The hostel was taken out by hand. The words changed after the screen had last asked about them.
  w.o.send(w.asha, id, 'whatsapp', 'BBA costs ₹1,85,000 a year, and yes, there is a hostel.', 'student', {
    choice: { yes: [], no: [of('hostel')] },
  })
  assert.deepEqual(
    w.open(id).map((q) => q.topic),
    ['hostel', 'deadline'],
  )
})

test('05: a waiting message with a cost is stopped by any change: year, items, comparison, last day', () => {
  const change: Record<string, (w: ReturnType<typeof office>) => object> = {
    year: () => ({ feeYear: '2028-29' }),
    items: (w) => ({
      room: '₹86,000',
      courses: w.o.settings.courses.map((c) => (c.name === 'BBA' ? { ...c, fee: '₹1,95,000' } : c)),
    }),
    comparison: (w) => ({
      courses: w.o.settings.courses.map((c) => (c.name === 'BCA' ? { ...c, fee: '₹1,70,000' } : c)),
    }),
    day: () => ({ feesUntil: '2026-12-28' }),
    nothing: () => ({ lastDate: '15 February' }),
  }
  for (const [what, to] of Object.entries(change))
    for (const told of [true, false]) {
      const w = office(),
        id = w.student('What is the BBA fee?'),
        of = (c: string) => estimate(w.o.fees(), c, true, w.clock.at) as Estimate,
        text = inText(of('BBA'), 'Riya', what === 'year', of('BCA'))
      const { eventId } = w.o.send(w.asha, id, 'whatsapp', text, 'student', {
        // Even if the screen forgets to say that another course was compared, the office finds it in the words.
        estimate: { course: 'BBA', room: true, total: 281000, ...(told ? { other: 'BCA' } : {}) },
        hold: 16 * hour,
      })
      const kept = w.o.open(w.asha, id).events.find((e) => e.id === eventId)!.extra.estimate
      assert.deepEqual([kept.other, kept.otherLines[0].amount], ['BCA', 160000])
      w.o.set(w.manager, to(w))
      w.clock.at += 16 * hour
      w.o.retry()
      assert.equal(w.out.length, what === 'nothing' ? 1 : 0, `${what}, ${told}`)
    }
})
test('05: fees that no longer hold are said nowhere: not in an answer, not by SMS, not in the reply by itself', () => {
  const w = office(),
    id = w.student('What is the BBA fee?'),
    answer = () => w.o.open(w.asha, id).suggestions[0]!
  assert.match(answer().text, /₹1,85,000/)
  // The approved answer was sent for later, and the fees run out before.
  w.o.send(w.asha, id, 'whatsapp', answer().text, 'student', { hold: 20 * hour })
  w.o.set(w.manager, { feesUntil: '2026-12-28', smsTexts: [{ id: '1', text: 'BBA is {fee}.', topic: 'fees' }] })
  assert.match(w.o.smsFor(w.db.get('SELECT * FROM students WHERE id = ?', id))![0]!.text, /1,85,000/)
  w.clock.at = Date.parse('2026-12-28T23:59:59+05:30') - 1
  w.o.settings.closed = { ...w.o.settings.closed, on: true, answer: true }
  const auto = (phone: string) => {
    w.says('What is the BBA fee?', phone)
    return w.out.at(-1)!.text
  }
  w.clock.at = Date.parse('2026-12-28T21:00:00+05:30')
  assert.match(auto('9810012347'), /1,85,000/)
  // Midnight in India, to the second.
  w.clock.at = Date.parse('2026-12-29T00:00:00+05:30')
  assert.ok(!/1,85,000/.test(auto('9810012348')))
  assert.deepEqual(w.o.smsFor(w.db.get('SELECT * FROM students WHERE id = ?', id)), [])
  w.says('What is the BBA fee?')
  for (const x of [answer().text, answer().other]) assert.ok(!/\d,\d/.test(x), x)
  const before = w.open(id).filter((q) => !q.pending).length
  w.o.send(w.asha, id, 'whatsapp', answer().text)
  assert.equal(w.open(id).filter((q) => !q.pending).length, before)
  w.out.length = 0
  w.clock.at += 10 * hour
  w.o.retry()
  assert.ok(w.out.every((x) => !/1,85,000/.test(x.text)))
})
test('05: only real figures and real days count, and a figure changed by hand is no longer the office’s', () => {
  assert.deepEqual(['₹1,23,45', '₹1,2,345', '1,,850', '₹12,34,567', '185,000', '₹2,00,00,000', '₹0'].map(figure), [
    null,
    null,
    null,
    1234567,
    185000,
    null,
    null,
  ])
  assert.deepEqual(['2027-02-31', '2027-13-01', '31-07-2027', ''].map(endOf), [null, null, null, null])
  assert.equal(endOf('2027-02-28'), Date.parse('2027-02-28T23:59:59+05:30'))
  const w = office(),
    id = w.student('What is the BBA fee?'),
    text = inText(estimate(w.o.fees(), 'BBA', false, w.clock.at) as Estimate, 'Riya', false),
    cost = { course: 'BBA', room: false, total: 185000 },
    of = (t: string) => {
      const { eventId } = w.o.send(w.asha, id, 'whatsapp', t, 'student', { estimate: cost })
      return w.o.open(w.asha, id).events.find((e) => e.id === eventId)!.extra.estimate
    }
  assert.equal(of(text).total, 185000)
  assert.equal(of(text.replace('1,85,000', '1,75,000')), undefined)
})

test('06: what a provider refused is neither sent nor charged', () => {
  const w = office(),
    id = w.student('Course fees?'),
    row = () => gateway(w.o).list.find((x) => x.channel === 'whatsapp')!
  w.o.deliver = (_, event) => w.o.notSent(event, 'No line')
  const { eventId } = w.o.send(w.asha, id, 'whatsapp', 'Hello')
  assert.deepEqual([row().went, row().pending, row().cost, row().lastOut], [0, 1, 0, null])
  w.o.deliver = (_, event) => w.o.sent(event, 'p1')
  w.clock.at += 2 * minute
  w.o.retry()
  assert.deepEqual([row().went, row().pending, row().arrived], [1, 0, 0])
  assert.equal(row().cost, w.o.settings.prices.whatsapp)
  w.o.status({ channel: 'whatsapp', providerId: 'p1', status: 'delivered' })
  assert.equal(row().arrived, 1)
  assert.equal(w.db.get('SELECT status FROM events WHERE id = ?', eventId)!.status, 'delivered')
})
test('06: a stop of the server between handing over and noting never sends twice, and says that nobody knows', () => {
  const w = office(),
    id = w.student('Course fees?')
  // The provider took it, and then the power went.
  w.o.deliver = (x, event) => void w.out.push({ ...x, event })
  const { eventId } = w.o.send(w.asha, id, 'whatsapp', 'BBA costs ₹1,85,000.')
  w.clock.at += 5 * minute
  const again = new Office({ db: w.db, key: (w.o.keys as any).key ?? random(32), now: () => w.clock.at })
  again.deliver = w.o.deliver
  w.o.retry()
  w.clock.at += day
  w.o.retry()
  assert.equal(w.out.length, 1)
  const e = w.o.open(w.asha, id).events.find((x) => x.id === eventId)!
  assert.deepEqual([e.status, e.problem], ['failed', unknownDelivery])
  assert.deepEqual([w.open(id)[0]!.pending, w.waits(id)], [false, true])
  // The provider's own news arrives late, and settles it.
  w.db.run("UPDATE events SET provider_id = 'late' WHERE id = ?", eventId)
  w.o.status({ channel: 'whatsapp', providerId: 'late', status: 'delivered' })
  assert.equal(w.db.get('SELECT status FROM events WHERE id = ?', eventId)!.status, 'delivered')
})
test('06: a form that nobody could answer is refused in the office too, and a lead from a portal is kept', () => {
  const form = (x: object) =>
    readers.web!({ provider: 'web', headers: {}, raw: JSON.stringify({ form: true, chat: 'a.b', ...x }) }, {})
  for (const allowed of [['email'], ['video'], [], ['whatsapp']])
    assert.throws(() => form({ allowed }), refused('form'))
  assert.equal(form({ allowed: ['webchat'] }).envelopes.length, 1)
  assert.equal(form({ allowed: ['whatsapp'], phone: '98100 12345' }).envelopes.length, 1)
  const lead = readers.leads!(
    { provider: 'leads', headers: { 'x-path-secret': 's' }, raw: JSON.stringify({ name: 'A', phone: '9810012345' }) },
    { leads: { secret: 's' } } as any,
  )
  assert.deepEqual(lead.envelopes[0]!.about!.allowed, [])
})
test('06: an old file can be read on, without a gap or a repeat, and each step is in the log', () => {
  const w = office(),
    id = w.student('Is there a hostel?')
  for (let i = 1; i <= 420; i++) w.o.note(w.asha, id, `note ${i}`)
  const s = w.o.open(w.asha, id)
  assert.deepEqual([s.events.length, s.more], [200, true])
  // The question stands beyond the part that is shown, and is still there with its words.
  assert.equal(s.questions[0]!.text, 'Is there a hostel?')
  const all = [...s.events]
  for (let more = s.more; more;) {
    const part = w.o.earlier(w.asha, id, all[0]!.id)
    all.unshift(...part.events)
    more = part.more
  }
  const n = w.db.get('SELECT count(*) AS n FROM events WHERE student_id = ?', id)!.n
  assert.deepEqual([all.length, new Set(all.map((e) => e.id)).size], [n, n])
  assert.ok(all.every((e, i) => !i || e.at >= all[i - 1]!.at))
  assert.equal(w.db.get("SELECT count(*) AS n FROM log WHERE action = 'read earlier'")!.n, 2)
  const other = { ...w.asha, person: { ...w.asha.person, id: 77 } }
  assert.throws(() => w.o.earlier(other, id, all[0]!.id))
})

test('a backup that was brought back sends nothing: a STOP that came after it can’t be undone by accident', () => {
  const folder = mkdtempSync(join(tmpdir(), 'educrm-paused-')),
    key = random(32),
    clock = { at: Date.parse('2026-12-28T10:00:00+05:30') },
    start = (file: string) => new Office({ db: openDb(join(folder, file)), key, now: () => clock.at })
  try {
    const o = start('a.db')
    o.db.run("INSERT INTO teams (id, name) VALUES (1, 'One')")
    const asha: Visitor = {
        person: o.person(
          o.addPerson({ name: 'Asha', role: 'counsellor', team_id: 1, password: 'correct horse', courses: ['BBA'] }),
        )!,
        deviceId: 1,
        address: 'x',
        sessionPrint: '',
      },
      meera: Visitor = {
        ...asha,
        person: o.person(o.addPerson({ name: 'Meera', role: 'manager', password: 'correct horse' }))!,
      },
      write = (x: Office, text: string) =>
        x.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810012345' }, text }),
      id = write(o, 'What is the fee?').studentId
    o.send(asha, id, 'whatsapp', 'Good morning', 'student', { hold: 15 * hour })
    backUp(o.db as any, o.keys.backup, join(folder, 'backups'), '2026-12-28')
    write(o, 'STOP')
    restore(join(folder, 'backups', 'educrm-2026-12-28.locked'), o.keys.backup, join(folder, 'b.db'))
    start('b.db').restored('educrm-2026-12-28.locked')
    // Also after another start.
    const again = start('b.db'),
      out: string[] = []
    again.deliver = (x) => void out.push(x.text)
    clock.at += 16 * hour
    again.retry()
    assert.throws(() => again.send(asha, id, 'whatsapp', 'Hello'), refused('paused'))
    write(again, 'Is there a hostel?')
    assert.deepEqual(out, [])
    assert.ok(manage.advise(again, meera).some((a) => /backup was brought back/.test(a.text)))
    assert.throws(() => again.resume(asha))
    again.resume(meera)
    clock.at += day
    again.retry()
    // What was written before the backup needs a person, also now.
    assert.deepEqual(out, [])
    assert.match(
      again.open(meera, id).events.find((e) => e.direction === 'out')!.problem!,
      /^Written before the backup/,
    )
    again.send(asha, id, 'whatsapp', 'Hello again')
    assert.deepEqual(out, ['Hello again'])
  } finally {
    rmSync(folder, { recursive: true })
  }
})
test('08: the price of a seat is the sum of the sheet for every size of office', () => {
  const r = (seats: number, usage: 'charged' | 'free' | 'none') =>
    Math.round(seatCost({ ...published, seats, usage }).total * 100) / 100
  assert.deepEqual(
    [10, 25, 50, 100, 200].map((n) => r(n, 'charged')),
    [945.03, 933, 928.99, 926.99, 925.98],
  )
  assert.deepEqual([r(100, 'free'), r(25, 'free'), r(1, 'charged')], [838.44, 847.9, 1150.79])
})

/** A second pair of eyes read these corrections and tried to break them. What it broke stays here. */
const offered = (at: string, held = 0) => {
  const w = office(),
    id = w.student('Can you call me tomorrow at 11 am please?'),
    event = w.o.open(w.asha, id).offer!.event,
    { text } = w.o.propose(w.asha, id, event, Date.parse(at)),
    state = () => w.o.open(w.asha, id).offer?.proposed?.state,
    book = () => w.o.settlePlan(w.asha, id, event, true, { how: 'reply' })
  return { ...w, id, event, text, state, book, held }
}
test('a yes belongs to the offered time, and to nothing else', () => {
  const other = offered('2026-12-29T11:15:00+05:30')
  other.o.send(other.asha, other.id, 'whatsapp', other.text)
  other.says('4:30 pm is fine')
  assert.equal(other.state(), 'check')
  assert.throws(other.book, refused('check'))
  other.says('11:15 am is fine')
  assert.equal(other.state(), 'agreed')

  const early = offered('2026-12-29T11:15:00+05:30'),
    morning = Date.parse('2026-12-29T09:45:00+05:30')
  early.o.send(early.asha, early.id, 'whatsapp', early.text, 'student', { hold: morning - early.clock.at })
  early.says('Ok')
  early.clock.at = morning + 1000
  early.o.retry()
  assert.equal(early.state(), 'offered')
  early.says('Ok')
  assert.equal(early.state(), 'agreed')

  const later = offered('2026-12-29T11:15:00+05:30')
  later.o.send(later.asha, later.id, 'whatsapp', later.text)
  later.clock.at += minute
  later.o.send(later.asha, later.id, 'whatsapp', 'Do you also need a room in the hostel?')
  later.says('Yes')
  assert.equal(later.state(), 'check')
  later.says('Yes, 11:15 is fine')
  assert.equal(later.state(), 'agreed')

  const digits = offered('2026-12-29T13:15:00+05:30')
  digits.o.send(digits.asha, digits.id, 'whatsapp', 'Hi Riya, would 11:15 AM on Tuesday work for you?')
  digits.says('Yes')
  // Another time was sent, so nothing waits for an answer, and the one that was kept is free again.
  assert.equal(digits.state(), undefined)
  assert.throws(digits.book, refused('plan'))
})
test('a time that was only kept for ten minutes is not offered twice', () => {
  const w = office(),
    at = Date.parse('2026-12-29T11:15:00+05:30'),
    [a, b] = ['9810012345', '9810012399'].map((p) => w.student('Can you call me tomorrow at 11 am please?', p)),
    words = (id: number) => w.o.propose(w.asha, id, w.o.open(w.asha, id).offer!.event, at).text,
    first = words(a!)
  w.clock.at += 11 * minute
  w.o.send(w.asha, b!, 'whatsapp', words(b!))
  assert.throws(() => w.o.send(w.asha, a!, 'whatsapp', first), refused('busy'))
})
test('reading further back counts to the hourly limit', () => {
  const w = office()
  w.o.settings.opensPerHour = { ...w.o.settings.opensPerHour, counsellor: 3 }
  const ids = Array.from({ length: 6 }, (_, i) => w.student('What is the fee?', `98100200${10 + i}`))
  let read = 0
  for (const id of ids)
    try {
      w.o.earlier(w.asha, id, w.db.get('SELECT max(id) AS id FROM events WHERE student_id = ?', id)!.id as number)
      read++
    } catch (e) {
      assert.ok(refused('limit')(e))
    }
  assert.equal(read, 3)
})
test('a changed fee is noticed in a comparison, and in an SMS that waits', () => {
  const w = office(),
    id = w.student('What is the fee for BBA?'),
    cost = (c: string) => estimate(w.o.fees(), c, false, w.clock.at) as Estimate,
    dearer = (name: string, fee: string) =>
      (w.o.settings.courses = w.o.settings.courses.map((c) => (c.name === name ? { ...c, fee } : c))),
    text = inText(cost('BBA'), 'Riya', false, cost('BCA')),
    priced = { course: 'BBA', room: false, total: cost('BBA').total, other: 'BCA' }
  dearer('BCA', '₹1,95,000')
  assert.throws(() => w.o.send(w.asha, id, 'whatsapp', text, 'student', { estimate: priced }), refused('price'))
  // Without the line about the other course, the rest is still right.
  const alone = text
    .split('\n')
    .filter((l) => !l.includes('BCA'))
    .join('\n')
  w.o.send(w.asha, id, 'whatsapp', alone, 'student', { estimate: priced })
  assert.equal(w.o.open(w.asha, id).events.at(-1)!.extra.estimate?.total, priced.total)

  w.o.settings.smsTexts = [
    { topic: 'fees', text: 'Dear {name}, the fee for {course} is {fee} a year. Aravalli', id: '1107160000000000001' },
  ]
  w.o.permit(w.asha, id, 'sms', 'phone')
  const sms = w.o.smsFor(w.db.get('SELECT * FROM students WHERE id = ?', id))![0]!.text
  w.o.send(w.asha, id, 'sms', sms, 'student', { hold: 20 * hour })
  dearer('BBA', '₹2,05,000')
  w.clock.at += 20 * hour + 1000
  const before = w.out.length
  w.o.retry()
  assert.equal(w.out.length, before)
})
test('small talk with a number or a day in it closes no question', () => {
  for (const [asked, said] of [
    ['What is the fee for BBA?', 'Hi Riya, thank you for writing. Admissions for 2027 are open now.'],
    ['What is the last date to apply?', 'Hi Riya, I am out today. Talk to you tomorrow!'],
    ['What is the last date to apply?', 'Hi Riya, our office is open until 6 pm.'],
    ['Is there a hostel?', 'Hi Riya, we are at Sector 45, 122003 Gurgaon.'],
  ] as const) {
    const w = office(),
      id = w.student(asked)
    w.o.send(w.asha, id, 'whatsapp', said)
    assert.equal(w.open(id).length, 1, said)
    assert.ok(w.waits(id), said)
  }
  for (const [asked, said] of [
    ['What is the fee for BBA?', 'Hi Riya, it is ₹1,85,000.'],
    ['What is the last date to apply?', 'Hi Riya, 31 January.'],
  ] as const) {
    const w = office(),
      id = w.student(asked)
    w.o.send(w.asha, id, 'whatsapp', said)
    assert.equal(w.open(id).length, 0, said)
  }
})
test('a message without an answer in time says so on the screen; the reply by itself waits for its provider', () => {
  const w = office(),
    id = w.student('What is the fee for BBA?')
  w.o.deliver = (_x, event) => w.o.notSent(event, unknownDelivery, true)
  w.o.send(w.asha, id, 'whatsapp', 'Hi Riya, the BBA fee is ₹1,85,000 a year.')
  assert.equal(w.o.open(w.asha, id).events.at(-1)!.problem, unknownDelivery)

  const night = office('2026-12-28T22:00:00+05:30')
  night.o.settings.closed = { ...night.o.settings.closed, on: true, answer: true }
  night.o.deliver = (_x, event) => night.o.notSent(event, 'provider refused')
  const late = night.says('What is the fee for BBA?').studentId
  const q = () => night.db.get('SELECT done_at, done_event FROM questions WHERE student_id = ?', late)!
  assert.ok(q().done_event)
  assert.equal(q().done_at, null)
})
test('a report counts whoever listened to a voice message, and a strange filter is no filter', () => {
  const w = office(),
    id = w.student('hi, what is the fee?'),
    event = w.db.get("SELECT max(id) AS id FROM events WHERE student_id = ? AND direction = 'in'", id)!.id as number,
    voice = w.o.addPhoto(id, event, new Uint8Array([0x4f, 0x67, 0x67, 0x53, 1, 2, 3, 4]))!
  w.clock.at += 2 * hour
  const from = w.clock.at
  w.o.photo(w.asha, id, voice)
  assert.equal(law.breach(w.o, w.manager, { from, to: w.clock.at + 1 }).opened, 1)
  assert.equal(manage.search(w.o, w.asha, { only: 'constructor' }).total, 1)
})
test('a word after a question hides no answer to it, and nothing is written into a closed file', () => {
  const w = office(),
    id = w.student('Is there a hostel?')
  w.says('My marksheet')
  assert.ok(w.o.open(w.asha, id).suggestions.some((x) => x.topic === 'hostel'))
  w.o.move(w.asha, id, 'Closed', 'Not interested')
  assert.throws(() => w.o.send(w.asha, id, 'whatsapp', 'Hello again'), refused('closedfile'))
  w.o.move(w.asha, id, 'Contacted')
  w.o.send(w.asha, id, 'whatsapp', 'Hello again')
})
test('an office that runs from a copy says so before anything else', () => {
  const w = office()
  w.o.restored('educrm-2026-12-27.locked')
  assert.match(manage.floor(w.o, w.manager, 0).advice[0]!.text, /Nothing goes out/)
  assert.ok(!manage.floor(w.o, w.lead, 0).advice.some((a) => /Nothing goes out/.test(a.text)))
})
test('the plan before sharing out is what then happens, and nobody sees the plan of another team', () => {
  const w = office()
  for (const [name, courses, capacity] of [
    ['Bala', ['BBA'], 3],
    ['Chitra', ['BCA'], 40],
  ] as const)
    w.o.addPerson({ name, role: 'counsellor', team_id: 1, password: 'correct horse', courses: [...courses], capacity })
  for (let i = 0; i < 6; i++) w.student('What is the fee?', `98100300${10 + i}`)
  // Two of one family stay together, also in the plan.
  w.student('And for my sister?', '9810030010')
  const before = w.db.get('SELECT count(*) AS n FROM events')!.n,
    plan = manage.planShare(w.o, w.lead, w.asha.person.id)
  assert.equal(w.db.get('SELECT count(*) AS n FROM events')!.n, before)
  assert.ok(new Set(plan.map((m) => m.to?.name)).size > 1)
  manage.shareOut(w.o, w.lead, w.asha.person.id)
  for (const m of plan)
    assert.equal(
      w.db.get('SELECT owner_id FROM students WHERE id = ?', m.student.id)!.owner_id,
      m.to?.id ?? w.asha.person.id,
    )
  w.db.run("INSERT INTO teams (id, name) VALUES (2, 'Two')")
  const other = w.o.person(
    w.o.addPerson({ name: 'Zoya', role: 'lead', team_id: 2, password: 'correct horse', courses: [] }),
  )!
  assert.throws(() => manage.planShare(w.o, { ...w.lead, person: other }, w.asha.person.id), refused('team'))
})
test('a changed fee brings waiting messages back at once, and saving the same again brings back nothing', () => {
  const w = office(),
    id = w.student('What is the fee for BBA?'),
    text = w.o.open(w.asha, id).suggestions[0]!.text
  w.o.send(w.asha, id, 'whatsapp', text, 'student', { hold: 20 * hour })
  assert.equal(w.waits(id), false)
  const courses = w.o.settings.courses,
    answers = Object.fromEntries(w.o.answers().map((a) => [a.key, { english: a.english, hindi: a.hindi }]))
  assert.equal(w.o.set(w.manager, { courses, answers }).back, 0)
  assert.equal(w.waits(id), false)
  const dearer = courses.map((c) => (c.name === 'BBA' ? { ...c, fee: '₹2,05,000' } : c))
  assert.equal(w.o.set(w.manager, { courses: dearer }).back, 1)
  assert.ok(w.waits(id))
  const e = w.o.open(w.asha, id).events.at(-1)!
  assert.deepEqual([e.status, e.problem], ['stopped', 'The approved fee has changed since it was written'])
  w.clock.at += 21 * hour
  w.o.retry()
  assert.equal(w.out.length, 0)
})
test('the filter “No way to write to them” finds exactly those whom no rule lets anybody write to', () => {
  const w = makeOffice()
  w.clock.at = Date.parse('2026-12-28T11:20:00+05:30')
  seed(w.office, w.clock, 170)
  const o = w.office,
    v: Visitor = { person: o.person(1)!, deviceId: 1, address: '192.168.1.2', sessionPrint: '' },
    found = new Set<number>()
  o.settings.namesPerHour = { ...o.settings.namesPerHour, manager: 100_000 }
  for (let page = 0; page < 20; page++)
    for (const s of manage.search(o, v, { only: 'noway', page }).students) found.add(s.id)
  o.settings.opensPerHour = { ...o.settings.opensPerHour, manager: 100_000 }
  const none = w.db
    .all("SELECT id FROM students WHERE stage NOT IN ('Enrolled','Closed') AND erased_at IS NULL")
    .map((s) => s.id as number)
    .filter((id) => !o.open(v, id).ways.some((x) => x.ok && !['call', 'video'].includes(x.channel)))
  assert.ok(none.length > 0)
  assert.deepEqual(
    [...found].sort((a, b) => a - b),
    none.sort((a, b) => a - b),
  )
})
test('whoever waits without a counsellor is in the sum of the office page, and links to the same number', () => {
  const w = office(),
    one = w.student('What is the fee for BBA?')
  const two = w.says('Is there a hostel?', '9810012399').studentId
  w.db.run('UPDATE students SET owner_id = NULL, team_id = NULL WHERE id = ?', two)
  const f = manage.floor(w.o, w.manager, 0),
    desks = f.teams.flatMap((t) => t.desks).reduce((n, d) => n + d.waiting, 0)
  assert.deepEqual([desks, f.nobody.waiting], [1, 1])
  assert.deepEqual(
    manage
      .search(w.o, w.manager, { only: 'waiting' })
      .students.map((s) => s.id)
      .sort((a, b) => a - b),
    [one, two].sort((a, b) => a - b),
  )
})
