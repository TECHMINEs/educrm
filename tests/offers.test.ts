import test from 'node:test'
import assert from 'node:assert/strict'
import {
  apply,
  applicationsOf,
  mayShare,
  moveApplication,
  offers,
  pipeline,
  planApplication,
  saveOffer,
  setStep,
  stopSharing,
  wish,
} from '../core/offers.ts'
import { compareOffers, comparisonText } from '../core/university.ts'
import { finishPrivacy, askPrivacy } from '../core/law.ts'
import { queue } from '../core/manage.ts'
import { day, type Visitor } from '../core/office.ts'
import { seed } from '../core/seed.ts'
import type { Role } from '../core/types.ts'
import { makeOffice } from './helpers.ts'

/** An office that advises for several universities. All names and sums are made up. */
function adviser(on = true) {
  const w = makeOffice({ universities: on }),
    o = w.office
  const seat = (role: Role, name: string): Visitor => ({
    person: o.person(o.addPerson({ name, role, password: 'correct horse', capacity: 50 }))!,
    deviceId: 1,
    address: 'x',
    sessionPrint: '',
  })
  const meera = seat('manager', 'Meera'),
    asha = seat('counsellor', 'Asha')
  let n = 0
  const student = (about: object = {}) =>
    o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: String(9300100000 + ++n) },
      text: 'What is the fee?',
      about: { name: `Meera ${n}`, course: 'BCA', under18: false, allowed: ['whatsapp'], ...about },
    }).studentId
  const offer = (more: object = {}) =>
    saveOffer(o, meera, {
      university: 'Sahyadri Online University',
      course: 'BCA',
      mode: 'online',
      intake: 'July 2027',
      fee: 72_000,
      other: 3_000,
      room: null,
      deposit: null,
      lastDay: '2027-06-30',
      validUntil: '2027-05-31',
      source: 'Fee letter of 1 December',
      ...more,
    })
  return { ...w, o, meera, asha, student, offer }
}

test('two applications of one student live and end apart', () => {
  const { o, meera, asha, student, offer } = adviser(),
    id = student(),
    bca = wish(o, asha, id, offer()),
    bba = wish(o, asha, id, offer({ university: 'Kaveri College', course: 'BBA', mode: 'campus' }))
  for (const a of [bca, bba]) apply(o, asha, id, a)
  mayShare(o, asha, id, bba, { what: ['name'], how: 'desk', until: '2027-07-31' })
  moveApplication(o, asha, id, bba, 'sent')
  moveApplication(o, asha, id, bca, 'withdrawn', 'Chose the campus')
  const of = (x: number) => applicationsOf(o, asha, id).find((a) => a.id === x)!
  assert.deepEqual([of(bca).state, of(bba).state], ['withdrawn', 'sent'])
  // The file itself stays open, and the student is as far as the furthest of them.
  assert.equal(o.open(asha, id).stage, 'Applied')
  // A second try for the same place is a new application, and the first one keeps its end.
  const again = wish(o, asha, id, offers(o).find((x) => x.course === 'BCA')!.id)
  assert.notEqual(again, bca)
  assert.equal(of(bca).state, 'withdrawn')
  assert.throws(() => wish(o, asha, id, offers(o).find((x) => x.course === 'BBA')!.id), /already/)
  assert.ok(meera)
})

test('nothing counts as handed over without a yes for exactly this university, and a yes can end', () => {
  const { o, asha, student, offer, clock } = adviser(),
    id = student(),
    [a, b] = [wish(o, asha, id, offer()), wish(o, asha, id, offer({ university: 'Kaveri College' }))] as [
      number,
      number,
    ]
  for (const x of [a, b]) apply(o, asha, id, x)
  assert.throws(() => moveApplication(o, asha, id, a, 'sent'), /agreed that Sahyadri/)
  mayShare(o, asha, id, a, { what: ['name', 'Class 12 marksheet'], how: 'phone', until: '2027-01-31' })
  assert.throws(() => moveApplication(o, asha, id, b, 'sent'), /agreed that Kaveri/)
  moveApplication(o, asha, id, a, 'sent')
  const one = () => applicationsOf(o, asha, id).find((x) => x.id === a)!
  assert.deepEqual(one().share!.what, ['name', 'Class 12 marksheet'])
  stopSharing(o, asha, id, a)
  // What was handed over can't be taken back by a click. It is written down, and somebody has to tell the university.
  assert.deepEqual([one().share!.ended, one().state], [true, 'sent'])
  assert.match(one().next!, /Tell Sahyadri/)
  mayShare(o, asha, id, b, { what: ['name'], how: 'desk', until: '2027-01-10' })
  clock.at += 30 * day
  assert.throws(() => moveApplication(o, asha, id, b, 'sent'), /agreed that Kaveri/)
})

