import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { Refused, day, hour, minute, type Visitor } from '../core/office.ts'
import { under18In } from '../core/age.ts'
import { formProblem, phoneFits } from '../core/form.ts'
import * as law from '../core/law.ts'
import * as manage from '../core/manage.ts'
import { middle } from '../core/manage.ts'
import { readers, writers } from '../core/channels/index.ts'
import { drafts, mayResume } from '../web/src/drafts.ts'
import { MemoryBox, threeDays } from '../letterbox/app.ts'
import { Post } from '../server/post.ts'
import { letterKeys } from '../server/keys.ts'
import { random } from '../core/crypto.ts'
import { seal } from '../core/seal.ts'
import type { Channel, Envelope, Outgoing } from '../core/types.ts'

/** What a second code review of revision 17d0f71 found, each with the behaviour that is right. */
function office() {
  const w = makeOffice(),
    o = w.office,
    out: (Outgoing & { event: number })[] = []
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager'): Visitor => ({
    person: o.person(
      o.addPerson({
        name,
        role,
        team_id: role === 'manager' ? null : 1,
        password: 'correct horse',
        courses: ['BBA'],
      }),
    )!,
    deviceId: 1,
    address: '192.168.1.2',
    sessionPrint: '',
  })
  const asha = add('Asha', 'counsellor'),
    lead = add('Rohit', 'lead'),
    manager = add('Meera', 'manager')
  o.deliver = (x, event) => {
    out.push({ ...x, event })
  }
  const says = (text: string, phone = '9810012345', more: Partial<Envelope> = {}) =>
      o.receive({ channel: 'whatsapp', kind: 'message', from: { phone }, text, ...more }),
    student = (phone = '9810012345', about: Envelope['about'] = {}) => {
      const id = says('What does BBA cost?', phone, { about: { name: 'Riya S', course: 'BBA', ...about } }).studentId
      o.assign(id, asha.person.id, 'test', w.clock.at, null)
      return id
    },
    row = (id: number) => w.db.get('SELECT * FROM students WHERE id = ?', id)!,
    allowed = (id: number, c: Channel) => o.facts(id).ways.find((x) => x.channel === c)!.ok,
    asked = (phone = '9810012345') => {
      const id = student(phone)
      o.askAge(asha, id)
      o.sent(out.at(-1)!.event, `p-${out.length}`)
      w.clock.at += minute
      return id
    }
  return { ...w, o, out, asha, lead, manager, says, student, row, allowed, asked }
}
const refused = (code: string) => (e: unknown) => e instanceof Refused && e.code === code

test('A1: a note stays a note, and a message keeps its receiver, its way, its file and its hour', () => {
  const ways = [
    { channel: 'whatsapp', ok: true },
    { channel: 'email', ok: false },
  ]
  drafts.keepNote(1, 'INTERNAL')
  drafts.showNote(1, true)
  assert.equal(drafts.message(1), undefined)
  assert.equal(drafts.wasNote(1), true)
  const d = { text: 'Hello', to: 'parent' as const, channel: 'whatsapp' as const, sheet: 3, later: 1000 }
  drafts.keepMessage(1, d)
  assert.deepEqual(drafts.message(1), d)
  assert.equal(drafts.note(1), 'INTERNAL')
  assert.equal(drafts.note(2), '')
  // It goes on only where it was going: the parent's WhatsApp, not the student's.
  assert.equal(mayResume(d, ways, []), false)
  assert.equal(mayResume(d, [], ways), true)
  assert.equal(mayResume({ ...d, channel: 'email' }, [], ways), false)
  drafts.clear()
  assert.deepEqual([drafts.message(1), drafts.note(1), drafts.wasNote(1)], [undefined, '', false])
})
test('A1: what is taken back comes with its receiver and its way', () => {
  const { o, asha, student } = office(),
    id = student(),
    { eventId } = o.send(asha, id, 'whatsapp', 'Good morning', 'student', { hold: 15 * hour })
  assert.deepEqual(o.takeBack(asha, id, eventId), {
    text: 'Good morning',
    channel: 'whatsapp',
    to: 'student',
    sheet: 0,
  })
})

