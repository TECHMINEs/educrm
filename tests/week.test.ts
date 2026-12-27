import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { search } from '../core/manage.ts'
import { weekOf } from '../core/week.ts'
import { seed } from '../core/seed.ts'
import type { Visitor } from '../core/office.ts'

/** The week at one look. It is Monday, 28 December 2026, 10:30. */
const at = (day: string, time: string) => Date.parse(`${day}T${time}:00+05:30`)
function world() {
  const w = makeOffice(),
    o = w.office
  w.clock.at = at('2026-12-28', '10:30')
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One'), (2, 'Two')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager', team: number | null): Visitor => ({
      person: o.person(
        o.addPerson({ name, role, team_id: team, password: 'long enough 1', courses: ['BBA'], capacity: 50 }),
      )!,
      deviceId: 1,
      address: 'x',
      sessionPrint: '',
    }),
    asha = add('Asha', 'counsellor', 1),
    bala = add('Bala', 'counsellor', 2),
    lead = add('Rohit', 'lead', 1),
    boss = add('Meera', 'manager', null)
  o.deliver = (_, e) => o.sent(e, `x${e}`)
  let n = 0
  const file = (name: string, v = asha, text = 'What is the fee?') => {
    w.clock.at += 1000
    const id = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: `98100500${10 + n++}` },
      text,
      about: { name, course: 'BBA', allowed: ['whatsapp', 'call'] },
    }).studentId
    o.assign(id, v.person.id, 'test', w.clock.at, null)
    return id
  }
  return { ...w, o, asha, bala, lead, boss, file }
}
const seen = (w: ReturnType<typeof weekOf>) => w.days.flatMap((d) => d.list.map((x) => `${d.date} ${x.name}`))