test('for somebody under 18, a parent has to have agreed first', () => {
  const { o, asha, student, offer } = adviser(),
    id = student({ under18: true }),
    a = wish(o, asha, id, offer())
  apply(o, asha, id, a)
  assert.throws(() => mayShare(o, asha, id, a, { what: ['name'], how: 'desk', until: '2027-07-31' }), /parent/)
})

test('what the family says and what somebody has seen are two things, and only the second makes an enrolment', () => {
  const { o, asha, student, offer } = adviser(),
    id = student(),
    a = wish(o, asha, id, offer()),
    c = wish(o, asha, id, offer({ university: 'Kaveri College', mode: 'campus' }))
  for (const x of [a, c]) apply(o, asha, id, x)
  const steps = (x: number) =>
    applicationsOf(o, asha, id)
      .find((y) => y.id === x)!
      .steps.map((s) => s.key)
  assert.ok(steps(a).includes('deb'))
  assert.ok(!steps(c).includes('deb'))
  assert.throws(() => setStep(o, asha, id, c, 'deb', 'seen'), /step/)
  mayShare(o, asha, id, a, { what: ['name'], how: 'desk', until: '2027-07-31' })
  moveApplication(o, asha, id, a, 'sent')
  moveApplication(o, asha, id, a, 'offer')
  setStep(o, asha, id, a, 'confirmed', 'said')
  assert.throws(() => moveApplication(o, asha, id, a, 'enrolled'), /seen the confirmation/)
  setStep(o, asha, id, a, 'confirmed', 'seen')
  moveApplication(o, asha, id, a, 'enrolled')
  assert.equal(o.open(asha, id).stage, 'Enrolled')
})

test('a new fee is a new offer: the application keeps the one that it was made with', () => {
  const { o, meera, asha, student, offer } = adviser(),
    first = offer(),
    id = student(),
    a = wish(o, asha, id, first),
    second = saveOffer(o, meera, { ...offers(o).find((x) => x.id === first)!, fee: 80_000 })
  assert.notEqual(second, first)
  assert.deepEqual(
    offers(o).map((x) => x.fee),
    [80_000],
  )
  const mine = applicationsOf(o, asha, id).find((x) => x.id === a)!
  assert.deepEqual([mine.offer.fee, mine.newer], [72_000, second])
  assert.throws(() => saveOffer(o, asha, { ...offers(o)[0]!, fee: 1 }))
})

test('side by side: the same things for the same year, a deposit apart, and nothing unknown as zero', () => {
  const { o, offer, clock } = adviser(),
    get = (id: number) => offers(o).find((x) => x.id === id)!,
    [a, b, c] = [
      get(offer({ university: 'A', mode: 'campus', fee: 72_000, other: 3_000, room: 30_000, deposit: 5_000 })),
      get(offer({ university: 'B', mode: 'campus', fee: 90_000, other: null, room: 40_000 })),
      get(offer({ university: 'C', mode: 'online', fee: 60_000, other: 0 })),
    ],
    r = compareOffers([a, b, c], true, clock.at)
  assert.deepEqual(
    r.map((x) => [x.total, x.complete, x.deposit]),
    [
      [105_000, true, 5_000],
      [130_000, false, null],
      [60_000, true, null],
    ],
  )
  assert.deepEqual(r[1]!.missing, ['other'])
  assert.deepEqual(compareOffers([a], false, clock.at)[0]!.total, 75_000)
  // The family reads the same: what is missing is said, in both languages, and never as nothing.
  const english = comparisonText(r, 'Ira', true, false),
    hindi = comparisonText(r, 'Ira', true, true)
  assert.match(english, /BCA, B \(on campus\): at least ₹1,30,000\. other charges not known yet/)
  assert.match(english, /a deposit of ₹5,000 comes back/)
  for (const sum of ['₹1,05,000', '₹1,30,000', '₹60,000']) assert.ok(english.includes(sum) && hindi.includes(sum), sum)
  clock.at = Date.parse('2027-06-01T10:00:00+05:30')
  // After its last day a figure is not said any more.
  assert.deepEqual(
    [compareOffers([a], true, clock.at)[0]!.total, compareOffers([a], true, clock.at)[0]!.stale],
    [null, true],
  )
})

