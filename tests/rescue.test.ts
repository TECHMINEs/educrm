import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { rescueOf, type Action, type Case, type Group } from '../core/rescue.ts'
import { setPresent } from '../core/manage.ts'
import { specimen } from '../core/specimen.ts'
import { unknownDelivery, type Visitor } from '../core/office.ts'
import { seed } from '../core/seed.ts'

/** Monday, 28 December 2026, 17:15. Applications for the BBA close at 18:00, and the office is open until 18:30. */
const at = (day: string, time: string) => Date.parse(`${day}T${time}:00+05:30`),
  noon = at('2026-12-28', '12:00'),
  now = at('2026-12-28', '17:15'),
  six = at('2026-12-28', '18:00'),
  minute = 60_000
const doc = 'Class 12 marksheet'
function world(cutoff: number | null = six) {
  const w = makeOffice(),
    o = w.office
  w.clock.at = noon
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One'), (2, 'Two')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager', team: number | null): Visitor => ({
      person: o.person(
        o.addPerson({ name, role, team_id: team, password: 'long enough 1', courses: ['BBA'], capacity: 20 }),
      )!,
      deviceId: 1,
      address: 'x',
      sessionPrint: '',
    }),
    asha = add('Asha', 'counsellor', 1),
    bala = add('Bala', 'counsellor', 1),
    lead = add('Rohit', 'lead', 1),
    otherLead = add('Priya', 'lead', 2),
    boss = add('Meera', 'manager', null),
    out: number[] = []
  let answer: 'ok' | 'unknown' = 'ok'
  o.deliver = (_, e) => {
    out.push(e)
    if (answer === 'ok') o.sent(e, `p${e}`)
    else o.notSent(e, unknownDelivery, true)
  }
  if (cutoff) o.set(boss, { cutoffs: [{ course: 'BBA', intake: '2027', at: cutoff }] })
  const say = (text: string, more: object = {}) => {
      w.clock.at += minute
      return o.receive({
        channel: 'whatsapp',
        kind: 'message',
        from: { phone: '9810070001' },
        text,
        about: { name: 'Ira K', course: 'BBA', allowed: ['whatsapp', 'email'] },
        ...more,
      })
    },
    send = (text: string, more: object = {}) => {
      w.clock.at += minute
      return o.send(asha, id, 'whatsapp', text, 'student', more).eventId
    },
    id = say('What is the BBA fee?').studentId
  o.assign(id, asha.person.id, 'test', w.clock.at, null)
  const photo = () => {
    say(doc, { photos: [{ type: 'image/jpeg', data: Buffer.from(specimen, 'base64') }] })
    return o.paperStates(id).find((p) => p.kind === doc)!.newest!
  }
  return {
    ...w,
    o,
    asha,
    bala,
    lead,
    otherLead,
    boss,
    out,
    id,
    say,
    send,
    photo,
    provider: (x: typeof answer) => (answer = x),
  }
}
type World = ReturnType<typeof world>
const answered = (w: World) => w.send('The BBA fee is ₹1,85,000 a year.')
/** What the package expects of each case: the group, what is open, what to do, and how many files are seen. */
const cases: [string, Group | 'hidden', number, Action | null, (w: World) => Visitor | void, (number | null)?][] = [
  [
    'partial',
    'office',
    2,
    'Open questions',
    (w) => {
      w.say('What is the last date for applications?')
      w.say('Is there a hostel?')
      w.send('Yes, there is a hostel.')
    },
  ],
  [
    'duplicate',
    'office',
    1,
    'Open questions',
    (w) => {
      answered(w)
      for (let i = 0; i < 2; i++) w.say('What is the last date?', { providerId: 'same' })
    },
  ],
  [
    'handoff',
    'office',
    2,
    'Open questions',
    (w) => {
      w.say('What is the last date?')
      w.o.assign(w.id, w.bala.person.id, 'handed over', w.clock.at, w.boss)
      return w.bala
    },
  ],
  [
    'old-owner',
    'hidden',
    0,
    null,
    (w) => {
      w.say('What is the last date?')
      w.o.assign(w.id, w.bala.person.id, 'handed over', w.clock.at, w.boss)
      return w.asha
    },
  ],
  ['wrong-team', 'hidden', 0, null, (w) => w.otherLead],
  [
    'no-owner',
    'office',
    1,
    'Assign',
    (w) => {
      for (const p of [w.asha, w.bala]) setPresent(w.o, w.boss, p.person.id, false)
      w.o.give(w.id)
    },
  ],
  [
    'uncertain',
    'receipt',
    1,
    'Check receipt',
    (w) => {
      w.provider('unknown')
      answered(w)
    },
  ],
  [
    'queued',
    'receipt',
    1,
    'Check schedule',
    (w) => {
      w.clock.at = now - 5 * minute
      w.send('The BBA fee is ₹1,85,000 a year.', { hold: 20 * minute })
    },
  ],
  [
    'failure',
    'office',
    1,
    'Review failure',
    (w) => {
      w.o.status({ channel: 'whatsapp', providerId: `p${answered(w)}`, status: 'failed' })
    },
  ],
  [
    'late-success',
    'hidden',
    0,
    null,
    (w) => {
      const e = answered(w)
      w.o.status({ channel: 'whatsapp', providerId: `p${e}`, status: 'failed' })
      w.o.status({ channel: 'whatsapp', providerId: `p${e}`, status: 'delivered' })
    },
  ],
  [
    'correct',
    'family',
    1,
    'View request',
    (w) => {
      answered(w)
      const { text } = w.o.paperAgain(w.asha, w.id, doc, 'glare', w.photo())
      w.send(text)
    },
  ],
  [
    'received',
    'office',
    1,
    'Review document',
    (w) => {
      answered(w)
      const { text } = w.o.paperAgain(w.asha, w.id, doc, 'glare', w.photo())
      w.send(text)
      w.photo()
    },
  ],
  [
    'guardian',
    'office',
    1,
    'Review permissions',
    (w) => {
      answered(w)
      w.db.run('UPDATE students SET under18 = 1, age_known = 1 WHERE id = ?', w.id)
    },
  ],
  [
    'withdrawn',
    'office',
    1,
    'Review permissions',
    (w) => {
      w.db.run('UPDATE consents SET allowed = 0 WHERE student_id = ?', w.id)
      for (const c of ['call', 'video'])
        w.db.run(
          'INSERT OR REPLACE INTO consents (student_id, channel, allowed, at, how) VALUES (?,?,0,?,?)',
          w.id,
          c,
          noon,
          'Wrote STOP ALL',
        )
    },
  ],
  ['expired', 'passed', 1, 'Review file', () => {}, now - minute],
  ['future', 'hidden', 0, null, () => {}, now + 25 * 60 * minute],
  ['missing', 'hidden', 0, null, () => {}, null],
  ['closed', 'hidden', 0, null, (w) => void w.o.move(w.asha, w.id, 'Closed', 'Joined another college')],
  [
    'complete',
    'hidden',
    0,
    null,
    (w) => {
      w.say('What is the last date?')
      w.say('Is there a hostel?')
      answered(w)
      w.send('The last date is 31 January.')
      w.send('Yes, there is a hostel.')
    },
  ],
  ['last-shift', 'office', 1, 'Open questions', () => {}, at('2026-12-29', '09:00')],
]
for (const [name, group, open, action, make, cutoff] of cases)
  test(`deadline rescue: ${name}`, () => {
    const w = world(cutoff === undefined ? six : cutoff),
      who = make(w) ?? w.boss
    w.clock.at = now
    const before = w.out.length,
      closed = rescueOf(w.o, who),
      r = rescueOf(w.o, who, true),
      x = r.cases?.[0] as Case | undefined
    assert.deepEqual(
      [x?.group ?? 'hidden', x?.open ?? 0, x?.action ?? null, r.cases?.length ?? 0],
      [group, open, action, group === 'hidden' ? 0 : 1],
    )
    // The line above the list counts the same files, and gives no name away.
    assert.equal(closed.files + closed.later + closed.passed, r.cases?.length ?? 0)
    assert.ok(!('cases' in closed) && !JSON.stringify(closed).includes('Ira'))
    // Nothing goes out, whoever looks.
    w.o.retry()
    assert.equal(w.out.length, before)
    if (name === 'last-shift' || name === 'partial') assert.equal(r.next!.sessions, 1)
    if (x) assert.deepEqual([r.groups[x.group], Object.values(r.groups).reduce((a, b) => a + b)], [1, 1])
    if (x) assert.ok(!/98100|phone|_enc/.test(JSON.stringify(r)))
  })
