import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { Reader } from '../core/reader.ts'
import { amounts, comparison, stillSays } from '../core/estimate.ts'
import { openBetween } from '../core/hours.ts'
import { openDb } from '../server/sqlite.ts'
import { prepare } from '../core/db.ts'
import { seed } from '../core/seed.ts'
import { queue } from '../core/manage.ts'
import type { Visitor } from '../core/office.ts'
import type { Channel } from '../core/types.ts'

/** What the office still owes a student after a reply. */
const india = (day: string, time: string) => Date.parse(`${day}T${time}:00+05:30`)
function world(at = india('2026-12-28', '10:30')) {
  const w = makeOffice(),
    o = w.office
  w.clock.at = at
  const asha: Visitor = {
    person: o.person(
      o.addPerson({
        name: 'Asha V',
        role: 'counsellor',
        team_id: null,
        languages: ['English', 'Hindi'],
        courses: ['BBA'],
        capacity: 60,
        password: 'long enough 1',
      }),
    )!,
    deviceId: 1,
    address: '192.168.1.20',
    sessionPrint: '',
  }
  const out: string[] = []
  o.deliver = (m, e) => {
    out.push(m.text)
    o.sent(e, `x-${e}`)
  }
  const hear = (text: string, phone = '9810020001', channel: Channel = 'whatsapp') => {
    w.clock.at += 60_000
    const id = o.receive({
      channel,
      kind: 'message',
      from:
        channel === 'email'
          ? { email: 'riya@example.com' }
          : { phone, email: phone === '9810020001' ? 'riya@example.com' : undefined },
      text,
      about: { name: 'Riya S', course: 'BBA', allowed: ['whatsapp', 'email'] },
    }).studentId
    o.assign(id, asha.person.id, 'test', w.clock.at, null)
    return id
  }
  const open = (id: number) => o.open(asha, id).questions.map((q) => [q.topic, q.subject].filter(Boolean).join(' '))
  return { ...w, o, asha, out, hear, open }
}

