import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { ownPlace, strays } from '../core/hide.ts'
import { Refused, type Visitor } from '../core/office.ts'

/** Nobody leads a student away from the office: no private account, no foreign link, no other bank account. */
const ours = ['+918047100100', 'admissions@aravalli.example', 'aravalli.example', '50100234567891', 'hdfc0001234'],
  own = (x: string) => ours.includes(x),
  kinds = (text: string, list = ours) => strays(text, (x) => own(x) && list.includes(x), list).map((x) => x.kind)

test('a foreign bank account, link or account is found', () => {
  for (const [text, kind] of [
    ['Pay the fee to 60200234567899 IFSC ICIC0004321', 'bank'],
    ['account number 602 002 345 678 99', 'bank'],
    ['khata 60200234567899 mein bhej do', 'bank'],
    ['Pay here: https://forms.gle/abc123', 'link'],
    ['bit.ly/ashawhats', 'link'],
    ['open www.aravalli-fees.com now', 'link'],
    ['aravalli.example.pay-here.com/fees', 'link'],
    ['t dot me slash ashav', 'link'],
    ['my gmail is asha.v22', 'email'],
    ['write to asha.v22 on gmail', 'email'],
    ['Find me on instagram as asha.verma', 'handle'],
    ['asha_v22 on insta', 'handle'],
    ['Reverse this: 5432100189', 'number'],
    ['it starts with 98100 and ends with 12345', 'phone'],
  ] as const)
    assert.ok(kinds(text).includes(kind), `${text}: ${kinds(text)}`)
})
test('what an office writes every day goes out', () => {
  for (const text of [
    'The BBA fee is ₹1,85,000 a year. B.Com is ₹1,20,000, M.Com less.',
    'We will tell you about the fees.In case of doubt, ask.',
    'Class 10 and 12 marksheets, 1 photo, 1 ID. Rank up to 124567 is fine.',
    'Come on 29 December 2026 at 11:15, gate 2, room 104.',
    'Follow our college page on Instagram. Do you use gmail?',
    'Call +91 80471 00100 or write to admissions@aravalli.example',
    'The form is on https://www.aravalli.example/apply?x=1, also on apply.aravalli.example.',
    'Pay into account 5010 0234 5678 91, IFSC HDFC0001234.',
    'The way to us: https://maps.app.goo.gl/abcdef',
    'App ID 2026122701 shows submitted',
    'Total 2,81,000: tuition 1,85,000 and room 96,000.',
    'You can pay on account of your father, in July and December.',
  ])
    assert.deepEqual(kinds(text), [], text)
  // The same words are foreign as long as nobody has entered them.
  assert.deepEqual(
    kinds('Pay into account 50100234567891, IFSC HDFC0001234.', []).filter((k) => k === 'bank').length > 0,
    true,
  )
})
test('a manager enters the website and the account, and nothing else is taken for one', () => {
  assert.equal(ownPlace('https://Aravalli.example'), 'https://aravalli.example')
  assert.equal(ownPlace('5010 0234 5678 91'), '5010 0234 5678 91')
  assert.equal(ownPlace('call us'), null)
})
test('a counsellor who tries is stopped, the manager sees it, and the college’s own account goes out', () => {
  const w = makeOffice(),
    o = w.office,
    add = (name: string, role: 'counsellor' | 'manager'): Visitor => ({
      person: o.person(o.addPerson({ name, role, team_id: null, password: 'long enough 1', courses: ['BBA'] }))!,
      deviceId: 1,
      address: 'x',
      sessionPrint: '',
    }),
    asha = add('Asha', 'counsellor'),
    boss = add('Meera', 'manager')
  o.deliver = (_, e) => o.sent(e, `x${e}`)
  const id = o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: { phone: '9810040001' },
    text: 'Where do I pay the fee?',
    about: { name: 'Riya', course: 'BBA', allowed: ['whatsapp'] },
  }).studentId
  o.assign(id, asha.person.id, 'test', w.clock.at, null)
  const words = 'Pay the fee to account 50100234567891, IFSC HDFC0001234.'
  assert.throws(
    () => o.send(asha, id, 'whatsapp', words),
    (e: unknown) => e instanceof Refused && e.code === 'private' && /bank account/.test(e.message),
  )
  assert.ok(o.db.get("SELECT 1 FROM log WHERE action = 'alarm' AND person_id = ?", asha.person.id))
  o.set(boss, {
    ownNumbers: ['admissions@aravalli.example', '50100234567891', 'HDFC0001234', 'nonsense here'],
  })
  assert.deepEqual(o.settings.ownNumbers, ['admissions@aravalli.example', '50100234567891', 'hdfc0001234'])
  o.send(asha, id, 'whatsapp', words)
})
test('a name carries nothing out either', () => {
  const w = makeOffice(),
    o = w.office,
    asha: Visitor = {
      person: o.person(
        o.addPerson({ name: 'Asha', role: 'counsellor', team_id: null, password: 'long enough 1', courses: ['BBA'] }),
      )!,
      deviceId: 1,
      address: 'x',
      sessionPrint: '',
    },
    file = (name: string, phone: string) =>
      o.receive({
        channel: 'whatsapp',
        kind: 'message',
        from: { phone },
        text: 'fees?',
        about: { name, course: 'BBA', allowed: ['whatsapp'] },
      }).studentId,
    called = (id: number) => o.brief(o.db.get('SELECT * FROM students WHERE id = ?', id)).name,
    id = file('Riya', '9810040001')
  o.assign(id, asha.person.id, 'test', w.clock.at, null)
  for (const name of ['Riya, pay at bit.ly/ashapay', 'Riya IFSC HDFC0001234', 'Riya www.asha.example'])
    assert.throws(
      () => o.edit(asha, id, { name }),
      (e: unknown) => e instanceof Refused && e.code === 'private',
      name,
    )
  assert.equal(called(id), 'Riya')
  o.edit(asha, id, { name: 'Riya D’Souza-Rao', city: 'New Delhi' })
  assert.equal(called(id), 'Riya D’Souza-Rao')
  // A profile name with a link in it is no name.
  assert.match(called(file('Win now www.prize.example', '9810040002')), /^New student/)
})
