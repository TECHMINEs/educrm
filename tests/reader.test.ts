import test from 'node:test'
import assert from 'node:assert/strict'
import { Reader, sound } from '../core/reader.ts'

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
/** Hindi as people write it, with words that the reader has met only in the other script or not at all. */
const hindi: Record<string, string[]> = {
  fees: ['एमबीए की पूरी फ़ीस बता दीजिए', 'क्या हर महीने पैसे दे सकते हैं'],
  scholarship: ['मेरिट वालों को कितनी स्कॉलरशिप', 'फीस माफी के लिए आवेदन कैसे करें'],
  hostel: ['क्या लड़कों के हॉस्टल में जगह है', 'हॉस्टल में वाईफाई मिलेगा'],
  eligibility: ['साइंस नहीं थी, बीसीए में एडमिशन मिलेगा', 'एडमिशन के लिए कितने परसेंट चाहिए'],
  deadline: ['फॉर्म भरने की लास्ट डेट', 'क्लास कब शुरू होगी'],
  documents: ['एडमिशन के लिए डॉक्यूमेंट की लिस्ट', 'आधार कार्ड नहीं है तो क्या करें'],
  placement: ['बीटेक के बाद कितना पैकेज मिलता है', 'कैंपस में कौन सी कंपनी आई'],
  visit: ['कॉलेज की लोकेशन भेजिए', 'शनिवार को कैंपस देख सकते हैं'],
  course: ['एमबीए में कौन सी स्पेशलाइजेशन है', 'सिलेबस मिल सकता है'],
  callme: ['प्लीज़ कॉल मी', 'मुझे अभी फ़ोन करिए'],
  parent: ['मेरी मम्मी आपसे मिलना चाहती हैं', 'बेटे के एडमिशन के बारे में पूछना है'],
  payment: ['पेमेंट फेल हो गया पैसे कट गए', 'रिफंड का स्टेटस क्या है'],
  no: ['अब इंटरेस्ट नहीं है', 'दूसरे कॉलेज में एडमिशन हो गया'],
}
test('the reader understands Hindi in its own letters', () => {
  const reader = new Reader(),
    all = Object.entries(hindi).flatMap(([topic, texts]) => texts.map((text) => ({ topic, text }))),
    wrong = all.filter((x) => reader.read(x.text)[0]?.topic !== x.topic)
  console.log(
    `first guess right: ${all.length - wrong.length} of ${all.length}`,
    wrong.map((x) => `${x.text} → ${reader.read(x.text)[0]?.topic ?? 'silent'}`).join('; '),
  )
  assert.ok(wrong.length <= 5)
  assert.equal(sound('हॉस्टल'), sound('hostel'))
  assert.equal(sound('डॉक्यूमेंट'), sound('documents'))
})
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
  assert.ok(first.length / all.length >= 0.9)
  assert.ok(any.length / all.length >= 0.9)
})

test('several questions in one message are all heard', () => {
  const reader = new Reader(),
    heard = (text: string) =>
      reader
        .read(text)
        .map((t) => t.topic)
        .sort()
        .join('+')
  assert.equal(heard('Hostel ki fees kitni hai? Kal 11 baje call kijiye.'), 'callme+hostel')
  assert.equal(heard('What is the last date? Is there a scholarship for 92%?'), 'deadline+scholarship')
  assert.equal(heard('कौन से दस्तावेज़ चाहिए? प्लेसमेंट कैसा है?'), 'documents+placement')
  assert.equal(heard('Hello sir. Good morning. Thank you.'), '')
})
