import test from 'node:test'
import assert from 'node:assert/strict'
import { namesDay, whenIn } from '../core/promises.ts'
import { under18In } from '../core/age.ts'
import { topics } from '../core/words.ts'
import { readFileSync } from 'node:fs'
import { Reader } from '../core/reader.ts'
import { wishes } from '../core/wishes.ts'
import { findContacts } from '../core/hide.ts'

/** What people write about days, ages, being left alone and how to reach them, in the words they use. It is Monday, 28 December 2026, 10:30. */
const now = Date.parse('2026-12-28T10:30:00+05:30'),
  india = (t: number | null) => t && new Date(t + 5.5 * 36e5).toISOString().slice(0, 16).replace('T', ' ')

test('a date is that date, also over New Year, and an hour in words is that hour', () => {
  for (const [text, want] of [
    ['2 January at 3:30', '2027-01-02 15:30'],
    ['Jan 2nd, 11 am', '2027-01-02 11:00'],
    ['30 Dec 12 noon', '2026-12-30 12:00'],
    ['on the 31st at 10am', '2026-12-31 10:00'],
    ['5 tarikh ko subah 11 baje', '2027-01-05 11:00'],
    ['३१ दिसंबर शाम 5 बजे', '2026-12-31 17:00'],
    ['next Monday at 11', '2027-01-04 11:00'],
    ['Monday at 11', '2026-12-28 11:00'],
    ['after 2 hours', '2026-12-28 12:30'],
    ['in 15 minutes', '2026-12-28 10:45'],
    ['aadhe ghante mein', '2026-12-28 11:00'],
    ['do ghante baad', '2026-12-28 12:30'],
    ['half past four', '2026-12-28 16:30'],
    ['kal sade chaar baje', '2026-12-29 16:30'],
    ['साढ़े चार बजे', '2026-12-28 16:30'],
    ['paune paanch baje', '2026-12-28 16:45'],
    ['quarter to five', '2026-12-28 16:45'],
    ['dedh baje', '2026-12-28 13:30'],
    ['between 4 and 5 pm', '2026-12-28 16:00'],
    ['tomorrow 11 to 1 pm', '2026-12-29 11:00'],
    ['kal 4-5 baje', '2026-12-29 16:00'],
    ['5 ke baad call karna', '2026-12-28 17:00'],
    // As before.
    ['kal shaam 6 baje', '2026-12-29 18:00'],
    ['Friday 4 pm', '2027-01-01 16:00'],
    ['day after tomorrow 3pm', '2026-12-30 15:00'],
  ] as const)
    assert.equal(india(whenIn(text, now)), want, text)
  // No time at all, or one that has been.
  for (const text of [
    '12 ke baad konsa course?',
    'It took 2 hours',
    '1 or 2 may come',
    'I applied on 20 December',
    'born on 12 April 2008',
    '31 February',
    '2 seats',
  ])
    assert.equal(whenIn(text, now), null, text)
  assert.ok(namesDay('30 December is better', now) && !namesDay('4 pm is better', now))
})
test('an age is read in words too, and in doubt it stays open', () => {
  for (const [text, want] of [
    ['seventeen', true],
    ['17 years 11 months', true],
    ['abhi 18 ki nahi hui', true],
    ['main 18 ka ho gaya', false],
    ['I am nineteen', false],
    ['turning eighteen next month', null],
    ['almost 18', null],
    ['17 marks', null],
    ['I am 18 years 2 months and STOP', null],
  ] as const)
    assert.equal(under18In(text), want, text)
})
test('whoever wants to be left alone is, and a bus stop is a bus stop', () => {
  for (const text of ['STOPP', 'stoppp!!']) assert.deepEqual(wishes(text, 'whatsapp'), wishes('STOP', 'whatsapp'), text)
  for (const text of ['Leave me alone', 'please leave us alone'])
    assert.ok(wishes(text, 'whatsapp').no.includes('whatsapp') && wishes(text, 'whatsapp').no.includes('call'), text)
  for (const text of ['Is there a bus stop near?', 'I will stop by tomorrow', 'Can we leave the form for later?'])
    assert.deepEqual(wishes(text, 'whatsapp').no, [], text)
})
test('an address without its signs is still an address', () => {
  for (const text of ['riya gmail com', 'mail riya.s22 yahoo co in please', 'r i y a @ g m a i l . c o m'])
    assert.equal(findContacts(text)[0]?.kind, 'email', text)
  for (const text of ['I use gmail', 'Is gmail ok?', 'a b c d @ school'])
    assert.equal(findContacts(text).length, 0, text)
})
test('whoever wants to apply is heard, and nobody else is taken for one', () => {
  const r = new Reader()
  for (const text of [
    'I want to apply',
    'How do I apply?',
    'admission kaise hoga',
    'I am interested in taking admission in BBA',
    'BCA me admission lena tha',
    'seats available?',
    'मुझे एडमिशन लेना है',
    'फॉर्म कैसे भरें?',
    'mujhe aapke college me padhna hai',
  ])
    assert.ok(r.asks(text).includes('apply'), `${text}: ${r.asks(text)}`)
  for (const [text, want] of [
    ['How to apply for scholarship?', 'scholarship'],
    ['Can I apply with 50%?', 'eligibility'],
    ['Last date to apply?', 'deadline'],
    ['fees for admission', 'fees'],
    ['documents for admission', 'documents'],
    ['not interested in BBA', 'no'],
    ['I have taken admission in another college', 'no'],
    ['kahin aur admission le liya', 'no'],
  ] as const) {
    assert.ok(r.asks(text).includes(want), `${text}: ${r.asks(text)}`)
    assert.ok(!r.asks(text).includes('apply'), text)
  }
  for (const text of [
    'ok sir',
    'Good morning',
    'I do not want to apply',
    'admission ho gaya',
    'How do I join the video call?',
    'I have filled the form',
    'I want to register a complaint',
    'form bhar diya hai',
  ])
    assert.ok(!r.asks(text).includes('apply'), text)
})
test('every topic has a name on the screens too', () => {
  const names = readFileSync(new URL('../web/src/bits.tsx', import.meta.url), 'utf8')
  for (const t of topics) assert.match(names, new RegExp(`\\n  ${t.key}: '`), t.key)
})
