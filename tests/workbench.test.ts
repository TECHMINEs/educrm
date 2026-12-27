import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeOffice } from './helpers.ts'
import { advise, setPresent, shareOut, sharePlan, team } from '../core/manage.ts'
import { formProblem, textProblem, MAX_TEXT } from '../core/form.ts'
import { dayInWords } from '../core/quiet.ts'
import { day } from '../core/office.ts'

const at = Date.parse('2026-12-28T10:00:00+05:30')

function setup() {
  const { office: o, db, clock } = makeOffice()
  clock.at = at
  db.run("INSERT INTO teams (id,name) VALUES (1,'Review')")
  const add = (name: string, role: 'counsellor' | 'lead' = 'counsellor') => ({
    person: o.person(
      o.addPerson({ name, role, team_id: 1, password: 'fixture-only', courses: ['BBA'], capacity: 300 }),
    )!,
    deviceId: 1,
    address: 'office',
    sessionPrint: '',
  })
  o.deliver = (_, event) => o.sent(event, `sim-${event}`)
  return { o, db, clock, add }
}

test('call-only absent counsellor appears in team cover count and office advice', () => {
  const { o, db, clock, add } = setup()
  const a = add('Asha'),
    lead = add('Rohit', 'lead')
  add('Neha')
  const { studentId } = o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9300100001' },
    text: 'Call me today please',
    about: { name: 'Ira', course: 'BBA', allowed: ['whatsapp', 'call'] },
  })
  o.assign(studentId, a.person.id, 'test', clock.at, null)
  db.run("UPDATE students SET waiting_since = NULL, next_kind = 'call', next_at = ? WHERE id = ?", at + 3600_000, studentId)
  setPresent(o, lead, a.person.id, false)

  const row = team(o, lead).people.find((p) => p.id === a.person.id)!
  assert.equal(row.waiting, 0)
  assert.equal(row.dueToday, 1)
  assert.equal(row.cover, 1)
  assert.ok(advise(o, lead).some((x) => x.button === 'Review handover'))
  db.close()
})

test('shareOut rejects stale handover plans when availability or files change', () => {
  for (const mode of ['unchanged', 'recipient-away', 'owner-returned', 'added-file'] as const) {
    const { o, db, clock, add } = setup()
    const a = add('Asha'),
      lead = add('Rohit', 'lead')
    add('Neha')
    add('Karan')
    const make = (n: number) => {
      clock.at += 500
      const id = o.receive({
        channel: 'whatsapp',
        kind: 'message',
        from: { phone: `930020000${n}` },
        text: 'What is the BBA fee?',
        about: { name: `Student ${n}`, course: 'BBA', allowed: ['whatsapp'] },
      }).studentId
      o.assign(id, a.person.id, 'test', clock.at, null)
      return id
    }
    const id = make(1)
    setPresent(o, lead, a.person.id, false)
    const plan = sharePlan(o, lead, a.person.id)
    assert.equal(plan.moves.length, 1)
    const recipient = plan.moves[0]!.to!.id

    if (mode === 'recipient-away') setPresent(o, lead, recipient, false)
    if (mode === 'owner-returned') setPresent(o, lead, a.person.id, true)
    if (mode === 'added-file') make(2)

    if (mode === 'unchanged') {
      const r = shareOut(o, lead, a.person.id, plan.digest)
      assert.equal(r.moved, 1)
      assert.equal(db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id, recipient)
    } else {
      assert.throws(() => shareOut(o, lead, a.person.id, plan.digest), /Availability changed/)
      assert.equal(db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id, a.person.id)
      if (mode === 'owner-returned') assert.equal(Boolean(o.person(a.person.id)!.present), true)
    }
    db.close()
  }
})

test('form rejects blank and over-limit questions instead of silently slicing', () => {
  const base = { phone: '', email: 'a@example.com', allowed: ['email'], under18: false, parentPhone: '' }
  assert.ok(formProblem({ ...base, text: '   ' }))
  assert.equal(formProblem({ ...base, text: 'x'.repeat(MAX_TEXT) }), '')
  assert.ok(formProblem({ ...base, text: 'x'.repeat(MAX_TEXT + 1) }))
  assert.ok(textProblem('ह'.repeat(MAX_TEXT + 1)))
})

test('dayInWords counts unique enrolled students and labels prior-day waits truthfully', () => {
  const { o, db, clock, add } = setup()
  const a = add('Asha'),
    lead = add('Rohit', 'lead')
  clock.at = at - day
  const { studentId } = o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9300300001' },
    text: 'Fee?',
    about: { name: 'Riya', course: 'BBA', allowed: ['whatsapp'] },
  })
  o.assign(studentId, a.person.id, 'test', clock.at, null)
  const y = dayInWords(o, lead, 0)
  // Enrolled -> Offer -> Enrolled today must count as 1 student enrolled.
  clock.at = at
  o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9300300001' },
    text: 'Ready to enrol',
  })
  o.move(a, studentId, 'Enrolled')
  o.move(a, studentId, 'Offer')
  o.move(a, studentId, 'Enrolled')
  const today = dayInWords(o, lead, 0)
  assert.ok(today.lines.some((l) => l.includes('One student enrolled')), today.lines.join(' | '))
  const yesterday = dayInWords(o, lead, 1)
  assert.ok(!yesterday.lines.some((l) => l.includes('when the day ended')), yesterday.lines.join(' | '))
  void y
  db.close()
})
