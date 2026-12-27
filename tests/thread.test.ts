import test from 'node:test'
import assert from 'node:assert/strict'
import { ownWords } from '../core/thread.ts'
import { readers } from '../core/channels/index.ts'
import { hmacHex } from '../core/crypto.ts'
import { hideContacts } from '../core/hide.ts'
import { onlyCourtesy } from '../core/courtesy.ts'
import { makeOffice } from './helpers.ts'
import type { Visitor } from '../core/office.ts'

test('an email is read without the thread below it, in the forms of Gmail, Outlook and phones', () => {
  for (const [mail, want] of [
    [
      'Thanks!\n\nOn Mon, 28 Dec 2026 at 10:00 AM, Admissions <a@b.example> wrote:\n> The fee is ₹1,85,000.\n> Hostel?',
      'Thanks!',
    ],
    // Long lines are broken in the middle.
    [
      'Is there a hostel?\r\n\r\nOn Mon, 28 Dec 2026 at 10:00 AM, Admissions Office of the Aravalli\r\nInstitute <a@b.example> wrote:\r\n\r\n> Fees?',
      'Is there a hostel?',
    ],
    ['क्या हॉस्टल है?\n\nसोम, 28 दिस॰ 2026 को 10:00 am बजे को Admissions <a@b.example> ने लिखा:\n\n> फीस?', 'क्या हॉस्टल है?'],
    ['Yes, please.\n\n-----Original Message-----\nFrom: Admissions\nWhat scholarship do you want?', 'Yes, please.'],
    [
      'Yes, please.\n\n________________________________\nFrom: Admissions <a@b.example>\nSent: Monday\nWhich course?',
      'Yes, please.',
    ],
    ['Ok.\n\nFrom: Admissions <a@b.example>\nDate: Monday, 28 December\nWhich course?', 'Ok.'],
    // Below the quote and between its lines.
    ['On Mon, 28 Dec 2026, Admissions <a@b.example> wrote:\n> Which course?\n\nBCA please', 'BCA please'],
    ['> Which course?\nBCA\n> Which city?\nPatna', 'BCA\n\nPatna'],
    ['What is the fee?\n\nSent from my iPhone', 'What is the fee?'],
    ['What is the fee?\n-- \nRiya Sharma\nClass 12 A', 'What is the fee?'],
    ['Noted.\n\nThis email and any attachments are confidential. Do not print it.', 'Noted.'],
  ] as const)
    assert.equal(ownWords(mail), want)
})
test('nothing that somebody wrote is lost', () => {
  for (const mail of [
    'I read on your page: from 60% on there is a scholarship. True?',
    'On Monday I wrote: please call me.',
    'From: Patna\nI want to know the fee',
    '> only a quote',
    'Sent from my iPhone',
    '---------- Forwarded message ---------\nFrom: Dad\nDate: Monday\nPlease ask them the last date',
    'Is this message confidential?',
    'My marks are > 60',
  ])
    assert.equal(ownWords(mail), mail)
  const long = 'On '.repeat(9000)
  const t = performance.now()
  ownWords(long)
  ownWords(`${'a\n'.repeat(9000)}`)
  assert.ok(performance.now() - t < 1000)
})
test('WhatsApp messages that are no text still say what they are', () => {
  const read = (m: object) => {
    const raw = JSON.stringify({
      entry: [
        { changes: [{ value: { messages: [{ from: '919810012345', id: 'w1', timestamp: '1798434000', ...m }] } }] },
      ],
    })
    return readers.whatsapp!(
      { provider: 'whatsapp', headers: { 'x-hub-signature-256': `sha256=${hmacHex('s', raw)}` }, raw },
      { whatsapp: { appSecret: 's' } } as never,
    ).envelopes.map((e) => e.text)
  }
  assert.deepEqual(read({ type: 'reaction', reaction: { emoji: '👍' } }), ['👍'])
  assert.deepEqual(read({ type: 'reaction', reaction: { message_id: 'x' } }), [])
  assert.deepEqual(read({ type: 'location', location: { name: 'Sector 62' } }), ['Sent a location: Sector 62'])
  assert.deepEqual(
    read({ type: 'document', document: { filename: 'marks.pdf', mime_type: 'application/pdf', caption: 'see' } }),
    ['see\nSent a file: marks.pdf'],
  )
  assert.deepEqual(read({ type: 'image', image: { id: 'i', caption: 'my marksheet' } }), ['my marksheet'])
  assert.deepEqual(read({ type: 'unsupported' }), ['Sent something that WhatsApp doesn’t pass on'])
  assert.deepEqual(read({ type: 'contacts', contacts: 'odd' }), ['Sent a contact'])
  // The father's card: his number is there, and nobody sees it.
  const [card] = read({
    type: 'contacts',
    contacts: [{ name: { formatted_name: 'Papa' }, phones: [{ phone: '+91 98100 99999' }] }],
  })
  const hidden = hideContacts(card!)
  assert.equal(hidden.found[0]!.value, '+919810099999')
  assert.equal(hidden.text, 'Sent a contact: Papa, [number hidden]')
})
test('thanks after an answer keep nobody waiting, and a yes to our question does', () => {
  const w = makeOffice(),
    o = w.office
  w.clock.at = Date.parse('2026-12-28T10:30:00+05:30')
  const asha: Visitor = {
      person: o.person(
        o.addPerson({
          name: 'Asha',
          role: 'counsellor',
          team_id: null,
          password: 'long enough 1',
          courses: ['BBA'],
          capacity: 90,
        }),
      )!,
      deviceId: 1,
      address: 'x',
      sessionPrint: '',
    },
    out: string[] = []
  o.deliver = (m, e) => {
    out.push(m.text)
    o.sent(e, `x${e}`)
  }
  let n = 0
  const talk = (answer: string, ...replies: string[]) => {
    const phone = `98100790${10 + n++}`,
      say = (text: string) => {
        w.clock.at += 60_000
        return o.receive({
          channel: 'whatsapp',
          kind: 'message',
          from: { phone },
          text,
          about: { name: 'A', course: 'BBA', allowed: ['whatsapp'] },
        }).studentId
      },
      id = say('What is the fee?')
    o.assign(id, asha.person.id, 'test', w.clock.at, null)
    w.clock.at += 60_000
    o.send(asha, id, 'whatsapp', answer)
    for (const x of replies) say(x)
    return { id, waits: Boolean(o.open(asha, id).waitingSince) }
  }
  const told = 'The BBA fee is ₹1,85,000 a year.',
    asked = `${told} Shall we send the full sheet?`
  for (const x of [
    '👍🏽',
    '🙏🙏',
    'ok',
    'Ok thanks sir',
    'Thanks a lot ma’am 😊',
    'theek hai',
    'ठीक है, धन्यवाद',
    'okay noted',
    'Fine, thank you!',
    'got it',
  ])
    assert.ok(!talk(told, x).waits, x)
  for (const x of [
    'ok and hostel?',
    'ok call me',
    'yes',
    'no',
    'too costly',
    'ok I want to apply',
    'ok when?',
    'good morning',
    'thank you but I need less',
  ])
    assert.ok(talk(told, x).waits, x)
  for (const x of ['ok', '👍', 'ok thanks', 'ji', 'sure']) assert.ok(talk(asked, x).waits, `${x}, after a question`)
  assert.ok(!talk(asked, 'Thank you so much').waits)
  // Somebody who thanks and then asks waits from the question on. With another question open, thanks change nothing.
  assert.ok(talk(told, 'thanks', 'Is there a hostel?').waits)
  assert.ok(talk('We are open until six.', 'thanks').waits)
  // Thanks at night get no reply that the office is closed.
  o.settings.closed = { ...o.settings.closed, on: true }
  const { id } = talk(told)
  w.clock.at = Date.parse('2026-12-28T21:00:00+05:30')
  const before = out.length,
    phone = `98100790${10 + n - 1}`
  o.receive({ channel: 'whatsapp', kind: 'message', from: { phone }, text: 'Thank you' })
  assert.equal(out.length, before)
  assert.equal(o.open(asha, id).waitingSince, null)
  assert.ok(!onlyCourtesy('', false) && !onlyCourtesy('sir', false))
})
test('a lead arrives however a portal spells its fields', () => {
  const read = (raw: object) =>
    readers.leads!({ provider: 'leads', headers: { 'x-path-secret': 's' }, raw: JSON.stringify(raw) }, {
      leads: { secret: 's' },
    } as never).envelopes[0]!
  for (const raw of [
    { Name: 'Riya Sharma', Mobile: '9810012345', Course: 'BBA', City: 'Delhi', Consent: 'Yes' },
    {
      'Full Name': 'Riya Sharma',
      'Phone Number': '9810012345',
      'Course Name': 'BBA',
      Location: 'Delhi',
      consent: true,
    },
    {
      data: {
        firstName: 'Riya',
        lastName: 'Sharma',
        mobileNumber: '9810012345',
        programName: 'BBA',
        city: 'Delhi',
        consent: 'yes',
      },
    },
  ]) {
    const e = read(raw)
    assert.deepEqual(
      [e.from.phone, e.about!.name, e.about!.course, e.about!.city, e.about!.allowed!.length],
      ['9810012345', 'Riya Sharma', 'BBA', 'Delhi', 4],
    )
  }
  // Without a clear yes, still nobody writes.
  assert.deepEqual(read({ Name: 'Riya', Mobile: '9810012345' }).about!.allowed, [])
})
