import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { Refused, day, hour, minute, type Visitor } from '../core/office.ts'
import * as manage from '../core/manage.ts'
import * as law from '../core/law.ts'
import { standingOf } from '../core/standing.ts'
import { difference, estimate, figure, inText, type Estimate, type Prices } from '../core/estimate.ts'
import { published, seatCost } from '../core/seatcost.ts'
import type { Channel, Outgoing } from '../core/types.ts'

/** Several questions in one file, one counsellor and two families, a cost that can be changed, one document again, the price of a seat. */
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
    bala = add('Bala', 'counsellor'),
    lead = add('Rohit', 'lead'),
    manager = add('Meera', 'manager')
  o.deliver = (x, event) => {
    out.push({ ...x, event })
    o.sent(event, `p${event}`)
  }
  const says = (text: string, phone = '9810012345', channel: Channel = 'whatsapp') => {
      w.clock.at += minute
      return o.receive({
        channel,
        kind: 'message',
        from: channel === 'email' ? { email: 'riya@example.com' } : { phone },
        text,
        about: { name: 'Riya S', course: 'BBA' },
      })
    },
    student = (text: string, phone = '9810012345', to = asha) => {
      const id = says(text, phone).studentId
      o.assign(id, to.person.id, 'test', w.clock.at, null)
      return id
    },
    open = (id: number, v = asha) => [
      ...new Set(
        o
          .open(v, id)
          .questions.filter((q) => !q.pending)
          .map((q) => q.name),
      ),
    ],
    waits = (v = asha) => manage.queue(o, v).waiting.map((s) => s.id)
  return { ...w, o, out, asha, bala, lead, manager, says, student, open, waits }
}
const refused = (code: string) => (e: unknown) => e instanceof Refused && e.code === code
const three = (w: ReturnType<typeof office>) => {
  const id = w.student('What is the BBA fee?')
  w.o.addContact(id, 'email', 'riya@example.com', 'student', w.clock.at, true, true)
  w.says('What is the deadline for applications?', undefined, 'email')
  w.says('Is there a hostel?')
  return id
}

