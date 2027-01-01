import test from 'node:test'
import assert from 'node:assert/strict'
import type { Visitor } from '../core/office.ts'
import type { Channel } from '../core/types.ts'
import { readList } from '../core/list.ts'
import { makeOffice } from './helpers.ts'

/** A list from a fair or a portal. Every row has one outcome, all outcomes together are the list, and nothing is written that was not shown before. */
function intake() {
  const w = makeOffice(),
    o = w.office,
    v: Visitor = {
      person: o.person(o.addPerson({ name: 'Meera', role: 'manager', password: 'correct horse' }))!,
      deviceId: 1,
      address: 'x',
      sessionPrint: '',
    }
  o.addPerson({ name: 'Asha', role: 'counsellor', password: 'correct horse', capacity: 400 })
  const go = (rows: object[], allowed: Channel[] = ['email'], trial = false) => {
    w.clock.at += 1000
    return o.bringIn(v, 'School fair', allowed, rows, trial)
  }
  const students = () => o.db.get('SELECT count(*) AS n FROM students')!.n as number
  return { ...w, o, v, go, students }
}
const total = (r: ReturnType<ReturnType<typeof intake>['go']>) =>
  r.added + r.known + r.unusable.length + r.nameless.length + r.noWay.length + r.noYes.length

test('looking at a list first says exactly what bringing it in then does, and writes nothing', () => {
  const { go, students, o } = intake()
  go([{ name: 'Ana Rao', email: 'ana@example.com', course: 'BBA' }])
  const rows = [
      { name: 'Ana Rao', email: 'ana@example.com', course: 'BBA' },
      { name: 'Kavi Nair', email: 'kavi@example.com', course: 'MBA' },
      { name: 'Kavi Nair', email: 'kavi@example.com', course: 'MBA' },
      { name: 'Raj', email: '', course: 'BCA' },
      { name: '', email: 'nobody@example.com' },
      { name: 'Ila', phone: '98003 11111' },
    ],
    before = [students(), o.db.get('SELECT max(id) AS id FROM events')!.id],
    seen = go(rows, ['email'], true)
  assert.deepEqual([students(), o.db.get('SELECT max(id) AS id FROM events')!.id], before)
  assert.deepEqual([seen.added, seen.known, seen.unusable, seen.nameless, seen.noWay], [1, 2, ['Raj'], [5], ['Ila']])
  assert.equal(total(seen), rows.length)
  assert.deepEqual(go(rows), seen)
  assert.equal(students(), 2)
})

test('nobody is taken in for a channel that the list has no contact for', () => {
  const { go, students } = intake(),
    r = go([{ name: 'Only Email', email: 'only@example.com' }], ['call'])
  assert.deepEqual([r.added, r.noWay, students()], [0, ['Only Email'], 0])
  assert.equal(go([{ name: 'Only Email', email: 'only@example.com' }], ['call', 'email']).added, 1)
})

test('a known student whom the list names for another course is shown to a person, once', () => {
  const { go, o, v } = intake()
  go([{ name: 'Ana Rao', email: 'ana@example.com', course: 'BBA' }])
  const other = [{ name: 'Ana Rao', email: 'ana@example.com', course: 'MBA' }],
    r = go(other),
    id = o.db.get('SELECT id FROM students')!.id as number,
    said = () => o.open(v, id).events.filter((e) => e.kind === 'list' && /MBA/.test(e.text)).length
  assert.deepEqual([r.known, r.otherCourse.length, r.otherCourse[0]!.id], [1, 1, id])
  assert.equal(o.db.get('SELECT course FROM students')!.course, 'BBA')
  assert.equal(said(), 1)
  go(other)
  assert.equal(said(), 1)
})

test('a list that stopped half way goes on without anybody twice, and a STOP in between holds', () => {
  const { go, o, students } = intake(),
    rows = Array.from({ length: 30 }, (_, i) => ({ name: `Case ${i}`, email: `case${i}@example.com` }))
  go(rows.slice(0, 20))
  o.receive({
    channel: 'email',
    kind: 'message',
    from: { email: 'case3@example.com' },
    text: 'STOP',
    about: { verified: true },
  })
  const r = go(rows)
  assert.deepEqual([r.added, r.known, students()], [10, 20, 30])
  const id = o.db.get(
    "SELECT s.id FROM students s JOIN consents c ON c.student_id = s.id WHERE c.allowed = 0 AND c.channel = 'email' AND c.how LIKE 'Wrote %'",
  )!.id
  assert.equal(o.facts(id).ways.find((w) => w.channel === 'email')!.ok, false)
})

test('the list says for each student whether they agreed, and to what', () => {
  const { go, o } = intake(),
    r = go(
      [
        { name: 'Yes', phone: '98003 11111', email: 'y@example.com', agreed: 'Yes' },
        { name: 'Only Mail', phone: '98003 11112', email: 'm@example.com', agreed: 'Email only' },
        { name: 'No', phone: '98003 11113', agreed: 'No' },
        { name: 'Never', phone: '98003 11114', agreed: 'do not call' },
        { name: 'Blank', phone: '98003 11115', agreed: '' },
      ],
      ['whatsapp', 'email'],
    ),
    ways = (name: string) => {
      const s = o.db.all('SELECT * FROM students').find((x) => o.name(x) === name)!
      return o
        .facts(s.id)
        .ways.filter((w) => w.ok && ['whatsapp', 'email', 'sms'].includes(w.channel))
        .map((w) => w.channel)
    }
  assert.deepEqual([r.added, r.noYes], [2, ['No', 'Never', 'Blank']])
  assert.deepEqual([ways('Yes'), ways('Only Mail')], [['whatsapp', 'email'], ['email']])
})

test('two of one family are two students, and somebody sees that they share a phone', () => {
  const { go } = intake(),
    r = go(
      [
        { name: 'Ira Kapoor', phone: '98003 11111' },
        { name: 'Neel Kapoor', phone: '98003 11111' },
      ],
      ['whatsapp'],
    )
  assert.deepEqual([r.added, r.family], [2, 1])
})

test('columns are found by their names, and a roll number is no phone number', () => {
  const r = readList(
    '\ufeffRoll number,Student Name,Father mobile,Mobile,Consent\n17,"Joshi, Kavya",98003 11110,98003 11111,yes\n18,गौरी,,98003 11112,no',
  )
  assert.ok(r.good)
  assert.deepEqual(r.rows, [
    { name: 'Joshi, Kavya', phone: '98003 11111', agreed: 'yes' },
    { name: 'गौरी', phone: '98003 11112', agreed: 'no' },
  ])
  assert.equal(readList('Roll number,Name\n17,Kavya').good, false)
})
