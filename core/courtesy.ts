/**
 * "Thank you so much, ma'am 🙏" after an answer closes a talk. It is no new question, so nobody has to answer it.
 * Every single word has to be known here. One other word, or a question mark, and a person reads it.
 */
const thanks =
    'thank|thanks|thankyou|thankss?|thanx|thnx|thnks|thx|tnx|ty|tysm|dhanyavaad|dhanyavad|dhanyawad|dhanyawaad|shukriya|noted|got it|understood|samajh gaya|samajh gayi|welcome|धन्यवाद|शुक्रिया|समझ गया|समझ गई|समझ गयी|🙏',
  /** After "Shall we send the fee sheet?" these say yes, and then somebody has to act. */
  agrees =
    'ok|okay|okk+|okie|k|kk|ji|sure|fine|alright|all right|great|good|cool|nice|perfect|wonderful|accha|acha|achha|theek hai|thik hai|theek|thik|hmm+|ठीक है|ठीक|अच्छा|जी|👍|👌|✅|😊|🙂|☺|😀|😃|😄|❤|💯',
  around =
    "you|u|so much|very much|a lot|much|very|for (?:the|your) (?:info|information|help|reply|details|support|time|quick reply)|for (?:replying|helping)|sir|mam|maam|ma'am|madam|bhaiya|didi|aapka|aap ka|bahut|बहुत|सर|मैम|आपका|और|and"
const all = new RegExp(
    `^(?:(?:${[around, thanks, agrees].join('|')})(?![\\p{L}\\p{M}\\p{N}])[\\s,.!~\\ufe0f]*)+$`,
    'iu',
  ),
  has = (x: string) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${x})(?![\\p{L}\\p{M}\\p{N}])`, 'iu')
const yes = has(agrees),
  thanked = has(thanks)
/** `asked`: our last message ended with a question or offered something. Then only plain thanks close the talk. */
export function onlyCourtesy(text: string, asked: boolean): boolean {
  // Skin colours, and one sign many times.
  const t = text
    .replace(/[\u{1f3fb}-\u{1f3ff}\u200d]/gu, '')
    .replace(/’/g, "'")
    .replace(/(\p{Extended_Pictographic})\ufe0f?/gu, '$1 ')
    .trim()
  if (!t || t.length > 90 || !all.test(t)) return false
  return asked ? thanked.test(t) && !yes.test(t) : thanked.test(t) || yes.test(t)
}