test('everybody sees the plans of the students they may open, and nobody else’s', () => {
  const { o, asha, bala, lead, boss, file } = world(),
    a = file('Riya S'),
    b = file('Kabir D', bala)
  o.next(asha, a, 'Call Riya', at('2026-12-30', '15:00'), 'call')
  o.next(bala, b, 'Send the sheet', at('2027-01-02', '12:00'))
  assert.deepEqual(seen(weekOf(o, asha)), ['2026-12-30 Riya S'])
  assert.deepEqual(seen(weekOf(o, bala)), ['2027-01-02 Kabir D'])
  assert.deepEqual(seen(weekOf(o, lead)), ['2026-12-30 Riya S'])
  assert.deepEqual(seen(weekOf(o, boss)), ['2026-12-30 Riya S', '2027-01-02 Kabir D'])
  // The look stands in the log like any other list, and no contact is in it.
  assert.ok(
    o.db.get("SELECT 1 FROM log WHERE action = 'saw list' AND detail = 'Week' AND person_id = ?", lead.person.id),
  )
  assert.doesNotMatch(JSON.stringify(weekOf(o, boss)), /98100|enc|phone/)
})
test('a week begins on Monday, knows closed days, and turns over New Year', () => {
  const { o, asha, clock } = world()
  o.settings.hours = { ...o.settings.hours, off: [{ day: '2027-01-01', name: 'New Year' }] }
  const w = weekOf(o, asha)
  assert.equal(w.days[0]!.date, '2026-12-28')
  assert.deepEqual(
    w.days.map((d) => d.open),
    [true, true, true, true, false, true, false],
  )
  assert.equal(w.days[4]!.off, 'New Year')
  assert.equal(weekOf(o, asha, 1).days[0]!.date, '2027-01-04')
  assert.equal(weekOf(o, asha, Number('nonsense')).days[0]!.date, '2026-12-28')
  clock.at = at('2027-01-03', '23:50')
  assert.equal(weekOf(o, asha).days[0]!.date, '2026-12-28')
})
test('an offered time waits for a yes, and then it is a call. Two at once are marked', () => {
  const { o, asha, clock, file } = world(),
    id = file('Riya S', asha, 'Please call me tomorrow at 11 AM'),
    event = o.open(asha, id).offer!.event,
    when = at('2026-12-29', '11:15')
  o.send(asha, id, 'whatsapp', o.propose(asha, id, event, when).text)
  let [x] = weekOf(o, asha).days[1]!.list
  assert.ok(x!.asked && x!.at === when)
  clock.at += 60_000
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone: '9810050010' }, text: 'Yes' })
  o.settlePlan(asha, id, event, true, { how: 'reply', at: when })
  ;[x] = weekOf(o, asha).days[1]!.list
  assert.ok(!x!.asked && x!.what === 'call' && !x!.clash)
  const other = file('Kabir D')
  o.db.run("UPDATE students SET next_at = ?, next_kind = 'visit' WHERE id = ?", when + 5 * 60_000, other)
  assert.deepEqual(
    weekOf(o, asha).days[1]!.list.map((y) => y.clash),
    [true, true],
  )
  // What was planned for last week and never done is not forgotten.
  o.db.run('UPDATE students SET next_at = ? WHERE id = ?', at('2026-12-24', '12:00'), other)
  assert.equal(weekOf(o, asha).before, 1)
  assert.deepEqual(seen(weekOf(o, asha, -1)), ['2026-12-24 Kabir D'])
})
test('the practice office has calls and visits in its week, and none of them clash', () => {
  const w = makeOffice({ practice: true })
  w.clock.at = at('2026-12-28', '11:20')
  seed(w.office, w.clock, 170)
  const boss: Visitor = { person: w.office.person(1)!, deviceId: 1, address: 'x', sessionPrint: '' },
    all = weekOf(w.office, boss).days.flatMap((d) => d.list)
  assert.ok(all.some((x) => x.what === 'call') && all.some((x) => x.what === 'visit'))
  assert.ok(!all.some((x) => x.clash))
})
test('the search takes words in any order, courses, cities by both names and the number, and never a phone', () => {
  const { o, asha, boss, file } = world(),
    add = (name: string, course: string, city: string) => {
      const id = file(name)
      o.db.run('UPDATE students SET course = ?, city = ? WHERE id = ?', course, city, id)
      return id
    },
    riya = add('Riya Sharma', 'B.Tech CSE', 'Gurgaon'),
    maria = add("Maria D'Souza", 'BCA', 'Bengaluru'),
    hindi = add('रिया शर्मा', 'BCA', 'Gurgaon'),
    ref = (o.db.get('SELECT ref FROM students WHERE id = ?', riya)!.ref as string).slice(2),
    find = (text: string, v = asha) =>
      search(o, v, { text })
        .students.map((s) => s.id)
        .sort()
  for (const text of [
    'riya',
    'sharma riya',
    'RIYA  SHARMA',
    'btech',
    'b.tech',
    'B Tech',
    'riya btech',
    `S-${ref}`,
    `s${ref}`,
    ref,
  ])
    assert.deepEqual(find(text), [riya], text)
  for (const text of ['dsouza', "d'souza", 'souza maria']) assert.deepEqual(find(text), [maria], text)
  assert.deepEqual(find('bangalore bca'), [maria])
  assert.deepEqual(find('gurugram'), [riya, hindi])
  assert.deepEqual(find('रिया'), [hindi])
  for (const text of ['9810050010', '98100', 'xyz', 'riya bca', '-', '.']) assert.deepEqual(find(text), [], text)
  // The one who is called so stands first.
  add('Bca Verma', 'BBA', 'Delhi')
  assert.equal(search(o, boss, { text: 'bca' }).students[0]!.name, 'Bca Verma')
  const [, bala] = [asha, world().bala]
  assert.deepEqual(search(o, { ...bala, person: { ...bala.person, id: 99 } }, { text: 'riya' }).students, [])
})
test('a messy list still gives the right course, language, city and number', () => {
  const { o, boss } = world()
  const done = o.bringIn(
    boss,
    'Fair',
    ['whatsapp'],
    [
      { name: 'RIYA SHARMA', phone: '9810012345.0', course: 'btech', city: 'gurugram', language: 'hindi' },
      {
        name: 'kabir das',
        phone: '9810012346 / 9810012347',
        course: 'Bachelor of Computer Applications',
        city: ' NEW DELHI ',
        language: 'हिंदी',
      },
      { name: 'Ira McDonald', phone: '98100-12348', course: 'mba' },
      { name: 'S. Rao', phone: '+91 98100 12349', course: 'Law' },
      { name: 'Nobody', phone: '9.81001E+09' },
    ],
  )
  assert.deepEqual([done.added, done.unusable], [4, ['Nobody']])
  assert.deepEqual(
    o.db.all('SELECT * FROM students ORDER BY id').map((s) => {
      const b = o.brief(s)
      return [b.name, b.course, b.city, b.language].join(' | ')
    }),
    [
      'Riya Sharma | B.Tech CSE | Gurgaon | Hindi',
      'Kabir Das | BCA | New Delhi | Hindi',
      'Ira McDonald | MBA |  | English',
      'S. Rao | Law |  | English',
    ],
  )
})
test('one look at the week of a whole office doesn’t use up the names of an hour', () => {
  const w = makeOffice({ practice: true })
  w.clock.at = at('2026-12-28', '11:20')
  seed(w.office, w.clock, 1200)
  const boss: Visitor = { person: w.office.person(1)!, deviceId: 1, address: 'x', sessionPrint: '' },
    week = weekOf(w.office, boss),
    names = week.days.flatMap((d) => d.list)
  assert.ok(names.length <= 70 && week.days.some((d) => d.more > 0))
  // Today, what is still to come is shown before what has been.
  const today = week.days[0]!
  assert.ok(today.list.some((x) => x.at > week.now))
  // Only the names that were shown stand in the log.
  const listed = w.db.get(
    "SELECT x.ids FROM listed x JOIN log l ON l.id = x.log_id WHERE l.detail = 'Week' ORDER BY l.id DESC",
  )!
  assert.deepEqual(
    JSON.parse(listed.ids as string),
    [...new Set(names.map((x) => x.id))].sort((a, b) => a - b),
  )
  weekOf(w.office, boss, 0, false)
  weekOf(w.office, boss, 1)
})