test('A2: only a bare answer is an age; a STOP or a wish about data beside it always counts', () => {
  for (const [text, stops] of [
    ['I am 18. STOP ALL', true],
    ['Yes. Stop all', true],
    ['हाँ। मुझे मैसेज मत भेजो', true],
    ['No', false],
  ] as const) {
    const w = office(),
      id = w.asked()
    const held = w.o.send(w.asha, id, 'whatsapp', 'Tomorrow', 'student', { hold: 15 * hour }).eventId
    w.says(text)
    assert.equal(w.allowed(id, 'whatsapp'), false, text)
    const no = w.db.get("SELECT allowed FROM consents WHERE student_id = ? AND channel = 'whatsapp'", id)!.allowed
    assert.equal(no, stops ? 0 : 1, text)
    w.clock.at += 15 * hour
    w.out.length = 0
    w.o.retry()
    assert.equal(w.out.length, 0, text)
    assert.equal(w.db.get('SELECT status FROM events WHERE id = ?', held)!.status, 'stopped', text)
  }
  const w = office(),
    id = w.asked()
  w.says('Yes. Please delete my data')
  assert.ok(w.db.get("SELECT 1 FROM privacy_requests WHERE student_id = ? AND kind = 'delete'", id))
})
test('A2: an older START never undoes a newer STOP, and every decision is kept', () => {
  const w = office(),
    id = w.student()
  w.clock.at += hour
  const stopAt = w.clock.at
  w.says('STOP', undefined, { providerId: 's1' })
  w.clock.at += minute
  w.says('START', undefined, { providerId: 's0', at: stopAt - 30 * minute })
  assert.equal(w.allowed(id, 'whatsapp'), false)
  w.says('START', undefined, { providerId: 's0', at: stopAt - 30 * minute })
  assert.equal(w.allowed(id, 'whatsapp'), false)
  w.clock.at += minute
  w.says('START', undefined, { providerId: 's2' })
  assert.equal(w.allowed(id, 'whatsapp'), true)
  const kept = w.db.all(
    "SELECT allowed, counted, at, noted_at, event_id FROM consent_history WHERE student_id = ? AND channel = 'whatsapp' ORDER BY id",
    id,
  )
  assert.deepEqual(
    kept.slice(-3).map((k) => [k.allowed, k.counted]),
    [
      [0, 1],
      [1, 0],
      [1, 1],
    ],
  )
  assert.ok(kept.every((k) => k.noted_at >= k.at && k.event_id))
})

test('A3: only a clear answer says an age, whatever it looks like', () => {
  for (const x of [
    'I turn 18 next month',
    'Is the deadline 31 May?',
    'Class 12',
    'हाँ, फीस बताओ',
    'yes what is the fee',
    'Yes, 17',
    'No, 19',
    '18?',
    'call me at 11',
    '92%',
    'I scored 81',
    'my brother is 20',
  ])
    assert.equal(under18In(x), null, x)
  for (const x of ['No', 'नहीं', 'I am 17', 'i am not 18 yet', 'मैं 17 साल की हूँ', '१७', 'under 18', 'No, I am 17'])
    assert.equal(under18In(x), true, x)
  for (const x of ['Yes', 'हाँ', 'Haan ji', '19', 'Yes I am 21', 'I am 18 years old', '18+', 'main 20 saal ki hu'])
    assert.equal(under18In(x), false, x)
})
test('A3: the answer counts only on the same way, after a question that went out, with nothing asked since', () => {
  const w = office(),
    id = w.asked()
  w.says('Yes', undefined, { channel: 'sms' })
  assert.equal(w.row(id).age_known, 0)
  w.o.send(w.asha, id, 'whatsapp', 'Would you like a call tomorrow?')
  w.o.sent(w.out.at(-1)!.event)
  w.clock.at += minute
  w.says('Yes')
  assert.equal(w.row(id).age_known, 0)
  // A question that never went out can't be answered.
  const v = office(),
    other = v.student()
  v.o.askAge(v.asha, other)
  v.says('Yes')
  assert.equal(v.row(other).age_known, 0)
  // After a day it can be asked again, not before.
  assert.throws(() => w.o.askAge(w.asha, id), refused('once'))
  w.clock.at += day
  assert.equal(w.o.open(w.asha, id).ageAsked, null)
  w.says('hello')
  w.o.askAge(w.asha, id)
  w.o.sent(w.out.at(-1)!.event)
  w.clock.at += minute
  w.says('Yes')
  assert.deepEqual([w.row(id).age_known, w.row(id).under18], [1, 0])
})

