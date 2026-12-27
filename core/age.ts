/**
 * The answer to "Are you 18 or older today?". It is read only as the answer to that question, on the channel where it was asked,
 * and only if the whole message is nothing but an answer. One word that doesn't belong to it, and a person reads it instead.
 * true: under 18. false: 18 or older. null: not clear.
 */
const yes = 'yes y yeah yep haan han ha haa ji हाँ हां जी'.split(' '),
  no = 'no nope nahi nahin nhi na नहीं नही ना'.split(' '),
  /** Words that may stand around an age without changing it. */
  around =
    "i am im i'm my age is main mai mein hu hun hoon hai h ka ki ke years year yrs yr old saal sal now today abhi only मैं मेरी उम्र हूँ हूं है का की साल अभी meri umar umr aaj आज sir maam ma'am".split(
      ' ',
    )
const teens = ['sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'],
  spelled = /\b(?:sixteen|seventeen|eighteen|nineteen|twenty)\b/g
export function under18In(text: string): boolean | null {
  const t = text
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)))
    .replace(/[,.!।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(spelled, (x) => String(16 + teens.indexOf(x)))
    // "17 years 11 months" is seventeen.
    .replace(/^(.*\b\d\d (?:years?|yrs?|saal|साल)) (?:and |aur )?\d{1,2} (?:months?|mahine|महीने)\b/, '$1')
    .trim()
  if (!t || t.length > 60 || t.includes('?')) return null
  // Said outright.
  if (/^(?:no )?(?:i am |i'm |im )?(?:under|below|less than|not) 18(?: years?)?(?: old)?(?: yet| now| today)?$/.test(t))
    return true
  if (/^(?:abhi )?18 (?:se kam|se chhota|se chhoti|से कम|से छोटा|से छोटी)(?: hu| hun| hoon| hai| हूँ| हूं| है)?$/.test(t))
    return true
  if (/^(?:yes )?(?:i am |i'm |im )?(?:18 ?\+|18 plus|18 (?:or|and) (?:older|above|over)|(?:over|above) 18)$/.test(t))
    return false
  if (/^(?:main |mai )?(?:abhi )?18 (?:saal )?(?:ka|ki) (?:nahi|nahin|nhi) (?:hua|hui)(?: hu| hun| hoon)?$/.test(t))
    return true
  if (/^(?:haan |ji )?(?:main |mai )?18 (?:saal )?(?:ka|ki) ho (?:gaya|gayi|chuka|chuki)(?: hu| hun| hoon)?$/.test(t))
    return false
  let age: number | null = null,
    said: boolean | null = null
  for (const word of t.split(' ')) {
    if (/^\d+$/.test(word)) {
      if (age !== null || word.length !== 2 || word < '10' || word > '69') return null
      age = Number(word)
    } else if (yes.includes(word)) {
      if (said === false) return null
      said = true
    } else if (no.includes(word)) {
      if (said === true) return null
      said = false
    } else if (!around.includes(word)) return null
  }
  if (age === null) return said === null ? null : !said
  // "Yes, 17" and "No, 19" say two things at once.
  if (said !== null && said !== age >= 18) return null
  return age < 18
}
export const askAgeText = (first: string, college: string, hindi: boolean) =>
  hindi
    ? `नमस्ते${first ? ` ${first}` : ''}, ${college} से। हम इसलिए पूछते हैं ताकि पता रहे कि अनुमति किससे लेनी है: क्या आज आपकी उम्र 18 साल या उससे ज़्यादा है? हाँ या नहीं लिखें। 18 से कम हों तो माता या पिता आगे मदद कर सकते हैं।`
    : `Hi${first ? ` ${first}` : ''}, this is ${college}. We ask so that we know whose permission we need: are you 18 or older today? Please reply YES or NO. If you are under 18, a parent can help you go on.`