test('a comparison in a message is checked again when it goes', () => {
  const { o, meera, asha, student, offer, clock } = adviser(),
    x = offer(),
    id = student(),
    sent: string[] = []
  o.deliver = (out) => sent.push(out.text)
  const took = [{ topic: `offer:${x}`, mark: o.markOf(`offer:${x}`) }]
  o.send(asha, id, 'whatsapp', 'BCA at Sahyadri costs ₹75,000 a year.', 'student', { took, hold: 20 * 36e5 })
  saveOffer(o, meera, { ...offers(o)[0]!, fee: 90_000 })
  clock.at += 21 * 36e5
  o.retry()
  assert.deepEqual(sent, [])
})

test('what one application needs by a day stands in the list of the day, with its name', () => {
  const { o, asha, student, offer, clock } = adviser(),
    id = student(),
    a = wish(o, asha, id, offer())
  o.db.run('UPDATE students SET waiting_since = NULL WHERE id = ?', id)
  apply(o, asha, id, a)
  planApplication(o, asha, id, a, 'Send the corrected marksheet', '2026-12-28')
  assert.deepEqual(queue(o, asha).work, [])
  clock.at = Date.parse('2026-12-28T10:00:00+05:30')
  const row = queue(o, asha).work[0]!
  assert.deepEqual(
    [row.id, row.why!.key, row.why!.about],
    [id, 'application', 'Send the corrected marksheet, BCA at Sahyadri Online University'],
  )
  moveApplication(o, asha, id, a, 'withdrawn', 'Changed their mind')
  assert.deepEqual(queue(o, asha).work, [])
})

test('students and applications are counted apart', () => {
  const { o, meera, asha, student, offer } = adviser(),
    [x, y] = [offer(), offer({ university: 'Kaveri College' })] as [number, number],
    [s, t] = [student(), student()]
  for (const [id, of] of [
    [s, x],
    [s, y],
    [t, x],
  ] as const)
    apply(o, asha, id, wish(o, asha, id, of))
  const p = pipeline(o, meera)
  assert.deepEqual([p.applications, p.students], [3, 2])
  assert.equal(p.states.find((z) => z.state === 'draft')!.count, 3)
})

test('off, there is nothing of it: no page, no section, no way in', () => {
  const { o, asha, meera, student } = adviser(false),
    id = student()
  assert.equal(o.open(asha, id).applications, null)
  assert.throws(() => wish(o, asha, id, 1), /switched on/)
  assert.throws(() => pipeline(o, meera), /switched on/)
})

test('a deleted student leaves no application behind, and another counsellor sees none', () => {
  const { o, meera, asha, student, offer } = adviser(),
    id = student(),
    a = wish(o, asha, id, offer()),
    kabir: Visitor = {
      ...asha,
      person: o.person(o.addPerson({ name: 'Kabir', role: 'counsellor', password: 'correct horse' }))!,
    }
  apply(o, asha, id, a)
  o.assign(id, asha.person.id, 'test', o.now(), meera)
  assert.throws(() => applicationsOf(o, kabir, id))
  assert.throws(() => moveApplication(o, kabir, id, a, 'withdrawn', 'x'))
  // Not through another file either.
  const other = student()
  o.assign(other, asha.person.id, 'test', o.now(), meera)
  assert.throws(() => moveApplication(o, asha, other, a, 'withdrawn', 'x'), /not found/)
  askPrivacy(o, meera, id, 'delete')
  finishPrivacy(o, meera, o.db.get('SELECT id FROM privacy_requests')!.id)
  for (const table of ['applications', 'application_steps', 'application_states', 'disclosures'])
    assert.equal(o.db.get(`SELECT count(*) AS n FROM ${table}`)!.n, 0, table)
})

test('the practice office is one college until somebody presses the switch, and then Asha has an application to work on', () => {
  for (const [n, when] of [
    [60, '2026-12-30T02:30:00+05:30'],
    [120, '2026-12-30T11:20:00+05:30'],
    [170, '2027-01-03T18:45:00+05:30'],
  ] as const) {
    const w = makeOffice(),
      o = w.office
    w.clock.at = Date.parse(when)
    seed(o, w.clock, n)
    const asha: Visitor = { person: o.person(5)!, deviceId: 1, address: 'x', sessionPrint: '' }
    assert.equal(o.settings.universities, false)
    const file = o.db.get("SELECT student_id AS id FROM events WHERE kind = 'application' LIMIT 1")!.id as number
    assert.ok(!o.open({ ...asha, person: o.person(1)! }, file).events.some((e) => e.kind === 'application'))
    o.settings.universities = true
    const p = pipeline(o, asha)
    assert.ok(p.applications >= 1 && p.rows.length >= 1, `${n} students, ${when}`)
    assert.ok(queue(o, asha).work.some((s) => s.why!.key === 'application' || s.why!.also.includes('application')))
  }
})
