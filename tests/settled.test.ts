import test from 'node:test'
import assert from 'node:assert/strict'
import { Reader } from '../core/reader.ts'

const reader = new Reader(),
  asks = (text: string) => reader.asks(text).sort().join(' ')

/** Said beside a real question, these only tell what the student knows already. Written before the rule, and not taken from its patterns. */
test('what somebody knows already is no question, if they ask something else', () => {
  for (const [text, topics] of [
    ['I already know the fees. Is there a hostel?', 'hostel'],
    ['I know the hostel charges, what is the last date to apply?', 'deadline'],
    ['Got the fee sheet, thanks. Is there any scholarship for girls?', 'scholarship'],
    ['Scholarship is clear now. How much is the hostel?', 'hostel'],
    ['fees ka pata hai, hostel milega kya?', 'hostel'],
    ['Documents ki list mil gayi. Last date kya hai?', 'deadline'],
    ['फ़ीस मालूम है। हॉस्टल है क्या?', 'hostel'],
    ['हॉस्टल का पता है, छात्रवृत्ति मिलती है क्या?', 'scholarship'],
    ['We have seen the campus. Which documents do you need?', 'documents'],
  ] as const)
    assert.equal(asks(text), topics, text)
})

/** Losing a question costs a student, and one too many costs a click. So whatever could be a question stays one. */
test('nothing that could be a question is lost', () => {
  for (const [text, topic] of [
    ['I have a question about the fees. Also, is there a hostel?', 'fees'],
    ['I don’t know the fees. Is there a hostel?', 'fees'],
    ['Fees ka pata nahi hai. Hostel hai kya?', 'fees'],
    ['I know the fees are high, can you reduce them?', 'fees'],
    ['I already know the fees.', 'fees'],
    ['Do you know the fees? Is there a hostel?', 'fees'],
    ['Already asked twice about the hostel. What is the last date?', 'hostel'],
    ['Doubt regarding hostel. What are the fees?', 'hostel'],
    ['हॉस्टल का पता नहीं चला। फ़ीस कितनी है?', 'hostel'],
    ['Hostel ke baare mein kisi ne bataya nahi. Last date kya hai?', 'hostel'],
    ['We know nothing about the scholarship. When is the last date?', 'scholarship'],
  ] as const)
    assert.ok(reader.asks(text).includes(topic), `${text} → ${asks(text)}`)
  // Got it, but it isn't clear: something stays open beside the hostel, and a person reads what it is.
  assert.equal(reader.asks('I got the fee sheet but the amount is not clear. Is there a hostel?').length, 2)
})
