import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { seed } from '../core/seed.ts'
import { onlyCourtesy } from '../core/courtesy.ts'
import { replyTo, thanks } from '../core/practice-reply.ts'
import type { Visitor } from '../core/office.ts'

/** In the practice office a made-up student writes back. */
function world() {
  const w = makeOffice({ practice: true }),
    o = w.office
  w.clock.at = Date.parse('2026-12-28T11:00:00+05:30')
  seed(o, w.clock, 170)
  const opened = o.now(),
    asha: Visitor = { person: o.person(5)!, deviceId: 1, address: '192.168.1.24', sessionPrint: '' }
  o.deliver = (_, e) => o.sent(e, `practice-${e}`)
  const find = (name: string) =>
    o.db.all('SELECT id FROM students WHERE owner_id = 5').find((s) => o.open(asha, s.id).name === name)!.id as number
  const say = (id: number, topic: string) => {
    const f = o.open(asha, id),
      r = o.send(asha, id, 'whatsapp', f.suggestions.find((x) => x.topic === topic)!.text)
    w.clock.at += 10_000
    return r
  }
  const back = (id: number) => {
    const e = o.db.get(
        "SELECT id FROM events WHERE student_id = ? AND direction = 'out' ORDER BY id DESC LIMIT 1",
        id,
      )!.id,
      r = replyTo(o, e, opened)
    if (r) {
      o.receive({
        channel: r.channel,
        kind: 'message',
        from: { phone: o.practiceContact(id, 'phone', 'student')! },
        text: r.text,
      })
      w.clock.at += 10_000
    }
    return r
  }
  return { ...w, o, asha, opened, find, say, back }
}
const open = (o: any, id: number) =>
  o.db
    .all('SELECT DISTINCT topic FROM questions WHERE student_id = ? AND done_at IS NULL', id)
    .map((q: any) => q.topic)
    .sort()

test('Ira asks for what is still open, and says thank you when nothing is', () => {
  const w = world(),
    ira = w.find('Ira Kapoor'),
    before = open(w.o, ira)
  assert.ok(before.includes('hostel') && before.length === 3)
  w.say(ira, 'hostel')
  assert.match(w.back(ira)!.text, /^Thank you! And what is/)
  assert.deepEqual(
    open(w.o, ira),
    before.filter((t: string) => t !== 'hostel'),
    'asking again opens nothing new',
  )
  for (const t of open(w.o, ira)) {
    w.say(ira, t)
    w.back(ira)
  }
  assert.deepEqual(open(w.o, ira), [])
  assert.equal(
    w.o.db.get('SELECT waiting_since FROM students WHERE id = ?', ira)!.waiting_since,
    null,
    'thanks closes the talk',
  )
})
test('Somebody who writes in Hinglish answers in Hinglish', () => {
  const w = world(),
    riya = w.find('Riya Sharma')
  w.say(riya, 'hostel')
  const r = w.back(riya)
  if (r) assert.match(r.text, /dhanyavaad|thank you ji|Samajh/i)
})
test('Nobody answers for a student whom the visitor plays, nor when somebody wrote meanwhile', () => {
  const w = world(),
    id = w.o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: '+919800555111' },
      text: 'BBA fee?',
    }).studentId
  w.clock.at += 1000
  const owner = w.o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id,
    v = { ...w.asha, person: w.o.person(owner)! }
  w.o.send(v, id, 'whatsapp', w.o.open(v, id).suggestions[0]!.text)
  const last = () =>
    w.o.db.get("SELECT id FROM events WHERE student_id = ? AND direction = 'out' ORDER BY id DESC LIMIT 1", id)!.id
  assert.equal(replyTo(w.o, last(), w.opened), null)
  const ira = w.find('Ira Kapoor')
  w.say(ira, 'hostel')
  const e = w.o.db.get(
    "SELECT id FROM events WHERE student_id = ? AND direction = 'out' ORDER BY id DESC LIMIT 1",
    ira,
  )!.id
  w.o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: w.o.practiceContact(ira, 'phone', 'student')! },
    text: 'Hello?',
  })
  assert.equal(replyTo(w.o, e, w.opened), null)
})
test('Every thank you closes the talk, also after an offer', () => {
  for (const t of Object.values(thanks).flat()) assert.ok(onlyCourtesy(t, true), t)
})
