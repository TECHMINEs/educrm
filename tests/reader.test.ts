import test from 'node:test'
import assert from 'node:assert/strict'
import { Reader } from '../core/reader.ts'

/** Written apart from the examples in words.ts, and never shown to the reader. */
const unseen: Record<string, string[]> = {
  fees: [
    'sir btech ki fees bata do',
    'how much is bcom per semester',
    'fees kitna hoga hostel chod ke',
    'बीसीए की फीस बताइए',
    'whats the fee for mba program',
  ],
  scholarship: [
    'my marks 94% scholarship kitna milega',
    'do you give scholarship to sports players',
    'छात्रवृत्ति के लिए कितने नंबर चाहिए',
    'any fee concession for merit students',
  ],
  hostel: [
    'hostel me ac hai kya',
    'is there hostel for boys',
    'hostel ka khana kaisa hai',
    'girls ke liye hostel safe hai na',
    'room sharing kitne logo ki',
  ],
  eligibility: [
    '12th me 52% hai kya mai bba kar sakta hu',
    'is maths needed for bca',
    'can arts student apply for bba',
    'minimum percentage for btech',
  ],
  deadline: [
    'form bharne ki last date',
    'admission kab tak chalega',
    'are seats still available',
    'classes start kab hogi',
  ],
  documents: [
    'admission ke time kya documents lagenge',
    'is aadhaar needed for admission',
    'marksheet upload nahi ho rahi',
    'which certificates should i carry',
  ],
  placement: [
    'placement kitni hoti hai bba me',
    'avg package of btech',
    'which companies visited last year',
    'internship milegi kya second year me',
  ],
  visit: [
    'kya mai campus dekhne aa sakta hu',
    'send me college location',
    'metro se kaise aaye',
    'is campus open on sunday',
  ],
  course: [
    'bba me kaun se subject hai',
    'difference between bca and btech',
    'is your degree ugc approved',
    'duration of mba',
  ],
  callme: ['please call me back', 'mujhe phone karo sham ko', 'can someone call me now', 'call kijiye please'],
  parent: ['mai riya ki mummy hu', 'i want admission for my daughter', 'mere bete ka admission karana hai'],
  payment: [
    'payment kiya but receipt nahi aayi',
    'money got deducted twice',
    'upi failed paise kat gaye',
    'refund kab tak aayega',
  ],
  no: [
    'i already got admission somewhere else',
    'not interested please',
    'mujhe admission nahi chahiye',
    'dont call me again',
  ],
}
/** Also never shown to the reader. A wrong suggestion here is worse than none. */
const nothing = [
  'hello',
  'hi sir',
  'good morning',
  'ok thank you',
  'thanks a lot',
  'Sent a voice message',
  'Sent a photo',
  'haan ji',
  'theek hai',
  'I will tell you tomorrow',
  'kal batata hu',
  'who is this',
  'are you there',
  'please reply',
  'Reached home. Thank you for the tour!',
  'yes',
  'my name is Rahul',
  'how are you',
  'sorry late reply',
  'achha',
  'Lunch time?',
  'asdf qwer',
  'what about the library',
  'is there a gym',
  'cricket team hai kya',
  'can I bring my laptop',
  'ragging hoti hai kya',
  'rain today',
  'नमस्ते',
  'धन्यवाद',
  'ठीक है',
  'see you on monday',
  'my brother says hi',
  'abhi train me hu',
  'network problem',
  'ha bolo',
]
test('the reader stays silent when there is nothing to answer', () => {
  const reader = new Reader(),
    wrong = nothing.filter((t) => reader.read(t).length)
  console.log(
    `silent for ${nothing.length - wrong.length} of ${nothing.length}`,
    wrong.map((t) => `${t} → ${reader.read(t)[0]!.topic}`).join('; '),
  )
  assert.ok(wrong.length <= 5)
  assert.ok(!nothing.some((t) => reader.read(t)[0]?.topic === 'no'))
})
test('the reader finds the topic of messages it has never seen', () => {
  const reader = new Reader(),
    all = Object.entries(unseen).flatMap(([topic, texts]) => texts.map((text) => ({ topic, text })))
  const first = all.filter((x) => reader.read(x.text)[0]?.topic === x.topic),
    any = all.filter((x) => reader.read(x.text).some((r) => r.topic === x.topic))
  console.log(
    `first guess right: ${first.length} of ${all.length}; among the suggestions: ${any.length} of ${all.length}`,
  )
  for (const x of all)
    if (!first.includes(x))
      console.log('  ', x.topic, '|', x.text, '→', JSON.stringify(reader.read(x.text).map((r) => r.topic)))
  assert.ok(first.length / all.length >= 0.8)
  assert.ok(any.length / all.length >= 0.88)
})
