/**
 * Finds phone numbers and addresses that people write inside a message, however they write them,
 * and takes them out before anyone in the office sees the text.
 */
const words: Record<string, string> = {
  zero: '0', shunya: '0', sunya: '0', shoonya: '0', one: '1', ek: '1', two: '2', do: '2', three: '3', teen: '3', tin: '3',
  four: '4', char: '4', chaar: '4', five: '5', paanch: '5', panch: '5', paach: '5', six: '6', chhe: '6', che: '6', chah: '6', chhah: '6', cheh: '6',
  seven: '7', saat: '7', sat: '7', eight: '8', aath: '8', aat: '8', ath: '8', nine: '9', nau: '9', nou: '9', no: '9',
  'शून्य': '0', 'ज़ीरो': '0', 'जीरो': '0', 'एक': '1', 'दो': '2', 'तीन': '3', 'चार': '4', 'पांच': '5', 'पाँच': '5', 'छह': '6', 'छः': '6', 'छ': '6', 'छे': '6', 'सात': '7', 'आठ': '8', 'नौ': '9', 'नो': '9',
}
/** These also mean something else in English or Hinglish, so they count only between other digits. */
const doubtful = new Set(['do', 'no', 'che', 'sat', 'char', 'tin', 'ath', 'aat', 'o', 'oh', 'l', 'i'])
const repeats: Record<string, number> = { double: 2, dabal: 2, 'डबल': 2, triple: 3, tripal: 3, 'ट्रिपल': 3 }
const looksLikeDigit: Record<string, string> = { o: '0', O: '0', l: '1', I: '1', i: '1', '|': '1', S: '5', s: '5', B: '8', Z: '2', z: '2' }

type Piece = { from: number; to: number; digits: string; doubtful?: boolean; money?: boolean }
export type Found = { kind: 'phone' | 'email' | 'handle' | 'idnumber'; value: string; from: number; to: number }

function digitOf(c: string): string | null {
  if (c >= '0' && c <= '9') return c
  const code = c.codePointAt(0)!
  for (const start of [0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0xff10]) if (code >= start && code <= start + 9) return String(code - start)
  return null
}

function pieces(text: string): Piece[] {
  const out: Piece[] = []
  const token = /[\p{L}\p{M}\p{N}|]+/gu
  let repeat: { times: number; from: number } | null = null
  for (const m of text.matchAll(token)) {
    const word = m[0], from = m.index, to = from + word.length
    const lower = word.toLowerCase()
    if (repeats[lower]) { repeat = { times: repeats[lower]!, from }; continue }
    let digits: string | null = null, unsure = false
    const chars = [...word]
    const real = chars.map(digitOf)
    const count = real.filter((d) => d !== null).length
    if (count === chars.length) digits = real.join('')
    else if (words[lower] !== undefined) { digits = words[lower]!; unsure = doubtful.has(lower) }
    else if (count > 0 && count * 2 >= chars.length && chars.every((c, i) => real[i] !== null || looksLikeDigit[c])) { digits = chars.map((c, i) => real[i] ?? looksLikeDigit[c]).join(''); unsure = chars.length < 3 }
    else if (count > 0) {
      // "ph9810012345" or "9810012345call": letters stuck to a long number
      const inner = /[0-9]{10,13}/.exec(chars.map((c, i) => real[i] ?? c).join(''))
      if (inner) { out.push({ from: from + inner.index, to: from + inner.index + inner[0].length, digits: inner[0] }); repeat = null; continue }
    } else if (word.length === 1 && 'oOlI|'.includes(word)) { digits = looksLikeDigit[word]!; unsure = true }
    if (digits !== null) {
      const before = text.slice(Math.max(0, from - 4), from)
      const money = /(₹|rs\.?|inr)\s*$/i.test(before)
      if (repeat && digits.length === 1) out.push({ from: repeat.from, to, digits: digits.repeat(repeat.times) })
      else out.push({ from, to, digits, doubtful: unsure, money })
    } else out.push({ from, to, digits: '' })
    repeat = null
  }
  return out
}

