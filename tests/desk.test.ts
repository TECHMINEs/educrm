import test from 'node:test'
import assert from 'node:assert/strict'
import { queue, search, shareOut, team } from '../core/manage.ts'
import { day, hour, minute, type Visitor } from '../core/office.ts'
import { accepted, openIds, reopen, settle } from '../core/questions.ts'
import { quietIds, wentQuiet } from '../core/quiet.ts'
import { askedByMany, byItself, needs } from '../core/work.ts'
import type { Role } from '../core/types.ts'
import { makeOffice } from './helpers.ts'

/** What the desk says has to be true: every number has its list, every question its own answer, and every answer is the one that holds now. */
function desk(settings = {}) {
  const w = makeOffice(settings),
    o = w.office
  const seat = (role: Role, name: string, capacity = 400): Visitor => ({
    person: o.person(
      o.addPerson({ name, role, password: 'correct horse', languages: ['English'], courses: ['BBA'], capacity }),
    )!,
    deviceId: 1,
    address: '192.168.1.20',
    sessionPrint: '',
  })
  let n = 0
  const hear = (text: string, about: object = {}) => {
    w.clock.at += 1000
    n++
    return o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: String(9300100000 + n) },
      text,
      about: { name: `Student ${n}`, course: 'BBA', under18: false, allowed: ['whatsapp'], ...about },
    }).studentId
  }
  return { ...w, o, seat, hear }
}

test('two questions under one name are counted as two, and answering one leaves the other', () => {
  const { o, seat, hear } = desk(),
    asha = seat('counsellor', 'Asha'),
    id = hear('BCA and MBA fees?')
  const row = () => queue(o, asha).waiting.find((s) => s.id === id)!
  assert.deepEqual(
    openIds(o, id).map((q) => q.subject),
    ['BCA', 'MBA'],
  )
  assert.equal(row().openQuestionCount, 2)
  settle(o, id, [openIds(o, id)[0]!.id], 900001, asha.person.id, true)
  assert.equal(row().openQuestionCount, 1)
  assert.equal(row().pendingCount, 1)
})

test('a question whose answer is on its way is unresolved, and nobody is asked to answer it again', () => {
  const { o, seat, hear } = desk(),
    meera = seat('manager', 'Meera'),
    [first] = [hear('What are the BBA fees?'), hear('BCA and MBA fees?'), hear('How much is the fee?')]
  const fees = () => askedByMany(o, meera, 1).find((x) => x.topic === 'fees')!
  assert.deepEqual([fees().students, fees().questions, fees().actionableStudents, fees().pendingStudents], [3, 4, 3, 0])
  settle(o, first!, [openIds(o, first!)[0]!.id], 900001, meera.person.id, true)
  assert.deepEqual([fees().students, fees().questions, fees().actionableStudents, fees().pendingStudents], [3, 4, 2, 1])
  // The number stands beside a link, and the link opens as many.
  assert.equal(search(o, meera, { only: 'asks:fees' }).total, fees().students)
  accepted(o, 900001)
  assert.equal(fees().students, 2)
  reopen(o, 900001)
  assert.equal(fees().actionableStudents, 3)
})

test('what a person did is never counted as done by the office itself', () => {
  const { o, seat, hear } = desk(),
    meera = seat('manager', 'Meera'),
    id = hear('What is the fee?'),
    given = () => byItself(o).rules.find((r) => r.key === 'give')!.count
  assert.equal(o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id, null)
  const asha = seat('counsellor', 'Asha')
  assert.equal(given(), 0)
  o.assign(id, asha.person.id, 'moved by Meera', o.now(), meera)
  assert.equal(given(), 0)
  hear('Is there a hostel?')
  assert.equal(given(), 1)
  // Sharing out follows the rules, but a person pressed the button.
  seat('counsellor', 'Kabir')
  assert.equal(shareOut(o, meera, asha.person.id).moved, 2)
  assert.equal(given(), 1)
})