test('a reply about one question leaves the others open, for whoever has the file, with their source', () => {
  const w = office(),
    id = three(w)
  assert.deepEqual(w.open(id), ['Fees', 'Last date', 'Hostel'])
  w.o.send(w.asha, id, 'whatsapp', 'Yes, there is a hostel.')
  assert.deepEqual(w.open(id), ['Fees', 'Last date'])
  assert.deepEqual(w.waits(), [id])
  assert.deepEqual(manage.queue(w.o, w.asha).waiting[0]!.open, ['fees', 'deadline'])
  // It counts as a first answer, though not as the last word.
  assert.ok(w.db.get('SELECT first_reply_at AS at FROM students WHERE id = ?', id)!.at)
  w.o.assign(id, w.bala.person.id, 'test', w.clock.at, w.lead)
  const s = w.o.open(w.bala, id)
  assert.deepEqual(
    s.questions.map((q) => [q.name, q.text, q.channel]),
    [
      ['Fees', 'What is the BBA fee?', 'whatsapp'],
      ['Last date', 'What is the deadline for applications?', 'email'],
    ],
  )
  // An approved answer is there for each of them, not only for the last message.
  assert.deepEqual(
    s.suggestions.map((x) => x.topic),
    ['fees', 'deadline'],
  )
  w.o.send(w.bala, id, 'whatsapp', s.suggestions.map((x) => x.text).join('\n\n'))
  assert.deepEqual([w.open(id, w.bala), w.waits(w.bala)], [[], []])
  assert.ok(w.o.open(w.bala, id).short!.asked.every((a) => !a.open))
})
test('a promise to find out answers nothing, and the counsellor can say otherwise; small talk and a wish for a call are no questions', () => {
  const w = office(),
    id = w.student('What is the BBA fee?')
  w.says('ok thank you')
  w.says('Please call me back')
  assert.deepEqual(w.open(id), ['Fees'])
  w.o.send(w.asha, id, 'whatsapp', 'Let me look that up and come back to you.')
  assert.deepEqual([w.open(id), w.waits()], [['Fees'], [id]])
  w.o.send(w.asha, id, 'whatsapp', 'As we said at the desk.', 'student', {
    choice: { yes: w.o.open(w.asha, id).questions.map((q) => q.id), no: [] },
  })
  assert.deepEqual([w.open(id), w.waits()], [[], []])
  // A photo with its name under it is an answer.
  w.o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9810012345' },
    text: 'My marksheet',
    photos: [{ type: '', data: jpeg(9) }],
  })
  assert.deepEqual(w.open(id), [])
  // Words that nobody could sort, but with a question mark.
  w.says('Really?')
  assert.deepEqual(w.open(id), [])
  w.says('Do you have a robotics club?')
  assert.deepEqual(w.open(id), ['Another question'])
})
test('the counsellor has the last word on what a reply answers, and can settle one question by hand', () => {
  const w = office(),
    id = three(w),
    of = (name: string) => w.o.open(w.asha, id).questions.find((q) => q.name === name)!.id
  w.o.send(w.asha, id, 'whatsapp', 'Yes, there is a hostel.', 'student', { covers: [of('Fees')] })
  assert.deepEqual(w.open(id), ['Last date', 'Hostel'])
  w.o.settleQuestion(w.asha, id, of('Hostel'))
  assert.deepEqual([w.open(id), w.waits()], [['Last date'], [id]])
  assert.throws(() => w.o.settleQuestion(w.bala, id, of('Last date')))
  w.o.settleQuestion(w.asha, id, of('Last date'))
  assert.deepEqual([w.open(id), w.waits()], [[], []])
})
test('what never arrived, was taken back or was only noted has answered nothing', () => {
  const w = office(),
    id = three(w)
  w.o.note(w.asha, id, 'The fee is 1,85,000, the hostel is full, the last date is near')
  assert.equal(w.open(id).length, 3)
  const held = w.o.send(w.asha, id, 'whatsapp', 'Yes, there is a hostel.', 'student', { hold: 7000 }).eventId
  assert.equal(w.open(id).length, 2)
  w.o.takeBack(w.asha, id, held)
  assert.equal(w.open(id).length, 3)
  const gone = w.o.send(w.asha, id, 'whatsapp', 'Yes, there is a hostel.').eventId
  w.o.status({ channel: 'whatsapp', providerId: `p${gone}`, status: 'failed' })
  assert.deepEqual([w.open(id).length, w.waits()], [3, [id]])
  // The same question again is a second question under one name.
  w.says('What does a hostel room cost?')
  assert.equal(w.o.open(w.asha, id).questions.filter((q) => q.topic === 'hostel').length, 2)
  const call = w.o.call(w.asha, id).eventId
  w.o.endCall(w.asha, id, call, 'Talked', 'Told her about the hostel', 120)
  assert.deepEqual(w.open(id), ['Fees', 'Last date'])
})
test('a deleted or joined file takes its questions along, and nothing of them is copied text', () => {
  const w = office(),
    a = three(w),
    b = w.student('Is there a scholarship?', '9810012399')
  w.o.merge(w.asha, a, b)
  assert.deepEqual(w.open(a), ['Fees', 'Last date', 'Hostel', 'Scholarship'])
  assert.ok(!JSON.stringify(w.db.all('SELECT * FROM questions')).includes('deadline for'))
  law.askPrivacy(w.o, w.asha, a, 'delete')
  law.finishPrivacy(w.o, w.manager, w.db.get("SELECT id FROM privacy_requests WHERE kind = 'delete'")!.id)
  assert.equal(w.db.get('SELECT count(*) AS n FROM questions WHERE student_id = ?', a)!.n, 0)
})