test('every name in the list is in the log, and the first line is not', () => {
  const w = world()
  w.clock.at = now
  const seen = () => w.db.get("SELECT count(*) AS n FROM log WHERE action = 'saw list' AND detail = 'Deadline'")!.n
  rescueOf(w.o, w.lead)
  assert.equal(seen(), 0)
  rescueOf(w.o, w.lead, true)
  assert.equal(seen(), 1)
  assert.deepEqual(
    JSON.parse(
      w.db.get("SELECT x.ids FROM listed x JOIN log l ON l.id = x.log_id WHERE l.detail = 'Deadline'")!.ids as string,
    ),
    [w.id],
  )
})
test('a file with several things to do is one line, and it goes when the last is done', () => {
  const w = world()
  w.say('What is the last date?')
  w.say('Is there a hostel?')
  const look = () => {
    const r = rescueOf(w.o, w.boss, true)
    return [r.files, r.cases![0]?.open]
  }
  assert.deepEqual(look(), [1, 3])
  answered(w)
  assert.deepEqual(look(), [1, 2])
  w.send('The last date is 31 January.')
  w.send('Yes, there is a hostel.')
  assert.deepEqual(look(), [0, undefined])
  // What is asked after the deadline is ordinary work.
  w.clock.at = six + 10 * minute
  w.say('What documents do you need?')
  assert.equal(rescueOf(w.o, w.boss).passed, 0)
})
test('only a manager sets a deadline, to the minute, one for each course', () => {
  const w = world(null)
  for (const bad of [
    [{ course: 'Law', at: six }],
    [{ course: 'BBA', at: 'soon' }],
    [
      { course: 'BBA', at: six },
      { course: 'BBA', at: six + 1 },
    ],
  ])
    assert.throws(() => w.o.set(w.boss, { cutoffs: bad }), JSON.stringify(bad))
  w.o.set(w.boss, { cutoffs: [{ course: 'BBA', intake: '2027', at: six }] })
  assert.deepEqual([w.o.settings.cutoffs![0]!.by, w.o.settings.cutoffs![0]!.at], ['Meera', six])
})
test('the practice office has a made-up deadline within a day, whenever somebody opens it, and says so', () => {
  for (const t of [
    at('2026-12-28', '11:20'),
    at('2026-12-28', '17:40'),
    at('2026-12-28', '19:30'),
    at('2026-12-28', '00:10'),
  ]) {
    const w = makeOffice({ practice: true })
    w.clock.at = t
    seed(w.office, w.clock, 170)
    const boss: Visitor = { person: w.office.person(1)!, deviceId: 1, address: 'x', sessionPrint: '' },
      r = rescueOf(w.office, boss, true)
    assert.ok(r.next!.madeUp && r.next!.at > t + 29 * minute && r.next!.at <= t + 24 * 60 * minute)
    assert.ok(r.files > 0 && r.cases!.length <= 12)
    // The lead of the first team sees one of each kind.
    const lead: Visitor = { ...boss, person: w.office.person(2)! },
      { groups } = rescueOf(w.office, lead)
    assert.ok(groups.office > 0 && groups.receipt === 1 && groups.family === 1, new Date(t).toISOString())
  }
})
test('on a day when nobody is here any more, it says so', () => {
  const w = world(at('2026-12-29', '09:00'))
  w.clock.at = now
  assert.equal(rescueOf(w.o, w.boss).next!.sessions, 1)
  w.clock.at = at('2026-12-28', '19:00')
  assert.equal(rescueOf(w.o, w.boss).next!.sessions, 0)
  w.o.set(w.boss, { cutoffs: [{ course: 'BBA', intake: '2027', at: at('2026-12-29', '12:00') }] })
  assert.equal(rescueOf(w.o, w.boss).next!.sessions, 1)
  w.clock.at = at('2026-12-28', '12:30')
  assert.equal(rescueOf(w.o, w.boss).next!.sessions, 2)
})
test('with two deadlines, the headline counts the nearer one, and nothing that is due later', () => {
  const w = world(null)
  w.o.set(w.boss, {
    cutoffs: [
      { course: 'BBA', intake: '2027', at: six },
      { course: 'BCA', intake: '2027', at: six - 60 * minute },
    ],
  })
  for (const [phone, course] of [
    ['9810070002', 'BCA'],
    ['9810070003', 'BBA'],
  ])
    w.say('What is the last date?', { from: { phone }, about: { name: 'X Y', course, allowed: ['whatsapp'] } })
  w.clock.at = at('2026-12-28', '16:00')
  const r = rescueOf(w.o, w.boss, true)
  assert.deepEqual([r.next!.course, r.files, r.later, r.cases!.length], ['BCA', 1, 2, 3])
  assert.equal(r.groups.office, 3)
  // An hour later the first has passed, and the other leads.
  w.clock.at = at('2026-12-28', '17:15')
  const s = rescueOf(w.o, w.boss)
  assert.deepEqual([s.next!.course, s.files, s.later, s.passed], ['BBA', 2, 0, 1])
})