test('A4: who has not said their age is no adult: at the desk, on the form, for messages to many, in studies', () => {
  const read = (more: object) =>
    readers.web!(
      { provider: 'web', headers: {}, raw: JSON.stringify({ form: true, chat: 'a.b', allowed: ['webchat'], ...more }) },
      {},
    ).envelopes[0]!.about!
  assert.equal('under18' in read({}), false)
  assert.equal('under18' in read({ under18: null }), false)
  assert.equal(read({ under18: false }).under18, false)
  const w = office(),
    id = w.student()
  w.o.send(w.asha, id, 'whatsapp', 'BBA costs ₹1,85,000 a year.')
  w.o.sent(w.out.at(-1)!.event)
  const many = { stage: 'Contacted', channel: 'whatsapp' as const, text: 'Hi {name}' }
  assert.deepEqual(w.o.writeToMany(w.lead, many, true).left, [
    { why: 'Age not known: nothing that goes to many', n: 1 },
  ])
  assert.equal(w.o.open(w.asha, id).usual, null)
  w.o.edit(w.asha, id, { under18: false })
  assert.equal(w.o.writeToMany(w.lead, many, true).to, 1)
})
test('A4: a message to many goes to those who stood in the preview, and to nobody else', () => {
  const w = office(),
    ids = ['1', '2', '3'].map((n) => w.student(`981001234${n}`, { under18: false }))
  for (const id of ids.slice(0, 2)) w.o.move(w.asha, id, 'Applied')
  w.db.run('UPDATE students SET waiting_since = NULL')
  const b = { stage: 'Applied', channel: 'whatsapp' as const, text: 'Hi {name}' },
    seen = w.o.writeToMany(w.lead, b, true)
  assert.equal(seen.to, 2)
  // One more joins, one says no.
  w.o.move(w.asha, ids[2]!, 'Applied')
  w.says('STOP', '9810012341')
  assert.throws(() => w.o.writeToMany(w.lead, { ...b, stage: 'Offer', approved: (seen as any).approved }, false))
  w.db.run('UPDATE students SET waiting_since = NULL')
  assert.equal(w.o.writeToMany(w.lead, { ...b, approved: (seen as any).approved }, false).to, 1)
  assert.throws(() => w.o.writeToMany(w.lead, { ...b, approved: 'made up' }, false), refused('preview'))
})