const eleven = Date.parse('2026-12-29T11:00:00+05:30')
test('two families can’t both have eleven: the second gets the nearest free times and learns nothing of the first', () => {
  const w = office(),
    riya = w.student('Kal 11 baje call kijiye', '9810012345'),
    aman = w.student('Please call me tomorrow at 11 AM', '9810012346'),
    offer = (id: number, v = w.asha) => w.o.open(v, id).offer!
  assert.equal(offer(aman).busy, false)
  // Both have the file open and press.
  const [first, second] = [offer(riya).event, offer(aman).event]
  w.o.settlePlan(w.asha, riya, first, true)
  assert.throws(() => w.o.settlePlan(w.asha, aman, second, true), refused('busy'))
  assert.equal(standingOf(w.o, aman)!.appointment, null)
  const o = offer(aman)
  assert.deepEqual([o.busy, o.free.map((t) => (t - eleven) / minute)], [true, [-15, 15]])
  assert.ok(!JSON.stringify(o).includes('Riya'))
  // The question goes out as any message does; an appointment it is only after their yes.
  const { text } = w.o.propose(w.asha, aman, second, eleven + 15 * minute)
  assert.match(text, /Would 11:15 AM on Tuesday, 29 December work for you\?/)
  assert.equal(standingOf(w.o, aman)!.appointment, null)
  assert.equal(offer(aman).at, eleven)
  assert.equal(offer(aman).proposed!.state, 'draft')
  // Meanwhile the time is kept: nobody else gets it, for a day.
  const kabir = w.student('Please call me tomorrow at 11:15 AM', '9810012347')
  assert.equal(offer(kabir).busy, true)
  w.o.send(w.asha, aman, 'whatsapp', text)
  w.says('Yes', '9810012346')
  assert.equal(offer(aman).proposed!.state, 'agreed')
  w.o.settlePlan(w.asha, aman, second, true, { how: 'reply', at: eleven + 15 * minute })
  assert.deepEqual(standingOf(w.o, aman)!.appointment, { what: 'call', at: eleven + 15 * minute })
  assert.equal(w.o.open(w.asha, aman).offer, null)
})
test('an appointment is in nobody’s way for itself, for another counsellor, after closing or after a day without an answer', () => {
  const w = office(),
    a = w.student('hi', '9810012345'),
    b = w.student('hi', '9810012346'),
    c = w.student('hi', '9810012347', w.bala)
  w.o.next(w.asha, a, 'Call', eleven, 'call')
  w.o.next(w.asha, a, 'Call her mother', eleven, 'call')
  w.o.next(w.bala, c, 'Call', eleven, 'call')
  assert.throws(() => w.o.next(w.asha, b, 'Call', eleven + 14 * minute, 'call'), refused('busy'))
  w.o.next(w.asha, b, 'Call', eleven + 15 * minute, 'call')
  // A reminder for oneself takes nobody's time, and the student doesn't see it.
  w.o.next(w.asha, b, 'Look up her marks', eleven)
  assert.equal(standingOf(w.o, b)!.appointment, null)
  w.o.move(w.asha, a, 'Closed', 'Not interested')
  w.o.next(w.asha, b, 'Call', eleven, 'call')
  const d = w.student('Please call me tomorrow at 4 PM', '9810012348'),
    four = Date.parse('2026-12-29T16:00:00+05:30')
  w.o.propose(w.asha, d, w.o.open(w.asha, d).offer!.event, four + 30 * minute)
  assert.throws(() => w.o.next(w.asha, b, 'Call', four + 30 * minute, 'call'), refused('busy'))
  w.clock.at += day + minute
  w.o.next(w.asha, b, 'Call', four + 30 * minute, 'call')
  assert.equal(w.o.open(w.asha, d).offer!.busy, true)
  assert.throws(() => w.o.settlePlan(w.asha, d, 0, true, { how: 'call' }), refused('busy'))
})
test('a student who changes hands keeps the promised time, and the new counsellor sees that it clashes', () => {
  const w = office(),
    a = w.student('hi', '9810012345'),
    b = w.student('hi', '9810012346', w.bala)
  w.o.next(w.asha, a, 'Call', eleven, 'call')
  w.o.next(w.bala, b, 'Call', eleven, 'call')
  w.o.assign(a, w.bala.person.id, 'Asha is away', w.clock.at, w.lead)
  assert.equal(standingOf(w.o, a)!.appointment!.at, eleven)
  const clash = w.o.open(w.bala, a).clash!
  assert.deepEqual([clash.at, clash.free.length], [eleven, 2])
  w.o.propose(w.bala, a, 0, clash.free[1]!)
  assert.equal(standingOf(w.o, a)!.appointment!.at, eleven)
  w.o.settlePlan(w.bala, a, 0, true, { how: 'call' })
  assert.deepEqual([standingOf(w.o, a)!.appointment!.at, w.o.open(w.bala, a).clash], [clash.free[1], null])
})
test('times are offered only while the office is open', () => {
  // Saturday, ten to six in the evening: the office closes at half past six and stays closed on Sunday.
  const w = office('2026-12-26T17:50:00+05:30'),
    id = w.student('Please call me tomorrow at 11 AM'),
    o = w.o.open(w.asha, id).offer!
  assert.deepEqual([o.busy, o.closed], [false, true])
  assert.ok(o.free.length === 2 && o.free.every((t) => new Date(t + 5.5 * hour).getUTCDay() !== 0))
})