test('an automatic reply that failed is not shown as an answer', () => {
  const { o, hear, clock } = desk()
  const id = hear('What is the fee?'),
    add = (status: string) =>
      o.addEvent({
        studentId: id,
        at: clock.at,
        channel: 'whatsapp',
        direction: 'out',
        kind: 'message',
        personId: null,
        body: 'We are closed.',
        extra: { auto: 'closed' },
        status,
      }),
    rule = () => byItself(o).rules.find((r) => r.key === 'closed')!
  add('sent')
  add('failed')
  assert.deepEqual([rule().count, rule().failed], [1, 1])
})

test('a short list says how many there are, and the ninth can be opened', () => {
  const { o, seat, hear, clock } = desk(),
    meera = seat('manager', 'Meera')
  seat('counsellor', 'Asha')
  for (let i = 0; i < 11; i++) hear('Is there a hostel?')
  clock.at += 2 * hour
  const t = team(o, meera)
  assert.equal(t.late.length, 8)
  assert.equal(t.lateTotal, 11)
  assert.equal(search(o, meera, { only: 'late' }).total, 11)
  hear('What is the fee?')
  assert.equal(team(o, meera).lateTotal, 11)
})

test('the furthest along come first among all who went quiet, not among the newest 300', () => {
  const { o, seat, hear, clock, db } = desk(),
    meera = seat('manager', 'Meera'),
    ids: number[] = []
  for (let i = 0; i < 301; i++) {
    const id = hear('How much is BBA?')
    db.run(
      "INSERT INTO events (student_id, at, channel, direction, kind) VALUES (?,?,'whatsapp','in','message')",
      id,
      clock.at,
    )
    db.run(
      'UPDATE students SET stage = ?, waiting_since = NULL, last_at = ? WHERE id = ?',
      i ? 'Contacted' : 'Offer',
      clock.at,
      id,
    )
    ids.push(id)
  }
  clock.at += 6 * day
  const all = quietIds(o, meera)
  assert.equal(all.length, 301)
  assert.equal(all[0], ids[0])
  const shown = wentQuiet(o, meera)
  assert.deepEqual([shown.count, shown.list.length, shown.list[0]!.id], [301, 8, ids[0]])
  assert.equal(needs(o, meera).find((n) => n.key === 'quiet')!.count, 301)
  assert.equal(search(o, meera, { only: 'quiet' }).total, 301)
})

test('an approved answer that changed while it lay in the box does not go out', () => {
  const { o, seat, hear, clock } = desk({ answersChecked: true }),
    meera = seat('manager', 'Meera'),
    asha = seat('counsellor', 'Asha'),
    sent: string[] = []
  o.deliver = (out) => sent.push(out.text)
  const fee = (x: string) => o.set(meera, { courses: [{ name: 'BBA', fee: x, needs: '50%' }], feesUntil: '2027-07-31' })
  fee('₹1,45,000')
  const id = hear('What is the fee for BBA?'),
    a = o.open(asha, id).suggestions.find((x) => x.topic === 'fees')!,
    took = [{ topic: 'fees', mark: a.mark }]
  assert.match(a.text, /1,45,000/)
  fee('₹1,60,000')
  for (const text of [a.text, `${a.text} Regards, Asha`])
    assert.throws(
      () => o.send(asha, id, 'whatsapp', text, 'student', { took }),
      /approved answer about fees has changed/i,
    )
  assert.deepEqual(sent, [])
  assert.equal(openIds(o, id).length, 1)
  // Another answer was changed, and this one was not: nothing to look at again.
  const fresh = o.open(asha, id).suggestions.find((x) => x.topic === 'fees')!
  o.set(meera, { lastDate: '30 June' })
  o.send(asha, id, 'whatsapp', fresh.text, 'student', { took: [{ topic: 'fees', mark: fresh.mark }] })
  assert.match(sent[0]!, /1,60,000/)
  clock.at += minute
})

