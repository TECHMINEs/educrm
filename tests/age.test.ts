import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { under18In } from '../core/age.ts'
import { Refused, day, minute, type Visitor } from '../core/office.ts'
import { readers, type Config } from '../core/channels/index.ts'
import type { Outgoing } from '../core/types.ts'

function office() {
  const w = makeOffice(),
    o = w.office,
    out: Outgoing[] = []
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One')")
  const id = o.addPerson({ name: 'Asha', role: 'counsellor', team_id: 1, password: 'correct horse', courses: ['BBA'] }),
    asha: Visitor = { person: o.person(id)!, deviceId: 1, address: '192.168.1.2', sessionPrint: '' }
  o.deliver = (x, event) => {
    out.push(x)
    o.sent(event)
  }
  const says = (text: string) =>
    o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: '9810012345' },
      text,
      about: { name: 'Tara Menon', course: 'BBA', language: 'Hindi' },
    }).studentId
  return { ...w, o, out, asha, says }
}

test('the age is read only from a short, clear answer', () => {
  for (const [text, young] of [
    ['Yes', false],
    ['YES.', false],
    ['haan ji', false],
    ['हाँ', false],
    ['18', false],
    ['I am 19', false],
    ['yes i am 18', false],
    ['main 21 ka hu', false],
    ['मैं १९ साल का हूँ', false],
    ['No', true],
    ['nahi', true],
    ['नहीं', true],
    ['17', true],
    ['No, I am 17', true],
    ['under 18', true],
    ['abhi 16 saal', true],
    ['18 se kam', true],
    ['BBA ki fees kitni hai?', null],
    ['Haan, aur hostel ki fees?', null],
    ['ok', null],
    ['Is the last date 31 January or 15 February?', null],
    ['class 12 me 92% hain aur 18 May ko result aayega, tab bataunga', null],
  ] as const)
    assert.equal(under18In(text), young, text)
})

test('the student is asked for the age, and the answer is noted by itself', () => {
  const { o, out, asha, says, clock } = office() as any
  const id = says('BBA ki fees kitni hai?')
  assert.equal(o.open(asha, id).ageKnown, false)
  // Nobody asked yet, so a "yes" means something else.
  says('Yes')
  assert.equal(o.open(asha, id).ageKnown, false)
  says('BBA ki fees kitni hai?')
  assert.deepEqual(o.askAge(asha, id), { channel: 'whatsapp' })
  assert.match(out.at(-1)!.text, /18 साल/)
  assert.ok(o.open(asha, id).ageAsked)
  // The question about the fees still waits for its answer.
  assert.ok(o.open(asha, id).waitingSince)
  assert.throws(
    () => o.askAge(asha, id),
    (e) => e instanceof Refused && e.status === 429,
  )
  clock.at += 5 * minute
  says('Haan')
  const f = o.open(asha, id)
  assert.deepEqual([f.ageKnown, f.under18, f.needsParent], [true, false, false])
  assert.ok(f.events.some((e: any) => e.text === 'Said to be 18 or older'))
  assert.equal(f.suggestions[0]?.topic, 'fees', 'the fees are still the open question')
  assert.throws(
    () => o.askAge(asha, id),
    (e) => e instanceof Refused && e.status === 400,
  )
})

test('a "no" means under 18, needs a parent, and is no STOP', () => {
  const { o, asha, says, clock } = office() as any
  const id = says('Is there a hostel?')
  o.askAge(asha, id)
  clock.at += minute
  says('No')
  const f = o.open(asha, id)
  assert.deepEqual([f.ageKnown, f.under18, f.needsParent], [true, true, true])
  assert.equal(o.db.get("SELECT allowed FROM consents WHERE student_id = ? AND channel = 'whatsapp'", id).allowed, 1)
})

test('an unclear answer changes nothing, and after a day the question may go once more', () => {
  const { o, asha, says, clock } = office() as any
  const id = says('Is there a hostel?')
  o.askAge(asha, id)
  says('Why do you want to know that?')
  assert.equal(o.open(asha, id).ageKnown, false)
  clock.at += day + minute
  o.askAge(asha, id)
})

test('every suggested answer is there in the other language too', () => {
  const { o, asha, says } = office() as any
  const id = says('BBA ki fees kitni hai?'),
    [first] = o.open(asha, id).suggestions
  assert.match(first.text, /[\u0900-\u097f]/)
  assert.match(first.other, /^Hi Tara, the BBA fee/)
  assert.equal(first.hindi, true)
})

test('the question goes to nobody who wrote STOP, and not into a closed file; every step is in the log', () => {
  const { o, out, asha, says } = office() as any
  const id = says('Is there a hostel?')
  says('STOP')
  const before = out.length
  assert.throws(
    () => o.askAge(asha, id),
    (e) => e instanceof Refused && e.status === 403,
  )
  assert.equal(out.length, before)
  const other = o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9810099999' },
    text: 'BBA fees?',
    about: { name: 'Dev Das', course: 'BBA' },
  }).studentId
  o.askAge(asha, other)
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810099999' }, text: '17' })
  const log = o.db.all('SELECT action FROM log WHERE student_id = ?', other).map((r: any) => r.action)
  assert.ok(log.includes('asked for the age') && log.includes('age noted'))
  // From here on a parent has to agree first, so nothing more goes to the student.
  assert.throws(
    () => o.send(asha, other, 'whatsapp', 'Hello'),
    (e) => e instanceof Refused,
  )
})

test('law: all five requests about their data arrive from the student’s own page, each with its last day', () => {
  const { o } = office() as any
  for (const asks of ['copy', 'correct', 'delete', 'nominate', 'complaint']) {
    const { envelopes } = readers.web!(
      { provider: 'web', headers: {}, raw: JSON.stringify({ id: asks, chat: 'room.key', text: 'Please', asks }) },
      {} as Config,
    )
    assert.equal(envelopes[0]!.about?.asks, asks)
    o.receive(envelopes[0]!)
  }
  const kept = o.db.all('SELECT kind, asked_at, due_at FROM privacy_requests ORDER BY id')
  assert.deepEqual(
    kept.map((r: any) => r.kind),
    ['copy', 'correct', 'delete', 'nominate', 'complaint'],
  )
  assert.ok(kept.every((r: any) => r.due_at - r.asked_at === 90 * day))
})