const prices: Prices = {
  year: '2027-28',
  until: '2027-07-31',
  room: '₹96,000',
  courses: [
    { name: 'BBA', fee: '₹1,85,000' },
    { name: 'BCA', fee: '₹1,60,000' },
    { name: 'B.Com', fee: '1,10,000/-' },
    { name: 'MBA', fee: 'from 3.9 lakh' },
  ],
}
test('a cost comes from approved figures only, in both languages, and no sum is better than a wrong one', () => {
  const now = Date.parse('2026-12-28T10:00:00+05:30'),
    of = (course: string, room: boolean, p = prices, at = now) => estimate(p, course, room, at)
  assert.deepEqual(
    ['BBA', 'BCA', 'B.Com'].map((c) => (of(c, true) as Estimate).total),
    [281000, 256000, 206000],
  )
  assert.equal((of('BBA', false) as Estimate).total, 185000)
  const bba = of('BBA', true) as Estimate,
    bca = of('BCA', true) as Estimate
  assert.equal(difference(bba, bca, false), 'BCA is ₹25,000 less for the same items.')
  assert.match(
    inText(bba, 'Riya', false, bca),
    /Tuition: ₹1,85,000\n.*₹96,000\nTogether: ₹2,81,000\nBCA is .*\n.*not included\./,
  )
  assert.match(inText(bba, 'Riya', true), /कुल: ₹2,81,000\nअन्य शुल्क और छात्रवृत्ति इसमें शामिल नहीं हैं।/)
  for (const x of [
    of('MBA', true),
    of('Law', true),
    of('BBA', true, { ...prices, room: 'ask' }),
    of('BBA', true, { ...prices, year: '' }),
    of('BBA', true, { ...prices, until: '' }),
    of('BBA', true, prices, Date.parse('2027-08-01T00:00:00+05:30')),
  ])
    assert.ok('why' in x)
  assert.deepEqual(['₹1,85,000', '185000', '1.8 lakh', '0', '₹', '1,85,000 to 2,00,000'].map(figure), [
    185000,
    185000,
    null,
    null,
    null,
    null,
  ])
})
test('a changed fee stops a cost that was worked out before, also one that waits, and leaves what was sent alone', () => {
  const w = office(),
    id = w.student('What is the BBA fee?'),
    cost = { course: 'BBA', room: true, total: 281000 },
    text = inText(estimate(w.o.fees(), 'BBA', true, w.clock.at) as Estimate, 'Riya', false),
    first = w.o.send(w.asha, id, 'whatsapp', text, 'student', { estimate: cost }).eventId,
    waits = w.o.send(w.asha, id, 'whatsapp', text, 'student', { estimate: cost, hold: hour }).eventId
  w.o.set(w.manager, { courses: [{ name: 'BBA', fee: '₹1,95,000' }] })
  assert.throws(() => w.o.send(w.asha, id, 'whatsapp', text, 'student', { estimate: cost }), refused('price'))
  w.out.length = 0
  w.clock.at += hour
  w.o.retry()
  assert.equal(w.out.length, 0)
  const e = w.o.open(w.asha, id).events
  assert.match(e.find((x) => x.id === waits)!.problem!, /approved fee has changed/)
  const kept = e.find((x) => x.id === first)!.extra.estimate
  assert.deepEqual([kept.year, kept.until, kept.total, kept.lines.length], ['2027-28', '2027-07-31', 281000, 2])
  // The hostel answer takes its price from the same place.
  w.o.set(w.manager, { room: '₹99,000' })
  w.says('Is there a hostel?')
  assert.match(w.o.open(w.asha, id).suggestions.find((s) => s.topic === 'hostel')!.text, /₹99,000/)
  assert.equal(w.db.get('SELECT course FROM students WHERE id = ?', id)!.course, 'BBA')
})

