import test from 'node:test'
import assert from 'node:assert/strict'
import { acrossMessages, cleanPhone, findContacts, hideContacts, mask } from '../core/hide.ts'

const hidden = [
  'Call me on 9810012345',
  'my no is 98100 12345',
  '+91-98100-12345 whatsapp',
  '(+91) 98100 12345',
  '9 8 1 0 0 1 2 3 4 5',
  '98.10.01.23.45',
  'nine eight one zero zero one two three four five',
  'nau aath ek shunya shunya ek do teen char paanch',
  '९८१०० १२३४५ पर कॉल करें',
  'नौ आठ एक शून्य शून्य एक दो तीन चार पांच',
  'nine eight one double zero one two three four five',
  '981OO12345',
  'ph9810012345',
  '9810012345call me',
  '98100\n12345',
  'nine 8 one 0 zero 12345',
  '09810012345',
  '9️⃣8️⃣1️⃣0️⃣0️⃣1️⃣2️⃣3️⃣4️⃣5️⃣',
  '⑨⑧①⓪⓪①②③④⑤',
  '۹۸۱۰۰۱۲۳۴۵',
  '୯୮୧୦୦୧୨୩୪୫',
  '98100\u200b12345',
  '98100 and 12345',
  '98100 aur 12345',
  '98100=12345',
  '98100 & 12345',
  '98100 phir 12345',
  'ninety eight ten zero one twenty three forty five',
  'nine eight one oh oh one two three four five',
  'nineeightonezerozeroonetwothreefourfive',
  'nau aath ek jiro jiro ek do teen char paanch',
  'नऊ आठ एक शून्य शून्य एक दोन तीन चार पाच',
  'ombathu ettu onnu poojyam poojyam onnu rendu moonu naalu anju',
  '98 10 01 23 45',
  'call me 98 10 01 23 45',
  '98*100*12345',
  '98100/12345',
]
const also = [
  'papa 9810012345 mummy 9876543210',
  'mail riya.s@gmail.com',
  'riya dot s at gmail dot com',
  'riya [at] gmail [dot] com',
  'riya at the rate gmail dot com',
  'riya@gmail',
  'riya at mycollege dot edu',
  'riya@sbi',
  'wa.me/919810012345',
  'insta pe riya_2008',
  'my insta is riyasharma',
  'telegram riyasharma',
  'fb.com/riya',
  'pay riya@okaxis',
  'my aadhaar 2345 6789 0123',
  '+971 50 123 4567',
  '01244567890',
  '+977 9812345678',
]
const visible = [
  'Fees is ₹1,25,000 per year',
  'I got 98100 rank',
  'JEE rank 98,100 and 12345 roll',
  'My marks are 92.4 in 2026',
  'PIN code 122001',
  'Application no 2026004512',
  'Can I pay Rs 9810012345 lol',
  'Is 12 LPA the average?',
  'do I need 2 photos and 10 copies?',
  'no idea, char log aayenge',
  'batch 2026-2029',
  'I was born on 12/05/2008',
  'score 98 87 76 in PCM',
  'visit on 28 Dec at 11 30',
  '1 lakh 20 thousand',
  'My marks: 95 88 76 91 82',
  'sgpa 8.5 9.1 7.8 8.2 9.0',
  '8.5 9.1 7.8 8.2 9.0',
  'rank 98,100 / 12,345',
  'my JEE application number is 9320145678',
  'BBA 85,000 / 96,000 for hostel',
  'transaction id 987654321098',
  'I saw your insta page',
  'telegram group hai kya',
  'meet at the gate at 5',
  'I am at Gurgaon dot',
  'open 10 to 5 on 26 27 28 29 Dec',
  'I need one or two seats',
  'dono do din baad aayenge',
]
test('numbers and addresses inside messages are hidden', () => {
  for (const t of hidden)
    assert.equal(hideContacts(t).found[0]?.value, '+919810012345', `${t} → ${JSON.stringify(hideContacts(t))}`)
  for (const t of also) assert.ok(hideContacts(t).found.length > 0, `missed: ${t}`)
  assert.equal(hideContacts('papa 9810012345 mummy 9876543210').text, 'papa [number hidden] mummy [number hidden]')
  assert.equal(hideContacts('hi 9️⃣8️⃣1️⃣0️⃣0️⃣1️⃣2️⃣3️⃣4️⃣5️⃣ ok').text, 'hi [number hidden] ok')
  assert.equal(hideContacts('riya at the rate gmail dot com').found[0]!.value, 'riya@gmail.com')
})
test('fees, marks, ranks, grades and dates stay visible', () => {
  for (const t of visible) assert.equal(hideContacts(t).text, t)
})
test('the office gets no excuse: a private number behind "application" is still found on the way out', () => {
  assert.ok(findContacts('application no 9899912345', true).length)
  assert.ok(findContacts('marks 98 99 91 23 45', true).length)
  for (const t of [
    'BBA 85,000 / 96,000 for hostel',
    'The BBA fee is ₹1,85,000 a year, hostel ₹96,000.',
    'Come on 28 December at 11:30',
    'You got 460 of 500, that is 92%',
  ])
    assert.equal(findContacts(t, true).length, 0, t)
})
test('a number split over several messages is noticed, and the rest of the text stays', () => {
  assert.deepEqual(acrossMessages(['my number 98100', '12345 hostel?'])!.texts, [
    'my number [number hidden]',
    '[number hidden] hostel?',
  ])
  assert.equal(acrossMessages(['9899', '9123', '45'])!.value, '+919899912345')
  assert.equal(acrossMessages(['98991', 'and then', '12345'])!.value, '+919899112345')
  assert.equal(acrossMessages(['my rank 98100', 'and fees?']), null)
  assert.equal(acrossMessages(['Class 12 in 2026', '92 percent']), null)
})
test('no message takes long to read, however odd', () => {
  for (const t of [
    `a at gmail${' '.repeat(4000)}x`,
    `${'a '.repeat(2000)}@`,
    'a.'.repeat(2000),
    '9 '.repeat(2000),
    `${'a'.repeat(4000)}@`,
    'insta '.repeat(700),
    'one'.repeat(1300),
    'at the rate '.repeat(350),
    `x${' dot x'.repeat(650)} at gmail`,
  ]) {
    // The best of three: this is about the rules, not about what else the computer does just now.
    const ms = Math.min(
      ...[1, 2, 3].map(() => {
        const from = performance.now()
        hideContacts(t)
        acrossMessages([t, t])
        return performance.now() - from
      }),
    )
    assert.ok(ms < 250, `${Math.round(ms)} ms: ${t.slice(0, 20)}`)
  }
})
test('phones: Indian in any form, others with their country code; masks show at most three digits', () => {
  assert.equal(cleanPhone('098100 12345'), '+919810012345')
  assert.equal(cleanPhone('+977 981-2345678'), '+9779812345678')
  assert.equal(cleanPhone('01244567890'), '+911244567890')
  assert.equal(cleanPhone('12345'), null)
  assert.equal(mask('phone', '+919810012345'), '+91 ••••• ••345')
  assert.equal(mask('phone', '+971501234567'), '+•• ••••• ••567')
  assert.equal(mask('email', 'riya@gmail.com'), 'r•••••@gmail.com')
})