const between = /^[\s.,;:\-–—_/\\()+*#~|"'•·…]*$/u

function numbers(text: string): Found[] {
  const found: Found[] = []
  const all = pieces(text)
  let run: Piece[] = []
  const finish = () => {
    while (run.length && run[0]!.doubtful) run.shift()
    while (run.length && run.at(-1)!.doubtful && run.reduce((n, p) => n + p.digits.length, 0) > 10) run.pop()
    for (let i = 0; i < run.length; i++) {
      let digits = ''
      for (let j = i; j < run.length && digits.length < 14; j++) {
        digits += run[j]!.digits
        const next = run[j + 1]
        const phone = /^(?:0|91|0?091)?([6-9]\d{9})$/.exec(digits)
        // Take the longer reading first: 91 98100 12345, not the first ten digits of it.
        const longer = next && /^(?:0|91|0?091)[6-9]\d{9}$/.test(digits + next.digits)
        if (phone && !longer) { found.push({ kind: 'phone', value: `+91${phone[1]}`, from: run[i]!.from, to: run[j]!.to }); i = j; break }
        const inFours = run.slice(i, j + 1).length === 3 && run.slice(i, j + 1).every((p) => p.digits.length === 4)
        if (inFours && /^[2-9]\d{11}$/.test(digits)) { found.push({ kind: 'idnumber', value: digits, from: run[i]!.from, to: run[j]!.to }); i = j; break }
      }
    }
    run = []
  }
  for (const piece of all) {
    const last = run.at(-1)
    if (!piece.digits || piece.money) { finish(); continue }
    if (last && !between.test(text.slice(last.to, piece.from))) finish()
    run.push(piece)
  }
  finish()
  return found.map((f) => {
    const plus = /(\+|\(\+?|\(?\+\s?)$/.exec(text.slice(0, f.from))
    return plus ? { ...f, from: f.from - plus[0].length } : f
  })
}

function addresses(text: string): Found[] {
  const found: Found[] = []
  const add = (kind: Found['kind'], pattern: RegExp, tidy = (s: string) => s) => {
    for (const m of text.matchAll(pattern)) found.push({ kind, value: tidy(m[0]), from: m.index, to: m.index + m[0].length })
  }
  add('email', /[\p{L}\d._%+-]+\s?@\s?[\p{L}\d-]+(?:\s?\.\s?[a-z]{2,})+/giu, (s) => s.replace(/\s/g, '').toLowerCase())
  add('email', /[a-z\d._%+-]+(?:\s+(?:dot|\.)\s+[a-z\d_-]+)*\s*[([{]?\s*(?:at|@)\s*[)\]}]?\s*(?:gmail|yahoo|outlook|hotmail|rediffmail|icloud|proton|protonmail)\s*(?:[([{]?\s*(?:dot|\.)\s*[)\]}]?\s*(?:com|in|co|me))+/gi,
    (s) => s.toLowerCase().replace(/[([{)\]}]/g, ' ').replace(/\s+at\s+/, '@').replace(/\s*dot\s*/g, '.').replace(/\s/g, ''))
  add('handle', /[a-z\d._-]{2,}@(?:ok(?:sbi|axis|icici|hdfcbank)|ybl|ibl|axl|paytm|upi|apl)\b/gi)
  add('handle', /(?:https?:\/\/)?(?:wa\.me|t\.me|api\.whatsapp\.com|(?:www\.)?instagram\.com|(?:www\.)?facebook\.com|(?:www\.)?linkedin\.com|discord\.gg|signal\.me)\/\S+/gi)
  add('handle', /(?<=\b(?:insta(?:gram)?|telegram|snap(?:chat)?|ig|tg)\b(?:\s+(?:id|handle|username|pe|par|on|is|hai|:))*\s*[:-]?\s*)@?[a-z\d_.]*[\d_.@][a-z\d_.]+/gi)
  add('handle', /(?<![\w.@])@[a-z\d_.]{3,}/gi)
  return found
}

export const shown = { phone: '[number hidden]', email: '[email hidden]', handle: '[account hidden]', idnumber: '[ID number hidden]' }

export function findContacts(text: string): Found[] {
  const all = [...addresses(text), ...numbers(text)].sort((a, b) => a.from - b.from || b.to - a.to)
  const kept: Found[] = []
  for (const f of all) if (!kept.length || f.from >= kept.at(-1)!.to) kept.push(f)
  return kept
}
export function hideContacts(text: string): { text: string; found: Found[] } {
  const found = findContacts(text)
  let out = '', at = 0
  for (const f of found) { out += text.slice(at, f.from) + shown[f.kind]; at = f.to }
  return { text: out + text.slice(at), found }
}
/** A number split over two messages: "98100" and then "12345". */
export function joinsIntoNumber(before: string, now: string): boolean {
  const cut = before.length + 1
  return numbers(`${before} ${now}`).some((f) => f.from < cut && f.to > cut)
}

export function cleanPhone(value: string): string | null {
  const digits = [...value].map((c) => digitOf(c) ?? '').join('')
  const m = /^(?:0|91|0?091)?([6-9]\d{9})$/.exec(digits)
  return m ? `+91${m[1]}` : null
}
export function cleanEmail(value: string): string | null {
  const v = value.trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v : null
}
/** What the office is allowed to see. The full value never leaves the server. */
export function mask(kind: string, value: string): string {
  if (kind === 'phone') return `+91 ••••• ••${value.slice(-3)}`
  if (kind === 'email') { const [name = '', host = ''] = value.split('@'); return `${name.slice(0, 1)}•••••@${host}` }
  return 'Website visitor'
}