const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, 0xff, n])
test('one document is asked for again; the rest stays in order, and an old window never decides about a new photo', () => {
  const w = office(),
    id = w.student('hi'),
    kind = 'Class 12 marksheet',
    state = () => w.o.open(w.asha, id).papers.find((p) => p.kind === kind)!,
    photo = (text: string, n: number) => w.o.addPhoto(id, w.says(text).eventId, jpeg(n))!
  w.o.paper(w.asha, id, 'ID card', null, true)
  const one = photo(kind, 1)
  assert.deepEqual([state().state, state().newest], ['review', one])
  assert.throws(() => w.o.paperAgain(w.asha, id, kind, 'she is lying', one), refused('reason'))
  const { text } = w.o.paperAgain(w.asha, id, kind, 'glare', one)
  assert.match(text, /Turn off the flash/)
  const page = () => standingOf(w.o, id)!.papers
  const { asked, ...rest } = page().find((p) => p.kind === kind)!
  assert.deepEqual(rest, { kind, done: false, state: 'again', reason: 'glare' })
  assert.ok(asked, 'the page knows when it was asked for, so that a second time with the same words is a new one')
  assert.equal(page().find((p) => p.kind === 'ID card')!.done, true)
  // The only document that is asked for: a photo by WhatsApp without a word is it.
  const two = photo('Sent a photo', 2)
  assert.deepEqual([state().state, state().newest, state().reason], ['review', two, null])
  assert.throws(() => w.o.paper(w.asha, id, kind, one, true), refused('newer'))
  assert.throws(() => w.o.paper(w.asha, id, kind, null, true, one), refused('newer'))
  assert.throws(() => w.o.paperAgain(w.asha, id, kind, 'blurry', one), refused('newer'))
  w.o.paper(w.asha, id, kind, two, true)
  assert.deepEqual([state().state, state().photo], ['done', two])
  // Asked for once more after it was in order: only this one opens again.
  w.o.paperAgain(w.asha, id, kind, 'page2', two)
  assert.deepEqual(
    page()
      .filter((p) => p.done)
      .map((p) => p.kind),
    ['ID card'],
  )
  assert.equal(w.db.get('SELECT count(*) AS n FROM files WHERE student_id = ?', id)!.n, 2)
})

test('the price of a seat follows from its assumptions, to the paisa of the published sheet', () => {
  const r = (x: object) => Math.round(seatCost({ ...published, ...x }).total * 100) / 100
  assert.deepEqual(
    [{}, { pc: 'new' }, { seats: 25 }, { seats: 25, pc: 'new' }, { seats: 25, relay: 500 }].map(r),
    [3.16, 11.51, 12.62, 46.06, 32.62],
  )
  assert.deepEqual(
    [{ usage: 'free' }, { seats: 25, relay: 500, usage: 'free' }, { usage: 'charged' }].map(r),
    [838.44, 867.9, 926.99],
  )
  assert.equal(seatCost({ ...published, seats: 0 }).seats, 1)
})