test('A5: a closed file sends nothing ordinary: not in the short wait, not on a retry, not to many, not later', () => {
  for (const how of ['undo', 'retry', 'many', 'later']) {
    const w = office(),
      id = w.student('9810012345', { under18: false })
    if (how === 'undo') w.o.send(w.asha, id, 'whatsapp', 'x', 'student', { hold: 7000 })
    if (how === 'later') w.o.send(w.asha, id, 'whatsapp', 'x', 'student', { hold: 15 * hour })
    if (how === 'retry') w.o.notSent(w.o.send(w.asha, id, 'whatsapp', 'x').eventId, 'No line')
    if (how === 'many') {
      w.db.run('UPDATE students SET waiting_since = NULL')
      w.o.writeToMany(w.lead, { stage: 'New', channel: 'whatsapp', text: 'x' }, false)
    }
    w.o.move(w.asha, id, 'Closed', 'Not interested')
    w.out.length = 0
    w.clock.at += 16 * hour
    w.o.retry()
    assert.equal(w.out.length, 0, how)
    const e = w.o.open(w.manager, id).events.find((x) => x.direction === 'out')!
    assert.deepEqual([e.status, e.problem], ['stopped', 'The file was closed before it went out'], how)
  }
})
test('A5: what the law makes the office send still goes out after the file is closed', () => {
  const w = office(),
    id = w.student()
  w.o.move(w.asha, id, 'Closed', 'Not interested')
  law.askPrivacy(w.o, w.asha, id, 'copy')
  const r = w.db.get("SELECT id FROM privacy_requests WHERE kind = 'copy'")!.id
  law.finishPrivacy(w.o, w.manager, r)
  w.o.retry()
  assert.equal(w.out.at(-1)!.channel, 'whatsapp')
  // Done is when it has gone, not when somebody pressed the button.
  const done = () => w.db.get('SELECT done_at FROM privacy_requests WHERE id = ?', r)!.done_at
  assert.equal(done(), null)
  assert.throws(() => law.finishPrivacy(w.o, w.manager, r), refused('way'))
  w.o.sent(w.out.at(-1)!.event)
  assert.ok(done())
})

test('A6: joining files redirects nothing, loses no plan and no stage, and a no stays a no', () => {
  const w = office(),
    keep = w.student('9810012345'),
    drop = w.student('9810012346')
  // Tomorrow is a Sunday, and the office is closed.
  w.o.next(w.asha, drop, 'Call at eleven', w.clock.at + 2 * day, 'call')
  w.o.move(w.asha, drop, 'Applied')
  w.o.paper(w.asha, keep, 'ID card', null, true)
  w.o.paper(w.asha, drop, 'ID card', null, true)
  const waits = w.o.send(w.asha, drop, 'whatsapp', 'For the other number', 'student', { hold: 15 * hour }).eventId
  const look = w.o.joinPreview(w.asha, keep, drop)
  assert.match(look.say.join(' '), /becomes Applied.*Call at eleven.*One message/s)
  w.o.merge(w.asha, keep, drop)
  const s = w.row(keep)
  assert.deepEqual([s.stage, s.next_kind, s.next_at > w.clock.at], ['Applied', 'call', true])
  w.out.length = 0
  w.clock.at += 16 * hour
  w.o.retry()
  assert.equal(w.out.length, 0)
  assert.equal(w.db.get('SELECT status FROM events WHERE id = ?', waits)!.status, 'stopped')
  assert.equal(w.db.get('SELECT count(*) AS n FROM papers WHERE student_id = ?', drop)!.n, 0)
})
test('A6: one day for an answer never turns into a lasting yes, and two ages need a team lead', () => {
  for (const [a, b, then] of [
    [1, 2, 2],
    [2, 1, 2],
    [0, 1, 0],
    [2, 0, 0],
    [1, 1, 1],
  ]) {
    const w = office(),
      keep = w.student('9810012345'),
      drop = w.student('9810012346'),
      set = (id: number, x: number) =>
        w.db.run("UPDATE consents SET allowed = ? WHERE student_id = ? AND channel = 'whatsapp'", x, id)
    set(keep, a!)
    set(drop, b!)
    w.o.merge(w.asha, keep, drop)
    assert.equal(
      w.db.get("SELECT allowed FROM consents WHERE student_id = ? AND channel = 'whatsapp'", keep)!.allowed,
      then,
      `${a} and ${b}`,
    )
  }
  const w = office(),
    keep = w.student('9810012345', { under18: false }),
    drop = w.student('9810012346', { under18: true })
  assert.equal(w.o.joinPreview(w.asha, keep, drop).needsLead, true)
  assert.throws(() => w.o.merge(w.asha, keep, drop), refused('role'))
  w.o.merge(w.lead, keep, drop)
  assert.equal(w.row(keep).under18, 1)
  assert.equal(w.allowed(keep, 'whatsapp'), false)
})
test('A6: a message goes to the number it was written for, or nowhere', () => {
  const w = office(),
    id = w.student()
  w.o.send(w.asha, id, 'whatsapp', 'x', 'student', { hold: 15 * hour })
  w.db.run('UPDATE contacts SET wrong_at = 1 WHERE student_id = ?', id)
  const other = w.student('9810012399')
  w.db.run('UPDATE contacts SET student_id = ? WHERE student_id = ?', id, other)
  w.clock.at += 15 * hour
  w.out.length = 0
  w.o.retry()
  assert.equal(w.out.length, 0)
})

