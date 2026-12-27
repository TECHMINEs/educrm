import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeOffice } from './helpers.ts'
import { search } from '../core/manage.ts'
import { askedByMany, byItself, filterOf, needs } from '../core/work.ts'
import { day, hour } from '../core/office.ts'

const at = Date.parse('2026-12-28T11:00:00+05:30')
function setup() {
  const { office: o, db, clock } = makeOffice()
  clock.at = at
  db.run("INSERT INTO teams (id,name) VALUES (1,'One')")
  db.run("INSERT INTO teams (id,name) VALUES (2,'Two')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager', team: number | null) => ({
    person: o.person(
      o.addPerson({ name, role, team_id: team, password: 'fixture-only', courses: ['BBA'], capacity: 300 }),
    )!,
    deviceId: 1,
    address: 'office',
    sessionPrint: '',
  })
  let phone = 9300100000
  const ask = (text: string, owner: number) => {
    const { studentId } = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: String(++phone) },
      text,
      about: { name: 'Ira', course: 'BBA', allowed: ['whatsapp'] },
    })
    o.assign(studentId, owner, 'test', clock.at, null)
    return studentId
  }
  return { o, db, clock, add, ask }
}

test('every number of open work is the length of the list that it opens, for each role', () => {
  const { o, db, add, ask } = setup()
  const asha = add('Asha', 'counsellor', 1),
    neha = add('Neha', 'counsellor', 2),
    lead = add('Rohit', 'lead', 1),
    manager = add('Meera', 'manager', null)
  for (let i = 0; i < 4; i++) ask('What is the fee for a year?', asha.person.id)
  ask('What is the fee for a year?', neha.person.id)
  const late = ask('Is there a hostel?', asha.person.id),
    papers = ask('Is there a hostel?', neha.person.id),
    alone = ask('Is there a hostel?', asha.person.id)
  db.run('UPDATE students SET waiting_since = NULL, next_at = ? WHERE id = ?', at - 2 * hour, late)
  db.run("UPDATE students SET waiting_since = NULL, stage = 'Documents' WHERE id = ?", papers)
  db.run('UPDATE students SET owner_id = NULL WHERE id = ?', alone)
  for (const v of [asha, neha, lead, manager]) {
    const list = needs(o, v)
    for (const n of list) assert.equal(search(o, v, { only: n.key }).total, n.count, `${v.person.name} ${n.key}`)
    for (const a of askedByMany(o, v, 1))
      assert.equal(search(o, v, { only: `asks:${a.topic}` }).total, a.students, `${v.person.name} ${a.topic}`)
  }
  const all = Object.fromEntries(needs(o, manager).map((n) => [n.key, n.count]))
  assert.equal(all.overdue, 1)
  assert.equal(all.papers, 1)
  assert.equal(all.nobody, 1)
  // A counsellor counts only their own students.
  assert.equal(
    needs(o, neha).find((n) => n.key === 'overdue'),
    undefined,
  )
  assert.equal(askedByMany(o, manager)[0]!.topic, 'fees')
  assert.equal(askedByMany(o, manager)[0]!.students, 5)
  db.close()
})

test('a filter that nobody knows changes nothing and never reaches the database as text', () => {
  const { o, db, add, ask } = setup()
  const manager = add('Meera', 'manager', null),
    asha = add('Asha', 'counsellor', 1)
  ask('What is the fee?', asha.person.id)
  for (const bad of ["asks:fees' OR 1=1 --", 'asks:', 'constructor', '__proto__', "waiting'"]) {
    assert.equal(filterOf(o, manager, bad), null)
    assert.equal(search(o, manager, { only: bad }).total, search(o, manager, {}).total)
  }
  db.close()
})

test('what runs by itself is counted from the records of the last seven days', () => {
  const { o, db, clock, add, ask } = setup()
  const asha = add('Asha', 'counsellor', 1)
  const count = (key: string) => byItself(o).rules.find((r) => r.key === key)!.count
  ask('What is the fee? Call me on 98111 22333', asha.person.id)
  assert.equal(count('hide'), 1)
  assert.equal(count('give'), 1)
  assert.ok(count('read') >= 1)
  assert.equal(count('stop'), 0)
  ask('STOP', asha.person.id)
  assert.equal(count('stop'), 1)
  clock.at = at + 8 * day
  for (const r of byItself(o).rules) assert.equal(r.count, 0, r.key)
  db.close()
})
