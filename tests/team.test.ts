import test from 'node:test'
import assert from 'node:assert/strict'
import { cancelLeave, isOff, leaves, planLeave } from '../core/leave.ts'
import { needs, byItself } from '../core/work.ts'
import { search, setPresent, team } from '../core/manage.ts'
import { hour, minute, type Visitor } from '../core/office.ts'
import { markOf, passes, passOn } from '../core/passon.ts'
import type { Role } from '../core/types.ts'
import { makeOffice } from './helpers.ts'

/** Friday, 1 January 2027. The Monday after it is a holiday in this office. */
const at = (day: number, clock: string) => Date.parse(`2027-01-0${day}T${clock}:00+05:30`)
function office(minutes = 15, pass = false) {
  const w = makeOffice({
      hours: { days: [1, 2, 3, 4, 5], from: 9 * 60 + 30, to: 18 * 60, off: [{ day: '2027-01-04', name: 'Holiday' }] },
      firstAnswer: { minutes, pass },
    }),
    o = w.office
  w.clock.at = at(1, '10:00')
  for (const name of ['Commerce', 'Science']) o.db.run('INSERT INTO teams (name) VALUES (?)', name)
  const seat = (role: Role, name: string, team = 1, capacity = 50): Visitor => ({
    person: o.person(
      o.addPerson({
        name,
        role,
        team_id: team,
        password: 'correct horse',
        languages: ['English'],
        courses: ['BBA'],
        capacity,
      }),
    )!,
    deviceId: 1,
    address: 'x',
    sessionPrint: '',
  })
  let n = 0
  const hear = (owner?: Visitor, more: object = {}) => {
    n++
    const id = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: String(9300100000 + n) },
      text: 'What is the fee?',
      about: { name: `Student ${n}`, course: 'BBA', under18: false, allowed: ['whatsapp', 'call'], ...more },
    }).studentId
    if (owner) o.assign(id, owner.person.id, 'test', w.clock.at, owner)
    return id
  }
  const owner = (id: number) => o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id as number
  return { ...w, o, seat, hear, owner }
}

test('the minutes for a first answer count only while the office is open', () => {
  const { o, clock, seat, hear } = office(),
    asha = seat('counsellor', 'Asha')
  seat('counsellor', 'Kabir')
  clock.at = at(1, '17:54')
  const id = hear(asha)
  for (const [when, n] of [
    [at(1, '18:30'), 0],
    [at(4, '12:00'), 0],
    [at(5, '09:38'), 0],
    [at(5, '09:39') - 1000, 0],
    [at(5, '09:39'), 1],
    [at(5, '09:39') + 1000, 1],
  ] as const) {
    clock.at = when
    assert.equal(passes(o).moves.length, n, new Date(when).toISOString())
  }
  assert.deepEqual([passes(o).moves[0]!.id, passes(o).moves[0]!.minutes], [id, 15])
})

test('without the switch it is only shown; with it, the office does it once and only while it is open', () => {
  const { o, clock, seat, hear, owner } = office(),
    asha = seat('counsellor', 'Asha'),
    kabir = seat('counsellor', 'Kabir'),
    id = hear(asha)
  clock.at += 20 * minute
  assert.equal(passOn(o), 0)
  assert.equal(owner(id), asha.person.id)
  o.settings.firstAnswer.pass = true
  const now = clock.at
  clock.at = at(1, '20:00')
  assert.equal(passOn(o), 0)
  clock.at = now
  assert.equal(passOn(o), 1)
  assert.equal(owner(id), kabir.person.id)
  assert.equal(passOn(o), 0)
  assert.equal(byItself(o).rules.find((r) => r.key === 'pass')!.count, 1)
  // It says in the file why it moved.
  assert.match(
    o
      .open(kabir, id)
      .events.filter((e) => e.kind === 'given')
      .at(-1)!.text,
    /No first answer for 20 minutes/,
  )
})

test('three people at most, never back to somebody who had the student, and then the team lead hears of it once', () => {
  const { o, clock, seat, hear, owner } = office(15, true),
    asha = seat('counsellor', 'Asha'),
    rohit = seat('lead', 'Rohit'),
    had = [asha.person.id]
  for (const name of ['Kabir', 'Neha', 'Omar']) seat('counsellor', name)
  const id = hear(asha)
  for (let i = 0; i < 2; i++) {
    clock.at += 15 * minute
    assert.equal(passOn(o), 1)
    assert.ok(!had.includes(owner(id)))
    had.push(owner(id))
  }
  clock.at += 15 * minute
  assert.equal(passOn(o), 0)
  assert.equal(owner(id), had[2])
  const { stuck } = passes(o)
  assert.deepEqual([stuck.length, stuck[0]!.why], [1, '3 people had this student, and nobody answered'])
  assert.equal(needs(o, rohit).find((n) => n.key === 'stuck')!.count, 1)
  assert.equal(search(o, rohit, { only: 'stuck' }).total, 1)
})

