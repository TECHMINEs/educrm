import test from 'node:test'
import assert from 'node:assert/strict'
import { ownWords } from '../core/thread.ts'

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