test('numbers mixed with words, spelled letter by letter or given in two parts are hidden, and harmless messages stay', () => {
  for (const t of [
    'nine8one00one2three4five',
    '98100one2345',
    'nauaathekshunyashunyaekdoteencharpaanch',
    'n i n e eight one zero zero one two three four five',
    'n-i-n-e e-i-g-h-t 1 0 0 1 2 3 4 5',
    'first 98100 next part is 12345',
    '98100 baaki 12345',
    'skype id riya.k01',
    'arattai: riya_k01',
  ]) {
    const { text, found } = hideContacts(t)
    assert.equal(found.length, 1, t)
    assert.doesNotMatch(text, /\d{3}|nine|riya/, t)
    assert.equal(findContacts(t, true).length, 1, t)
  }
  for (const t of [
    'I am in class 12 a b c section',
    'dono courses ek saath karna hai',
    'one2one session kab hai',
    'teen char din mein aaunga',
    'fees 85000 hai, baaki 95000 next year',
    'the next part is about hostel, 2 of 3',
    'linkedin par dekha college ka page',
    'p c m b with 95 96 97 98',
  ])
    assert.equal(hideContacts(t).found.length, 0, t)
  const t = Date.now()
  hideContacts('ek'.repeat(2400) + ' ' + 'n i n e '.repeat(600))
  assert.ok(Date.now() - t < 300)
})

test('addresses in any wrapping, labels that explain only the figure beside them, and places on the map', () => {
  for (const t of [
    'plz write riya.s[at]college[dot]ac[dot]in',
    'riya(at)mail(dot)org par bhejo',
    'riya_at_mail_dot_com hai',
    'mail riya9@\nmail.net hai',
    'रिया एट जीमेल डॉट कॉम',
    'भेजो riya22 एट mail डॉट org पर',
    'form bhar diya hai 9876543210 pe call karo',
    'Application is done. 98765 43210',
    'Form BCA-2027-0815. 98765 43210 is WhatsApp only',
    'rank 4521 hai, 9876543210',
  ])
    assert.match(hideContacts(t).text, /hidden\]/, t)
  for (const t of [
    'Look at example.com for the brochure',
    'I looked at the hostel. In March I come',
    'My roll number is 9876543210',
    'आवेदन संख्या 9876543210',
    'receipt no: 9876543210 but no entry in the portal',
    'My form code is ADM-9000000999',
    'Campus at 28.4595 N, 77.0266 E?',
    'JEE percentile 98.76 and 12th 91.4',
  ])
    assert.equal(hideContacts(t).text, t)
})