test('two questions in one sentence are two, and one question with two nouns is one', () => {
  const r = new Reader(),
    asks = (x: string) =>
      r
        .asks(x)
        .filter((t) => !['callme', 'parent'].includes(t))
        .sort()
        .join(' ')
  for (const [text, want] of [
    ['Total fees and is hostel available?', 'fees hostel'],
    ['Bhaiya BBA ki fees aur admission ki last date bata do', 'deadline fees'],
    ['Hostel kitne ka hai aur placement kaisa hai?', 'hostel placement'],
    ['fee?hostel?', 'fees hostel'],
    ['Fees, hostel, placement details please', 'fees hostel placement'],
    ['हॉस्टल मिलेगा क्या?स्कॉलरशिप भी है?', 'hostel scholarship'],
    ['12वीं में 65% है, एडमिशन मिलेगा क्या और फीस कितनी लगेगी', 'eligibility fees'],
    ['My son has passed class 12 and wants to know the fee', 'fees'],
    // One thing, whatever words join in it.
    ['What is the hostel fee?', 'hostel'],
    ['Hostel for boys and girls?', 'hostel'],
    ['Is the hostel safe and clean?', 'hostel'],
    ['Class 10 and 12 documents', 'documents'],
    ['Can I pay the fees in two or three parts?', 'fees'],
    ['Payment kar diya aur receipt nahi mili', 'payment'],
    ['I already paid the fee and need a receipt', 'payment'],
    ['Thanks and good morning', ''],
    // Named only to say no to it.
    ['No hostel, just the tuition fees please', 'fees'],
    ['Hostel nahi chahiye, bas fees bata dijiye', 'fees'],
    ['मुझे हॉस्टल नहीं चाहिए, सिर्फ फीस बताइए', 'fees'],
    ['I do not need a hostel. What is the fee for BCA?', 'fees'],
  ] as const)
    assert.equal(asks(text), want, text)
  // The very words, so that they can be marked in the conversation.
  assert.equal(
    r.where('Papa bhi aayenge. Hostel ki fees kitni hai? Kal milte hain.').get('hostel'),
    'Hostel ki fees kitni hai?',
  )
  assert.equal(r.where('Fees kitni hai aur hostel hai kya?').get('fees'), 'Fees kitni hai')
})
test('a question that nobody can sort stays open beside one that is answered', () => {
  const { o, asha, hear, open } = world(),
    id = hear('Is there a gym in the campus? What is the last date?')
  assert.deepEqual(open(id), ['deadline', 'other'])
  o.send(asha, id, 'whatsapp', o.open(asha, id).suggestions.find((x) => x.topic === 'deadline')!.text)
  assert.deepEqual(open(id), ['other'])
  assert.ok(o.open(asha, id).waitingSince)
  // "How are you?" is nothing that somebody has to look up.
  assert.deepEqual(open(hear('How are you? What is the fee?', '9810020002')), ['fees'])
})
test('the fee of one course leaves the question about the other one open', () => {
  const { o, asha, hear, open } = world(),
    id = hear('What is the BCA fee?')
  hear('And for MBA, how much is the fee?')
  assert.deepEqual(open(id), ['fees BCA', 'fees MBA'])
  const s = o.open(asha, id).suggestions.find((x) => x.topic === 'fees')!
  assert.deepEqual(s.courses, ['BCA', 'MBA'])
  assert.match(s.text, /BCA: ₹1,60,000\nMBA: ₹3,90,000/)
  assert.doesNotMatch(s.text, /BBA|1,85,000/)
  o.send(asha, id, 'whatsapp', 'MBA is 3.9 lakh a year.')
  assert.deepEqual(open(id), ['fees BCA'])
  // A sum without a course, with one question left, is meant for it. The application stays what it was.
  o.send(asha, id, 'whatsapp', 'It is ₹1,60,000.')
  assert.deepEqual(open(id), [])
  assert.equal(o.open(asha, id).course, 'BBA')
})
test('a course is known however it is written, also in Hindi letters', () => {
  const { hear, open } = world()
  for (const [i, [text, want]] of (
    [
      ['बीसीए की फीस कितनी है?', 'fees BCA'],
      ['एमबीए की फीस?', 'fees MBA'],
      ['बी.कॉम की फीस बताइए', 'fees B.Com'],
      ['बी टेक की फीस कितनी है', 'fees B.Tech CSE'],
      ['btech ki fees', 'fees B.Tech CSE'],
      ['B.C.A. fee please', 'fees BCA'],
      ['बीए डिज़ाइन की फीस?', 'fees BA Design'],
      // Words that only begin like letters, and the course of the application.
      ['एक साल की फीस कितनी है?', 'fees'],
      ['बीबीए की फीस कितनी है?', 'fees BBA'],
      ['काम के बाद फीस पूछनी है, कितनी है?', 'fees'],
    ] as const
  ).entries())
    assert.deepEqual(open(hear(text, `98100300${10 + i}`)), [want], text)
})
test('one message about two courses is two questions, in every language, also about who may apply', () => {
  const { o, asha, hear, open } = world()
  for (const [i, text] of ['BCA and MBA fees?', 'BCA और MBA की फीस कितनी है?'].entries()) {
    const id = hear(text, `981002001${i}`)
    assert.deepEqual(open(id), ['fees BCA', 'fees MBA'], text)
    o.send(asha, id, 'whatsapp', o.open(asha, id).suggestions.find((x) => x.topic === 'fees')!.text)
    assert.deepEqual(open(id), [], text)
  }
  const id = hear('Who is eligible for BCA and B.Tech CSE?', '9810020019'),
    s = o.open(asha, id).suggestions.find((x) => x.topic === 'eligibility')!
  assert.match(s.text, /BCA: .+\nB\.Tech CSE: .*Physics/)
  // The list of answers speaks of the course that was asked about, also when something else came after it.
  const later = hear('What is the BCA fee?', '9810020018')
  hear('Is there a hostel?', '9810020018')
  assert.match(o.open(asha, later).answers.find((a) => a.topic === 'fees')!.text, /BCA fee is ₹1,60,000/)
})
test('the reply by night answers its own question, and yesterday’s stays for a person', () => {
  const { o, clock, hear, open, out } = world(india('2026-12-28', '18:10'))
  o.settings.closed = { ...o.settings.closed, on: true, answer: true }
  const id = hear('What is the BCA fee?')
  clock.at = india('2026-12-28', '19:00')
  hear('What is the MBA fee?', '9810020001', 'email')
  assert.match(out.at(-1)!, /MBA fee is ₹3,90,000/)
  assert.deepEqual(open(id), ['fees BCA'])
  // Built again from the messages, it comes to the same.
  o.db.run('DELETE FROM questions')
  o.recallQuestions()
  assert.deepEqual(open(id), ['fees BCA'])
  // Two courses at once are for a person, and so is what was named only to say no to it.
  hear('Fee for BCA and MBA?', '9810020005')
  assert.doesNotMatch(out.at(-1)!, /₹/)
  hear('Hostel nahi chahiye, sirf fees batao', '9810020006')
  assert.doesNotMatch(out.at(-1)!, /hostel/i)
})
test('an office from before keeps its questions, and learns whose they are', () => {
  const db = openDb(':memory:')
  prepare(db)
  db.run('DROP TABLE questions')
  db.run(
    'CREATE TABLE questions (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, event_id INTEGER NOT NULL, topic TEXT NOT NULL, at INTEGER NOT NULL, done_at INTEGER, done_event INTEGER, done_by INTEGER, UNIQUE (event_id, topic))',
  )
  db.run("INSERT INTO questions (id, student_id, event_id, topic, at) VALUES (7, 1, 3, 'fees', 5)")
  prepare(db)
  assert.deepEqual(
    { ...db.get('SELECT id, event_id, topic, subject, at FROM questions')! },
    { id: 7, event_id: 3, topic: 'fees', subject: '', at: 5 },
  )
  db.run("INSERT INTO questions (student_id, event_id, topic, subject, at) VALUES (1, 3, 'fees', 'MBA', 5)")
  prepare(db)
  assert.equal(db.get('SELECT count(*) AS n FROM questions')!.n, 2)
})

