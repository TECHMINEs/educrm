import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { closedSince, daysOff, inWords, isOpen, opensNext } from '../core/hours.ts'
import * as manage from '../core/manage.ts'
import type { Visitor } from '../core/office.ts'

const india = (day: string, time: string) => Date.parse(`${day}T${time}:00+05:30`)
const week = { days: [1, 2, 3, 4, 5, 6], from: 570, to: 1110 }

test('on a holiday nobody is here, and the next working day is named', () => {
  const h = { ...week, off: [{ day: '2027-01-26', name: 'Republic Day' }] },
    noon = india('2027-01-26', '12:00')
  assert.ok(isOpen(week, noon))
  assert.ok(!isOpen(h, noon))
  assert.equal(opensNext(h, noon), india('2027-01-27', '09:30'))
  // The evening before promises Wednesday, not tomorrow.
  const evening = india('2027-01-25', '20:00')
  assert.equal(inWords(opensNext(week, evening)!, evening, false), 'tomorrow from 9:30 AM')
  assert.equal(inWords(opensNext(h, evening)!, evening, false), 'on Wednesday from 9:30 AM')
  // One night and one holiday are one closed time: whoever writes twice gets one reply.
  assert.equal(closedSince(h, noon), india('2027-01-25', '18:30'))
})
test('after a long break the date is named as well, because the day alone would be the wrong one', () => {
  const off = Array.from({ length: 10 }, (_, i) => ({
      day: `2027-03-${String(i + 1).padStart(2, '0')}`,
      name: 'Holi',
    })),
    now = india('2027-03-01', '11:00'),
    opens = opensNext({ ...week, off }, now)!
  assert.equal(opens, india('2027-03-11', '09:30'))
  assert.equal(inWords(opens, now, false), 'on Thursday, 11 March from 9:30 AM')
  assert.match(inWords(opens, now, true), /^गुरुवार, 11 मार्च 9:30 बजे से$/)
})
test('only real dates come into the list, each once and in order', () => {
  assert.deepEqual(
    daysOff([
      { day: '2027-08-15', name: 'Independence Day' },
      { day: '2027-02-30', name: 'no such day' },
      { day: '2027-01-26', name: ' Republic Day ' },
      { day: '2027-08-15', name: 'twice' },
      { day: 'tomorrow' },
      null,
    ]),
    [
      { day: '2027-01-26', name: 'Republic Day' },
      { day: '2027-08-15', name: 'twice' },
    ],
  )
  assert.deepEqual(daysOff('nonsense'), [])
})

const office = () => {
  const w = makeOffice(),
    o = w.office,
    as = (role: 'manager' | 'counsellor', name: string): Visitor => ({
      person: o.person(
        o.addPerson({
          name,
          role,
          team_id: null,
          languages: ['English'],
          courses: ['BBA'],
          capacity: 40,
          password: 'long enough 1',
        }),
      )!,
      deviceId: 1,
      address: '192.168.1.20',
      sessionPrint: '',
    })
  return { ...w, o, manager: as('manager', 'Meera K'), asha: as('counsellor', 'Asha V') }
}
test('no call is planned for a holiday, and a student who writes then learns when somebody is back', () => {
  const { o, clock, manager, asha } = office()
  clock.at = india('2027-01-25', '11:00')
  o.set(manager, {
    hours: { ...week, off: [{ day: '2027-01-26', name: 'Republic Day' }] },
    closed: { on: true, english: 'Hi {name}, we are back {when}.', hindi: 'नमस्ते {name}, {when} बात करते हैं।' },
  })
  const write = (text: string) =>
    o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: '9810040001' },
      text,
      about: { name: 'Riya S', course: 'BBA' },
    }).studentId
  const id = write('Please call me tomorrow at 11')
  o.assign(id, asha.person.id, 'test', clock.at, null)
  assert.equal(o.open(asha, id).offer?.closed, true, 'the wish falls on a closed day')
  clock.at = india('2027-01-26', '10:00')
  write('Is somebody there?')
  const said = o.open(asha, id).events.map((e) => e.text)
  assert.ok(
    said.some((t) => /we are back tomorrow from 9:30 AM/.test(t ?? '')),
    said.join(' | '),
  )
})
test('the numbers over the list count what the other choices leave, and never more than somebody may see', () => {
  const { o, clock, manager, asha } = office()
  const ids = ['Riya', 'Ira', 'Dev'].map(
    (name, i) =>
      o.receive({
        channel: 'whatsapp',
        kind: 'message',
        from: { phone: `981004010${i}` },
        text: 'Hello',
        about: { name: `${name} S`, course: i === 2 ? 'MBA' : 'BBA' },
      }).studentId,
  )
  o.assign(ids[0]!, asha.person.id, 'test', clock.at, null)
  o.db.run('UPDATE students SET owner_id = NULL WHERE id <> ?', ids[0]!)
  o.db.run("UPDATE students SET stage = 'Applied' WHERE id = ?", ids[1]!)
  const n = (r: { stages: { stage: string; count: number }[] }) =>
    Object.fromEntries(r.stages.filter((x) => x.count).map((x) => [x.stage, x.count]))
  assert.deepEqual(n(manage.search(o, manager, {})), { New: 2, Applied: 1 })
  assert.deepEqual(n(manage.search(o, manager, { course: 'BBA' })), { New: 1, Applied: 1 })
  // A chosen stage narrows the list, not the numbers above it.
  const applied = manage.search(o, manager, { stage: 'Applied' })
  assert.equal(applied.total, 1)
  assert.deepEqual(n(applied), { New: 2, Applied: 1 })
  assert.deepEqual(n(manage.search(o, manager, { text: 'ira', stage: 'New' })), { Applied: 1 })
  assert.deepEqual(n(manage.search(o, asha, {})), { New: 1 })
})