test('B1: two looks are two entries, one look that refreshes is one, and another computer is another look', () => {
  const w = office(),
    id = w.student(),
    n = () => w.db.get("SELECT count(*) AS n FROM log WHERE action = 'opened student'")!.n
  w.o.open(w.asha, id, 'view-1')
  w.o.open(w.asha, id, 'view-1')
  assert.equal(n(), 1)
  w.o.open(w.asha, id, 'view-2')
  w.o.open({ ...w.asha, deviceId: 2 }, id, 'view-2')
  assert.equal(n(), 3)
  w.o.open(w.asha, id)
  w.o.open(w.asha, id)
  assert.equal(n(), 5)
})
test('B1 and B3: an incident counts who stood in a list, notices a changed list, and its 72 hours never move', () => {
  const w = office()
  w.student()
  const from = w.clock.at - hour
  w.clock.at += minute
  manage.queue(w.o, w.asha)
  const q = { from, to: w.clock.at + minute, person: w.asha.person.id },
    first = law.breach(w.o, w.manager, q)
  assert.deepEqual([first.students, first.opened, first.listed, first.damaged], [1, 0, 1, 0])
  w.clock.at += day
  const later = law.breach(w.o, w.manager, { ...q, from: from + day, to: w.clock.at })
  assert.equal(later.reportBy, first.reportBy)
  assert.equal(
    law.breach(w.o, w.manager, { ...q, from: from + day, to: w.clock.at, other: true }).reportBy,
    w.clock.at + 72 * hour,
  )
  w.db.run("UPDATE listed SET ids = '[]'")
  assert.equal(law.breach(w.o, w.manager, q).damaged, 1)
})
test('B2: a first answer is one that went out; taking a message back leaves the work of others alone', () => {
  const w = office(),
    id = w.student(),
    e = w.o.send(w.asha, id, 'whatsapp', 'x', 'student', { hold: 15 * hour }).eventId
  assert.deepEqual([w.row(id).first_reply_at, w.row(id).stage], [null, 'New'])
  assert.equal(manage.queue(w.o, w.asha).answeredToday, 0)
  w.o.move(w.asha, id, 'Applied')
  w.o.takeBack(w.asha, id, e)
  assert.equal(w.row(id).stage, 'Applied')
  assert.ok(w.row(id).waiting_since)
  const f = w.o.send(w.asha, id, 'whatsapp', 'y').eventId
  w.clock.at += minute
  w.o.sent(f, 'p1')
  assert.equal(w.row(id).first_reply_at, w.clock.at)
  assert.equal(manage.queue(w.o, w.asha).answeredToday, 1)
})
test('B3: a correction or a complaint is done only with a word about what was done', () => {
  const w = office(),
    id = w.student()
  law.askPrivacy(w.o, w.asha, id, 'complaint')
  const r = w.db.get('SELECT id FROM privacy_requests')!.id
  assert.throws(() => law.finishPrivacy(w.o, w.manager, r), refused('outcome'))
  law.finishPrivacy(w.o, w.manager, r, 'Called and explained, on 98100 12345')
  const said = law.privacy(w.o, w.manager).list.find((x) => x.id === r)!.outcome
  assert.match(said, /Called and explained/)
  assert.doesNotMatch(said, /98100/)
})