/** Tuesday 29 December, 11:15 in the morning, was kept free and offered. */
const eleven15 = india('2026-12-29', '11:15')
function offered(replies: string[], change: (t: string) => string = (t) => t) {
  const w = world(),
    { o, asha } = w,
    id = w.hear('Please call me tomorrow at 11 AM'),
    event = o.open(asha, id).offer!.event,
    r = o.send(asha, id, 'whatsapp', change(o.propose(asha, id, event, eleven15).text))
  for (const x of replies) w.hear(x)
  let saved = true
  try {
    o.settlePlan(asha, id, event, true, { how: 'reply', at: eleven15 })
  } catch {
    saved = false
  }
  return { ...w, id, saved, unlinked: r.unlinked, state: saved ? 'saved' : o.open(asha, id).offer?.proposed?.state }
}
test('only a yes to the very time that was sent becomes an appointment', () => {
  for (const replies of [
    ['Yes'],
    ['ji haan'],
    ['No problem, 11:15 is fine'],
    ['koi baat nahi'],
    ['No', 'Actually 11:15 is fine'],
    ['Yes', 'What are the fees?'],
  ])
    assert.ok(offered(replies).saved, replies.join(' / '))
  for (const replies of [
    ['No'],
    ['Yes', 'Please postpone our call'],
    ['ok', 'can we reschedule'],
    ['haan', 'baad mein baat karte hain'],
    ['हाँ', 'समय बदल दीजिए'],
    ['23:15 works for me'],
    ['11:15 pm is fine'],
    ['Wednesday 11:15 is fine'],
    ['4 pm is fine'],
  ])
    assert.ok(!offered(replies).saved, replies.join(' / '))
})
test('a photo or a voice message without words is no yes', () => {
  for (const extra of [{ photos: [{ type: 'image/jpeg', data: new Uint8Array(400) }] }, { media: ['m1'] }, {}]) {
    const w = world(),
      id = w.hear('Please call me tomorrow at 11 AM'),
      event = w.o.open(w.asha, id).offer!.event
    w.o.send(w.asha, id, 'whatsapp', w.o.propose(w.asha, id, event, eleven15).text)
    w.clock.at += 60_000
    w.o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810020001' }, text: '', ...extra })
    assert.throws(() => w.o.settlePlan(w.asha, id, event, true, { how: 'reply', at: eleven15 }))
    assert.equal(w.o.open(w.asha, id).offer!.proposed!.state, 'offered')
  }
})
test('words that were changed by hand offer nothing, and whoever sent them is told', () => {
  for (const [from, to] of [
    ['Tuesday, 29 December', 'Wednesday, 30 December'],
    ['11:15 AM', '11:15 PM'],
    ['11:15', '11:45'],
    ['11:15 AM on Tuesday, 29 December', '11:15 AM or 4:30 PM on Tuesday, 29 December'],
  ] as const) {
    const r = offered(['Yes'], (t) => t.replace(from, to))
    assert.ok(!r.saved && r.unlinked, to)
  }
  // Other words around the same time are fine, and so is the same time said more simply.
  for (const change of [
    (t: string) => `${t}\nWarm regards, Asha`,
    () => 'Hi Riya, shall we talk tomorrow at 11:15 AM?',
  ]) {
    const r = offered(['Yes'], change)
    assert.ok(r.saved && !r.unlinked)
  }
})
test('a comparison may be said in other words, and not the wrong way round', () => {
  const q = { course: 'BBA', total: 185000, other: 'BCA', otherTotal: 160000 }
  for (const x of [
    'BCA is ₹25,000 less for the same items.',
    'BCA is cheaper than BBA by ₹25,000.',
    'BBA is ₹25,000 more.',
    'BCA की फ़ीस ₹25,000 कम है।',
    'BBA से BCA ₹25,000 सस्ता है।',
  ])
    assert.equal(comparison(x, q), 'right', x)
  for (const x of [
    'BCA is ₹25,000 more for the same items.',
    'BBA is 25,000 cheaper than BCA.',
    'इन्हीं चीज़ों के लिए BCA ₹25,000 ज़्यादा है।',
  ])
    assert.equal(comparison(x, q), 'wrong', x)
  assert.equal(comparison('The difference to BCA is ₹25,000.', q), 'unclear')
  assert.equal(comparison('BCA is ₹20,000 less.', q), 'none')
  assert.equal(comparison('BCA costs the same for these items.', { ...q, otherTotal: 185000 }), 'right')
  // The year and the course belong to the figure.
  const e = { course: 'BBA', year: '2027-28', lines: [{ key: 'tuition' as const, amount: 185000 }], total: 185000 }
  assert.ok(stillSays('One year of BBA in 2027-28: ₹1,85,000', e))
  assert.ok(!stillSays('One year of BBA in 2028-29: ₹1,85,000', e))
  assert.ok(!stillSays('One year of MBA in 2027-28: ₹1,85,000', e))
  assert.deepEqual(amounts('₹1,60,000, 160000, 1.6 lakh, 160k and 1.6 लाख'), [160000, 160000, 160000, 160000, 160000])
})
test('a long wait over a weekend is told apart from the time in which somebody could have answered', () => {
  const h = { days: [1, 2, 3, 4, 5, 6], from: 570, to: 1110 },
    from = india('2026-12-26', '18:25'),
    to = india('2026-12-28', '09:40')
  assert.equal(openBetween(h, from, to), 15 * 60_000)
  assert.equal(openBetween({ ...h, off: [{ day: '2026-12-28', name: '' }] }, from, to), 5 * 60_000)
  assert.equal(openBetween(h, to, from), 0)
})
test('the two families of the demo want the same hour, whenever somebody opens it', () => {
  for (const at of [
    india('2026-12-28', '00:12'),
    india('2026-12-28', '19:30'),
    india('2027-01-02', '15:00'),
    india('2027-01-25', '12:00'),
  ]) {
    const w = makeOffice({ practice: true })
    w.clock.at = at
    seed(w.office, w.clock, 170)
    const v: Visitor = { person: w.office.person(5)!, deviceId: 1, address: 'x', sessionPrint: '' },
      find = (name: string) => w.office.open(v, queue(w.office, v).waiting.find((x) => x.name === name)!.id),
      riya = find('Riya Sharma')
    assert.equal(riya.offer!.closed, false)
    w.office.settlePlan(v, riya.id, riya.offer!.event, true)
    assert.equal(find('Ananya Agarwal').offer!.busy, true, new Date(at).toISOString())
  }
})
