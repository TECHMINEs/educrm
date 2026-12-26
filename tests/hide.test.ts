import test from 'node:test'
import assert from 'node:assert/strict'
import { hideContacts, joinsIntoNumber, mask } from '../core/hide.ts'

const hidden = [
  'Call me on 9810012345', 'my no is 98100 12345', '+91-98100-12345 whatsapp', '(+91) 98100 12345', '9 8 1 0 0 1 2 3 4 5', '98.10.01.23.45',
  'nine eight one zero zero one two three four five', 'nau aath ek shunya shunya ek do teen char paanch', '९८१०० १२३४५ पर कॉल करें', 'नौ आठ एक शून्य शून्य एक दो तीन चार पांच',
  'nine eight one double zero one two three four five', '981OO12345', 'ph9810012345', '9810012345call me', '98100\n12345', 'nine 8 one 0 zero 12345', '09810012345',
  'papa 9810012345 mummy 9876543210', 'mail riya.s@gmail.com', 'riya dot s at gmail dot com', 'riya [at] gmail [dot] com', 'wa.me/919810012345', 'insta pe riya_2008', 'pay riya@okaxis', 'my aadhaar 2345 6789 0123',
]
const visible = [
  'Fees is ₹1,25,000 per year', 'I got 98100 rank', 'JEE rank 98,100 and 12345 roll', 'My marks are 92.4 in 2026', 'PIN code 122001', 'Application no 2026004512', 'Can I pay Rs 9810012345 lol',
  'Is 12 LPA the average?', 'do I need 2 photos and 10 copies?', 'no idea, char log aayenge', 'batch 2026-2029', 'I was born on 12/05/2008', 'score 98 87 76 in PCM', 'visit on 28 Dec at 11 30', '1 lakh 20 thousand',
]
test('numbers and addresses inside messages are hidden', () => {
  for (const t of hidden) assert.ok(hideContacts(t).found.length > 0, `missed: ${t}`)
  assert.equal(hideContacts('papa 9810012345 mummy 9876543210').text, 'papa [number hidden] mummy [number hidden]')
  assert.equal(hideContacts('riya dot s at gmail dot com').found[0]!.kind, 'email')
  for (const t of hidden.slice(0, 17)) assert.equal(hideContacts(t).found[0]!.value, '+919810012345', t)
})
test('fees, ranks, dates and marks stay visible', () => {
  for (const t of visible) assert.equal(hideContacts(t).text, t)
})
test('a number split over two messages is noticed', () => {
  assert.ok(joinsIntoNumber('my number 98100', '12345'))
  assert.ok(!joinsIntoNumber('my rank 98100', 'and fees?'))
})
test('masks show at most the last three digits', () => {
  assert.equal(mask('phone', '+919810012345'), '+91 ••••• ••345')
  assert.equal(mask('email', 'riya@gmail.com'), 'r•••••@gmail.com')
})