test('C1: Exotel’s news comes in three shapes and two meanings', () => {
  const cfg = { exotel: { secret: 's' } } as any,
    read = (raw: string) => readers.exotel!({ provider: 'exotel', headers: { 'x-path-secret': 's' }, raw }, cfg)
  assert.equal(
    read('CallSid=a&CallFrom=09810012345&Direction=inbound&CallType=incomplete').envelopes[0]!.about!.missed,
    true,
  )
  assert.equal(read('CallSid=a&CallFrom=09810012345&Direction=incoming').envelopes[0]!.about!.ringing, true)
  for (const [status, is] of [
    ['completed', 'delivered'],
    ['busy', 'failed'],
    ['no-answer', 'failed'],
  ])
    assert.equal(read(JSON.stringify({ CallSid: 'a', Status: status })).statuses[0]!.status, is)
  assert.deepEqual(read('CallSid=a&Direction=outbound-api&Status=in-progress'), { envelopes: [], statuses: [] })
  const parts =
    '--x1\r\nContent-Disposition: form-data; name="CallSid"\r\n\r\nabc\r\n--x1\r\nContent-Disposition: form-data; name="Status"\r\n\r\ncompleted\r\n--x1--\r\n'
  assert.deepEqual(read(parts).statuses, [{ channel: 'call', providerId: 'abc', status: 'delivered', seconds: 0 }])
  const ask = writers.call!({ channel: 'call', to: '+91', desk: 'd', ref: 'r', text: '' } as any, {
    exotel: {
      secret: 's',
      desks: { d: '+91' },
      host: 'h',
      sid: 's',
      key: 'k',
      token: 't',
      callerId: 'c',
      callback: 'cb',
    },
  })!
  assert.match(ask.body, /StatusCallbackContentType=application%2Fjson/)
})
test('C2: the form can’t be sent without a way to answer it', () => {
  const f = { phone: '', email: '', allowed: ['webchat'], under18: false as boolean | null, parentPhone: '' }
  assert.equal(formProblem(f), '')
  assert.match(formProblem({ ...f, allowed: [] }), /at least one way/)
  assert.match(formProblem({ ...f, allowed: ['email'] }), /email address/)
  assert.match(formProblem({ ...f, allowed: ['video'] }), /link to a video call/)
  assert.match(formProblem({ ...f, allowed: ['whatsapp'], phone: '          ' }), /phone number/)
  assert.match(formProblem({ ...f, under18: null }), /18 or older/)
  assert.match(formProblem({ ...f, under18: true, parentPhone: 'x' }), /parent/)
  assert.deepEqual(
    ['98100 12345', '+91 98100-12345', '09810012345', '+44 7700 900123', '12345', '98100 1234'].map(phoneFits),
    [true, true, true, true, false, false],
  )
})
test('C3: a letter that the office could not save stays in the letterbox; one that was saved is never saved twice', async () => {
  const w = office(),
    keys = letterKeys(random(32)),
    post = new Post(w.o, {}, 'https://box.example', keys, true),
    raw = JSON.stringify({ chat: 'abc.key', text: 'Fees?' }),
    letter = { id: 'in/1', sealed: seal(keys.openPublic, { provider: 'web', headers: {}, raw }) },
    kept = post as unknown as { keep: (l: typeof letter) => boolean },
    count = () => w.db.get("SELECT count(*) AS n FROM events WHERE direction = 'in'")!.n
  // The key of this chat is no key. That stops the answer, not the message.
  const real = w.o.receive.bind(w.o)
  w.o.receive = () => {
    throw new Error('disk full')
  }
  assert.equal(kept.keep(letter), false)
  w.o.receive = real
  assert.equal(kept.keep(letter), true)
  assert.equal(count(), 1)
  // The office stopped before it could say "done": the same letter comes again.
  assert.equal(kept.keep(letter), true)
  w.db.run('DELETE FROM letters')
  assert.equal(kept.keep(letter), true)
  assert.equal(count(), 1)
  // Broken for good: thrown away. Failing for ever: kept here, still locked.
  assert.equal(kept.keep({ id: 'in/2', sealed: { key: 'x', nonce: 'y', data: 'z' } }), true)
  w.o.receive = () => {
    throw new Error('disk full')
  }
  assert.deepEqual(
    [1, 2, 3, 4, 5].map(() => kept.keep({ ...letter, id: 'in/3' })),
    [false, false, false, false, true],
  )
  assert.ok(String(w.db.get("SELECT sealed FROM letters WHERE id = 'in/3'")!.sealed).includes('nonce'))
  assert.doesNotMatch(String(w.db.get("SELECT sealed FROM letters WHERE id = 'in/3'")!.sealed), /Fees/)
})
test('C3: no answer in time is not tried again by itself, because it may have arrived', () => {
  const w = office(),
    id = w.student(),
    e = w.o.send(w.asha, id, 'whatsapp', 'x').eventId
  w.o.notSent(e, 'whatsapp: no answer in time', true)
  w.out.length = 0
  w.clock.at += day
  w.o.retry()
  assert.equal(w.out.length, 0)
  assert.ok(w.row(id).waiting_since)
})
test('C4: a form tells its page once, and a closed file ends what the page shows', () => {
  const w = office(),
    told: any[] = []
  w.o.show = (_, s) => void told.push(s)
  const id = w.o.receive({
    channel: 'webchat',
    kind: 'form',
    from: { phone: '9810012345', chat: 'c.k' },
    text: 'Fees?',
    about: { name: 'Riya S', course: 'BBA', allowed: ['webchat'], under18: false },
  }).studentId
  assert.equal(told.length, 1)
  w.o.move(w.manager, id, 'Offer')
  w.o.move(w.manager, id, 'Closed', 'Not eligible')
  assert.deepEqual([told.length, told.at(-1).ended], [3, true])
  assert.doesNotMatch(JSON.stringify(told.at(-1)), /eligible/i)
})
test('the letterbox hands out nothing older than three days', async () => {
  let now = 1_000_000
  const box = new MemoryBox(() => now)
  await box.put('in/1', 'x')
  now += threeDays - 1
  assert.equal((await box.list('in/', 5)).length, 1)
  now += 1
  assert.equal((await box.list('in/', 5)).length, 0)
  assert.equal(box.kept.size, 0)
})