test('an approved answer that was added to and waits for tomorrow stops when its fee changes', () => {
  const { o, seat, hear, clock } = desk({ answersChecked: true }),
    meera = seat('manager', 'Meera'),
    asha = seat('counsellor', 'Asha'),
    sent: string[] = []
  o.deliver = (out) => sent.push(out.text)
  o.set(meera, { courses: [{ name: 'BBA', fee: '₹1,45,000' }], feesUntil: '2027-07-31' })
  const id = hear('What is the fee for BBA?'),
    a = o.open(asha, id).suggestions.find((x) => x.topic === 'fees')!
  o.send(asha, id, 'whatsapp', `${a.text} Regards, Asha`, 'student', {
    took: [{ topic: 'fees', mark: a.mark }],
    hold: 20 * hour,
  })
  o.set(meera, { courses: [{ name: 'BBA', fee: '₹1,60,000' }] })
  clock.at += 21 * hour
  o.retry()
  assert.deepEqual(sent, [])
  assert.equal(openIds(o, id).length, 1)
  assert.ok(queue(o, asha).waiting.some((s) => s.id === id))
})

test('one order for the whole desk: the desk, a missed time, a lost answer, the longest wait, a new face, a late step', () => {
  const { o, seat, hear, clock, db } = desk(),
    asha = seat('counsellor', 'Asha'),
    now = () => queue(o, asha).work.map((s) => [s.name, s.why!.key]),
    named = (name: string) => ({ name })
  const long = hear('What is the fee?', named('Long')),
    longer = long && hear('Is there a hostel?', named('Longer'))
  db.run('UPDATE students SET waiting_since = ? WHERE id = ?', clock.at - 3 * hour, longer)
  db.run('UPDATE students SET waiting_since = ? WHERE id = ?', clock.at - 2 * hour, long)
  const step = hear('Thanks', named('Step')),
    time = hear('Thanks', named('Time')),
    fine = hear('Thanks', named('Fine'))
  for (const id of [step, time, fine]) db.run('UPDATE students SET waiting_since = NULL WHERE id = ?', id)
  o.next(asha, step, 'Send the fee sheet', clock.at - 10 * minute)
  db.run(
    "UPDATE students SET next_step_enc = next_step_enc, next_at = ?, next_kind = 'call' WHERE id = ?",
    clock.at - 5 * minute,
    time,
  )
  o.next(asha, fine, 'Call after coaching', clock.at + 2 * hour)
  hear('What is the last date?', named('Fresh'))
  const lost = hear('Can I apply?', named('Lost'))
  o.deliver = (_, event) => o.notSent(event, 'The number is not on WhatsApp', true)
  o.send(asha, lost, 'whatsapp', 'Yes, you can apply.')
  clock.at += minute
  o.receive({
    channel: 'walkin',
    kind: 'visit',
    from: { phone: '9300155555' },
    text: 'Wants to see the campus',
    about: { name: 'Visitor', course: 'BBA', under18: false },
  })
  assert.deepEqual(now(), [
    ['Visitor', 'here'],
    ['Time', 'missed'],
    ['Lost', 'failed'],
    ['Longer', 'waiting'],
    ['Long', 'waiting'],
    ['Fresh', 'waiting'],
    ['Step', 'late'],
  ])
  const r = queue(o, asha)
  assert.equal(r.workCount, 7)
  assert.deepEqual(
    r.planned.map((s) => s.name),
    ['Fine'],
  )
  // The file gives the same reason as the list.
  for (const s of r.work) assert.deepEqual(o.open(asha, s.id).why, s.why)
  assert.equal(o.open(asha, fine).why!.key, 'planned')
})

test('without a parent’s yes nobody is asked to answer, however long the student waits', () => {
  const { o, seat, hear, clock } = desk(),
    asha = seat('counsellor', 'Asha'),
    id = hear('What is the fee?', { under18: true })
  clock.at += 5 * hour
  const r = queue(o, asha)
  assert.deepEqual(r.work, [])
  assert.deepEqual(
    r.parents.map((s) => s.id),
    [id],
  )
  assert.equal(o.open(asha, id).why!.key, 'parent')
})

