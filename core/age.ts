/**
 * The answer to "Are you 18 or older?". It is read only after the office has asked, and only from a short message.
 * true: under 18. false: 18 or older. null: this says nothing about the age, and a person reads it.
 */
export function under18In(text: string): boolean | null {
  const t = text
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)))
    .replace(/[,.!।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!t || t.length > 60) return null
  const ages = [...t.matchAll(/(?<!\d)([1-6]\d)(?!\d)/g)].map((m) => Number(m[1]))
  if (ages.length > 1) return null
  if (ages.length === 1) {
    if (/under|below|less|se kam|से कम|se chhot|से छोट/.test(t)) return ages[0]! <= 18 ? true : null
    return ages[0]! < 18
  }
  if (t.length > 32 || t.includes('?')) return null
  const first = t.split(' ')[0]!
  if (['no', 'nope', 'nahi', 'nahin', 'nhi', 'na', 'not', 'नहीं', 'नही', 'ना'].includes(first)) return true
  if (['yes', 'y', 'yeah', 'yep', 'haan', 'han', 'ha', 'haa', 'ji', 'हाँ', 'हां', 'जी'].includes(first))
    return /nahi|nahin|नहीं|not/.test(t) ? null : false
  return null
}
export const askAgeText = (first: string, college: string, hindi: boolean) =>
  hindi
    ? `नमस्ते${first ? ` ${first}` : ''}, ${college} से। आगे बढ़ने से पहले एक सवाल: क्या आपकी उम्र 18 साल या उससे ज़्यादा है? हाँ या नहीं लिखें।`
    : `Hi${first ? ` ${first}` : ''}, this is ${college}. One question before we go on: are you 18 or older? Please reply YES or NO.`