test('D: the way of a student is counted as it was, medians lie in the middle, and shared work includes what was promised', () => {
  assert.deepEqual([middle([]), middle([2, 20]), middle([1, 2, 9])], [null, 11, 2])
  const w = office(),
    id = w.student()
  w.o.move(w.asha, id, 'Applied')
  w.o.move(w.asha, id, 'Closed', 'Joined another college')
  const n = (stage: string) =>
    manage.results(w.o, w.manager, { days: 30 }).reached.find((r) => r.stage === stage)!.count
  assert.deepEqual([n('New'), n('Applied'), n('Documents')], [1, 1, 0])
  w.o.move(w.asha, id, 'Counselled')
  assert.equal(n('Applied'), 1)
  // Nobody waits here, but a call was promised for today.
  const other = w.student('9810012377')
  w.db.run('UPDATE students SET waiting_since = NULL WHERE id = ?', other)
  w.o.next(w.asha, other, 'Call', w.clock.at + hour, 'call')
  w.db.run('UPDATE people SET present = 0 WHERE id = ?', w.asha.person.id)
  const bala = w.o.addPerson({
    name: 'Bala',
    role: 'counsellor',
    team_id: 1,
    password: 'correct horse',
    courses: ['BBA'],
  })
  const r = manage.shareOut(w.o, w.lead, w.asha.person.id)
  assert.ok(r.moved >= 1)
  assert.equal(w.row(other).owner_id, bala)
})