test('a call that nobody took leaves the question open, and a time to try again takes the student out of the way until then', () => {
  const { o, seat, hear, clock } = desk(),
    asha = seat('counsellor', 'Asha'),
    id = hear('What is the fee?', { allowed: ['whatsapp', 'call'] })
  const { eventId } = o.call(asha, id)
  o.endCall(asha, id, eventId, 'No answer', '', 0)
  assert.equal(openIds(o, id).length, 1)
  assert.deepEqual(
    queue(o, asha).work.map((s) => s.id),
    [id],
  )
  o.next(asha, id, 'Call again', clock.at + hour)
  assert.deepEqual(queue(o, asha).work, [])
  assert.deepEqual(
    queue(o, asha).planned.map((s) => s.why!.key),
    ['planned'],
  )
  // They count as waiting all the same: nobody has answered them.
  assert.equal(queue(o, asha).waitingCount, 1)
  clock.at += hour + minute
  assert.deepEqual(
    queue(o, asha).work.map((s) => s.id),
    [id],
  )
})

test('whoever comes to the office stands first at the desk of their counsellor, until it is written down what was said', () => {
  const { o, seat, clock } = desk(),
    asha = seat('counsellor', 'Asha'),
    come = (phone: string, under18: boolean) => {
      clock.at += 1000
      return o.receive({
        channel: 'walkin',
        kind: 'visit',
        from: { phone },
        text: 'Wants to see the campus',
        about: { name: 'Visitor', course: 'BBA', under18 },
      }).studentId
    },
    here = () =>
      queue(o, asha)
        .work.filter((s) => s.why!.key === 'here')
        .map((s) => s.id),
    // Somebody under 18 can be spoken to at the desk, and still not be written to.
    [a, b, c] = [come('9300155551', false), come('9300155552', true), come('9300155553', false)]
  assert.deepEqual(here(), [a, b, c])
  o.note(asha, a, 'Showed her the library')
  assert.deepEqual(here(), [b, c])
  o.met(asha, b)
  assert.deepEqual(here(), [c])
  clock.at += 2 * hour + minute
  assert.deepEqual(here(), [])
})

test('nobody knows whether it arrived: a person finds out, and it is never sent twice by itself', () => {
  const { o, seat, hear, clock } = desk(),
    asha = seat('counsellor', 'Asha'),
    meera = seat('manager', 'Meera'),
    sent: number[] = []
  o.deliver = (_, event) => sent.push(event)
  const write = (id: number) => {
    const { eventId } = o.send(asha, id, 'whatsapp', 'Yes, there is a hostel for girls and for boys.')
    // The office stops in the middle of it, and finds the mark when it starts again.
    clock.at += 3 * minute
    o.retry()
    return eventId
  }
  const [a, b] = [hear('Is there a hostel?'), hear('Is there a hostel?')],
    [first, second] = [write(a), write(b)]
  assert.deepEqual(sent, [first, second])
  assert.equal(queue(o, asha).work.find((s) => s.id === a)!.why!.key, 'failed')
  assert.ok(o.open(asha, a).events.find((e) => e.id === first)!.unsure)
  assert.equal(needs(o, meera).find((n) => n.key === 'lost')!.count, 2)
  assert.equal(search(o, meera, { only: 'lost' }).total, 2)

  o.nowKnown(asha, a, first, true)
  assert.deepEqual([openIds(o, a).length, o.open(asha, a).waitingSince], [0, null])
  o.nowKnown(asha, b, second, false)
  assert.equal(openIds(o, b).length, 1)
  assert.equal(o.open(asha, b).events.find((e) => e.id === second)!.unsure, undefined)
  // It is decided once, and a late "failed" from the provider doesn't open it again.
  assert.throws(() => o.nowKnown(asha, a, first, false), /known already/)
  clock.at += day
  o.retry()
  assert.deepEqual(sent, [first, second])
})

test('an unknown computer that sends nonsense is refused, and breaks nothing', async () => {
  const { app } = makeOffice()
  for (const path of ['/api/register', '/api/setup'])
    for (const body of ['{"code":{"toString":1}}', '{"publicKey":{"valueOf":1,"toString":2}}', 'null', '7', '{', '']) {
      const r = await app.fetch(new Request(`https://office${path}`, { method: 'POST', body }), {
        address: '192.168.1.20',
        setSession: () => {},
      })
      assert.ok(r.status >= 400 && r.status < 500, `${path} ${body}: ${r.status}`)
    }
})
