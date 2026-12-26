/** Why a photo of a document can't be used. The student reads exactly these words, never a note of a counsellor. */
export const reasons = {
  glare: {
    name: 'Glare on marks',
    say: 'Light hides some of the marks. Turn off the flash and check that every mark can be read.',
    hindi: 'रोशनी से कुछ अंक छिप गए हैं। फ़्लैश बंद करें और देख लें कि हर अंक पढ़ा जा सके।',
  },
  blurry: {
    name: 'Not sharp',
    say: 'The photo is not sharp. Put the paper on a table and hold the phone still.',
    hindi: 'फ़ोटो साफ़ नहीं है। काग़ज़ मेज़ पर रखें और फ़ोन को स्थिर रखें।',
  },
  cut: {
    name: 'Edges cut off',
    say: 'A part of the page is missing. All four corners have to be in the photo.',
    hindi: 'पन्ने का एक हिस्सा छूट गया है। फ़ोटो में चारों कोने दिखने चाहिए।',
  },
  page2: {
    name: 'Second page missing',
    say: 'The first page is fine and stays with us. We only need page two.',
    hindi: 'पहला पन्ना ठीक है और हमारे पास है। सिर्फ़ दूसरा पन्ना चाहिए।',
  },
  other: { name: 'Another document', say: 'This photo shows another document.', hindi: 'इस फ़ोटो में कोई दूसरा दस्तावेज़ है।' },
} as const
export type Reason = keyof typeof reasons
export const isReason = (x: string): x is Reason => Object.hasOwn(reasons, x)
export const askAgain = (first: string, kind: string, r: Reason, hindi: boolean) =>
  hindi
    ? `नमस्ते${first ? ` ${first}` : ''}, ${kind} के लिए धन्यवाद। ${reasons[r].hindi} कृपया ${r === 'page2' ? 'दूसरे पन्ने की' : 'नई'} फ़ोटो यहाँ भेजें।`
    : `Hi${first ? ` ${first}` : ''}, thank you for the ${kind}. ${reasons[r].say} Please send ${r === 'page2' ? 'a photo of page two' : 'a new photo'} here.`