test('nobody loses a student with whom something is happening, or who had an answer before', () => {
  const { o, clock, seat, hear } = office(),
    asha = seat('counsellor', 'Asha')
  const [talks, wrote, booked, known, free] = Array.from({ length: 5 }, () => hear(asha)) as [
    number,
    number,
    number,
    number,
    number,
  ]
  o.db.run('UPDATE students SET first_reply_at = ? WHERE id = ?', clock.at, known)
  clock.at += 14 * minute
  o.call(asha, talks)
  o.send(asha, wrote, 'whatsapp', 'I will look it up.', 'student', { hold: hour, covers: [] })
  o.db.run("UPDATE students SET next_at = ?, next_kind = 'call' WHERE id = ?", clock.at + hour, booked)
  // Somebody who came in is spoken to, not passed on.
  const here = hear(asha)
  o.receive({
    channel: 'walkin',
    kind: 'visit',
    from: { phone: String(9300100006) },
    text: 'Is here',
    about: { name: 'Student 6' },
  })
  // He joins now, so none of them was ever his.
  seat('counsellor', 'Kabir')
  clock.at += 16 * minute
  assert.deepEqual(
    passes(o).moves.map((m) => m.id),
    [free],
  )
  assert.ok(![...passes(o).moves, ...passes(o).stuck].some((m) => [here, known].includes(m.id)))
})

test('an answer between looking and pressing changes the plan, and nothing moves', () => {
  const { o, clock, seat, hear, owner } = office(),
    asha = seat('counsellor', 'Asha'),
    rohit = seat('lead', 'Rohit'),
    [a, b] = [hear(asha), hear(asha)] as [number, number],
    kabir = seat('counsellor', 'Kabir')
  clock.at += 20 * minute
  const mark = markOf(passes(o, 1).moves)
  o.send(asha, a, 'whatsapp', 'The fee is in the sheet that I send you.')
  assert.throws(() => passOn(o, { v: rohit, mark }), /look again/)
  assert.deepEqual([owner(a), owner(b)], [asha.person.id, asha.person.id])
  assert.equal(passOn(o, { v: rohit, mark: markOf(passes(o, 1).moves) }), 1)
  assert.deepEqual([owner(a), owner(b)], [asha.person.id, kabir.person.id])
  // A person pressed the button, so it is not counted as done by the office.
  assert.equal(byItself(o).rules.find((r) => r.key === 'pass')!.count, 0)
})

test('nobody with room: the student stays, and a team never reaches into another one', () => {
  const { o, clock, seat, hear, owner } = office(15, true),
    asha = seat('counsellor', 'Asha'),
    science = seat('lead', 'Sana', 2)
  seat('counsellor', 'Kabir', 1, 0)
  seat('counsellor', 'Tara', 2)
  const id = hear(asha)
  clock.at += 30 * minute
  assert.equal(passOn(o), 0)
  assert.equal(owner(id), asha.person.id)
  assert.equal(passes(o).stuck[0]!.why, 'No colleague has room')
  assert.deepEqual(team(o, science).first.stuck, [])
})

test('a day off counts from its first minute: no new student, no offered hour, and the team lead sees what was agreed', () => {
  const { o, clock, seat, hear, owner } = office(),
    asha = seat('counsellor', 'Asha'),
    rohit = seat('lead', 'Rohit'),
    id = hear(asha)
  o.next(asha, id, 'Call', at(5, '11:00'), 'call')
  const plan = { person: asha.person.id, from: '2027-01-05', to: '2027-01-06' },
    seen = planLeave(o, rohit, plan, true)
  assert.deepEqual(
    seen.students.map((s) => [s.id, s.appointment]),
    [[id, true]],
  )
  assert.deepEqual(leaves(o, null), [])
  planLeave(o, rohit, plan)
  const kabir = seat('counsellor', 'Kabir')
  assert.deepEqual(planLeave(o, rohit, { person: kabir.person.id, from: '2027-01-06' }, true).others, ['Asha'])
  // Today she is here, and the promise stands until somebody takes care of it.
  assert.equal(team(o, rohit).people.find((p) => p.name === 'Asha')!.present, true)
  assert.throws(() => o.next(asha, id, 'Call', at(6, '11:00'), 'call'), /Asha has a day off then/)
  assert.equal(o.open(asha, id).clash!.off, true)
  clock.at = at(5, '09:30')
  assert.equal(team(o, rohit).people.find((p) => p.name === 'Asha')!.present, false)
  assert.equal(owner(hear()), kabir.person.id)
  // She came in all the same. Only today counts as worked.
  setPresent(o, rohit, asha.person.id, true)
  assert.equal(team(o, rohit).people.find((p) => p.name === 'Asha')!.present, true)
  assert.ok(isOff(o, asha.person.id, at(6, '12:00')))
  cancelLeave(o, rohit, leaves(o, null)[0]!.id)
  assert.ok(!isOff(o, asha.person.id, at(6, '12:00')))
})

test('half a day is half a day, and only the own team can be planned', () => {
  const { o, seat } = office(),
    asha = seat('counsellor', 'Asha'),
    other = seat('lead', 'Sana', 2),
    rohit = seat('lead', 'Rohit')
  planLeave(o, rohit, { person: asha.person.id, from: '2027-01-05', part: 'second' })
  assert.deepEqual(
    ['10:00', '13:29', '13:30', '17:00'].map((c) => isOff(o, asha.person.id, at(5, c))),
    [false, false, true, true],
  )
  assert.throws(() => planLeave(o, other, { person: asha.person.id, from: '2027-01-05' }), /not in your team/)
  assert.throws(() => planLeave(o, asha, { person: asha.person.id, from: '2027-01-05' }))
  for (const [from, to] of [
    ['2027-01-06', '2027-01-05'],
    ['2026-12-01', '2026-12-02'],
    ['tomorrow', ''],
    ["2027-01-05' OR 1=1", ''],
  ])
    assert.throws(() => planLeave(o, rohit, { person: asha.person.id, from: from!, to: to! }), /first and the last day/)
})
