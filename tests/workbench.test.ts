import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeOffice } from './helpers.ts'
import { advise, setPresent, shareOut, sharePlan, team } from '../core/manage.ts'
import { formProblem, textProblem, MAX_TEXT } from '../core/form.ts'
import { dayInWords } from '../core/quiet.ts'
import { day } from '../core/office.ts'
import { toB64 } from '../core/crypto.ts'
import { practiceTexts } from '../core/sms.ts'
import { shortSlot } from '../core/slots.ts'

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
  db.run(
    "UPDATE students SET waiting_since = NULL, next_kind = 'call', next_at = ? WHERE id = ?",
    at + 3600_000,
    studentId,
  )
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
  assert.ok(
    today.lines.some((l) => l.includes('One student enrolled')),
    today.lines.join(' | '),
  )
  const yesterday = dayInWords(o, lead, 1)
  assert.ok(!yesterday.lines.some((l) => l.includes('when the day ended')), yesterday.lines.join(' | '))
  void y
  db.close()
})

test('incoming call pickup stores encrypted recording, logs playback, and blocks unconsented minors', () => {
  const { o, db, clock, add } = setup()
  const a = add('Asha')
  const { studentId, eventId } = o.receive({
    channel: 'call',
    kind: 'call',
    from: { phone: '9300400001' },
    providerId: 'ring-rec-1',
    about: { name: 'Kabir', course: 'BBA', ringing: true, under18: false, allowed: ['call'] },
  })
  o.assign(studentId, a.person.id, 'test', clock.at, null)
  assert.equal(o.ringing(a)?.eventId, eventId)
  o.pickup(a, studentId, eventId)
  assert.equal(o.ringing(a), null)
  // Minimal valid RIFF/WAVE header bytes.
  const wav = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20,
  ])
  const { fileId } = o.attachRecording(a, studentId, eventId, toB64(wav), 14)
  assert.ok(fileId > 0)
  const back = o.photo(a, studentId, fileId)
  assert.equal(back.type, 'audio/wav')
  assert.equal(
    db.get("SELECT count(*) AS n FROM log WHERE action = 'played call recording' AND student_id = ?", studentId)!.n,
    1,
  )
  o.endCall(a, studentId, eventId, 'Talked', 'Discussed BBA fees', 14, undefined, 'announced')
  const ev = o.open(a, studentId).events.find((e) => e.id === eventId)!
  assert.equal(ev.extra.recorded, true)
  assert.equal(ev.extra.open, false)

  // Under-18 student without parental consent must be refused.
  const minor = o.receive({
    channel: 'call',
    kind: 'call',
    from: { phone: '9300400002' },
    providerId: 'ring-rec-2',
    about: { name: 'Tara', course: 'BBA', ringing: true, under18: true, allowed: ['call'] },
  })
  o.assign(minor.studentId, a.person.id, 'test', clock.at, null)
  o.pickup(a, minor.studentId, minor.eventId)
  assert.throws(() => o.attachRecording(a, minor.studentId, minor.eventId, toB64(wav), 5), /Parental consent/)
  db.close()
})

test('DLT SMS slot template carries proposed 11:15 AM slot and links confirmation on YES reply', () => {
  const { o, db, clock, add } = setup()
  o.settings.smsTexts = practiceTexts
  const a = add('Asha')
  const { studentId, eventId } = o.receive({
    channel: 'sms',
    kind: 'message',
    from: { phone: '9300500001' },
    text: 'Please call me tomorrow at 11 AM',
    about: { name: 'Riya', course: 'BBA', under18: false, allowed: ['sms', 'whatsapp'] },
  })
  o.assign(studentId, a.person.id, 'test', clock.at, null)
  const slot = Date.parse('2026-12-29T11:15:00+05:30')
  assert.ok(shortSlot(slot).length <= 30)
  // Before proposing, callme SMS template stays hidden.
  assert.ok(!o.open(a, studentId).smsTexts!.some((t) => t.topic === 'callme'))

  o.propose(a, studentId, eventId, slot)
  const sms = o.open(a, studentId).smsTexts!.find((t) => t.topic === 'callme')
  assert.ok(sms, 'callme SMS template should appear once a slot is proposed')
  assert.ok(sms.text.includes('11:15 AM'), sms.text)
  assert.equal(o.open(a, studentId).offer?.proposed?.at, slot)

  const sent = o.send(a, studentId, 'sms', sms.text)
  assert.equal(db.get('SELECT out_event FROM proposals WHERE student_id = ?', studentId)!.out_event, sent.eventId)
  o.receive({
    channel: 'sms',
    kind: 'message',
    from: { phone: '9300500001' },
    text: 'YES',
  })
  assert.equal(o.open(a, studentId).offer?.proposed?.state, 'agreed')
  db.close()
})

test('every decision is handed on, not only the first three', () => {
  const { o, db, clock, add } = setup()
  const away = add('Asha'),
    here = add('Neha'),
    manager = o.person(o.addPerson({ name: 'Meera', role: 'manager', team_id: null, password: 'fixture-only' }))!
  const ask = (phone: string, owner: number) => {
    const { studentId } = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone },
      text: 'What is the fee?',
      about: { name: 'Ira', course: 'BBA', allowed: ['whatsapp'] },
    })
    o.assign(studentId, owner, 'test', clock.at, null)
    return studentId
  }
  ask('9300100001', away.person.id)
  db.run('UPDATE students SET waiting_since = ? WHERE id = ?', at - 5 * 3600_000, ask('9300100002', here.person.id))
  for (const phone of ['9300100003', '9300100004', '9300100005'])
    db.run("UPDATE students SET stage = 'Documents', waiting_since = NULL WHERE id = ?", ask(phone, here.person.id))
  db.run('UPDATE people SET present = 0 WHERE id = ?', away.person.id)
  o.paused = { at, copy: 'fixture' }
  const buttons = advise(o, { ...here, person: manager }).map((a) => a.button)
  assert.equal(buttons[0], 'Check it')
  for (const b of ['Review handover', 'Open the file', 'Write to them']) assert.ok(buttons.includes(b), b)
  assert.ok(buttons.length > 3)
  db.close()
})
