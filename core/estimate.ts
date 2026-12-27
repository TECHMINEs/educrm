/**
 * What a first year costs, from the figures that the office approved in its settings, never from the words of a message.
 * Whatever isn't a plain figure for the same year gives no sum: "Confirm with the office" is better than a wrong promise.
 * Used by the screen for the preview, and by the office to check what is sent.
 */
export type Prices = { year: string; until: string; room: string; courses: { name: string; fee: string }[] }
export type Line = { key: 'tuition' | 'room'; amount: number }
export type Estimate = { course: string; year: string; lines: Line[]; total: number }

/** "₹1,85,000" and nothing around it. "from 1.8 lakh" is no figure, and neither is ₹1,23,45: whoever typed that meant something else. */
export function figure(x: string | undefined): number | null {
  const digits = /^\s*(?:₹|rs\.?|inr)?\s*([\d,]+)\s*(?:\/-)?\s*$/i.exec(x ?? '')?.[1]
  // Grouped as in India (1,85,000), as elsewhere (185,000), or not at all.
  if (!digits || !/^(?:\d{3,8}|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)$/.test(digits)) return null
  const n = Number(digits.replaceAll(',', ''))
  return n > 0 && n <= 1e7 ? n : null
}
/** Every sum in a text, however it is written: ₹1,60,000, 160000, 1.6 lakh, 160k. */
export const amounts = (text: string): number[] =>
  [
    ...text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l|k|thousand|hazaa?r|लाख|हज़ार|हजार)?(?![\p{L}\p{M}\d])/giu),
  ].map((m) => {
    const n = Number(m[1]!.replaceAll(',', '')),
      unit = m[2]?.toLowerCase() ?? ''
    return Math.round(n * (/^(?:l|लाख)/.test(unit) ? 1e5 : unit ? 1e3 : 1))
  })
/** The end of a day that really exists. The 31st of February is no day until which a fee can hold. */
export function endOf(day: string): number | null {
  const [y, m, d] = (/^(\d{4})-(\d\d)-(\d\d)$/.exec(day) ?? []).slice(1).map(Number)
  if (!y || !m || !d) return null
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? Date.parse(`${day}T23:59:59+05:30`) : null
}
/** Do the office's fees still hold? One rule for the cost of a year, for approved answers, for SMS texts and for the reply by itself. */
export const inForce = (p: Prices, now: number) => Boolean(p.year.trim()) && (endOf(p.until) ?? 0) > now
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`

export function estimate(p: Prices, course: string, room: boolean, now: number): Estimate | { why: string } {
  if (!p.year.trim() || !p.until) return { why: 'The office has not said for which year its fees are.' }
  if (!inForce(p, now)) return { why: `The fees for ${p.year} are no longer valid. Confirm with the office.` }
  const tuition = figure(p.courses.find((c) => c.name === course)?.fee)
  if (tuition === null) return { why: `There is no clear fee for ${course || 'this course'}. Confirm with the office.` }
  const bed = figure(p.room)
  if (room && bed === null) return { why: 'There is no clear price for a room. Confirm with the office.' }
  const lines: Line[] = [{ key: 'tuition', amount: tuition }, ...(room ? [{ key: 'room' as const, amount: bed! }] : [])]
  return { course, year: p.year, lines, total: lines.reduce((n, l) => n + l.amount, 0) }
}
export const lineName = (key: Line['key'], hindi: boolean) =>
  ({ tuition: ['Tuition', 'पढ़ाई की फ़ीस'], room: ['Shared room with meals', 'साझा कमरा और भोजन'] })[key][hindi ? 1 : 0]!
export function difference(a: Estimate, b: Estimate, hindi: boolean): string {
  const d = b.total - a.total
  if (hindi)
    return d
      ? `इन्हीं चीज़ों के लिए ${b.course} ${rupees(Math.abs(d))} ${d < 0 ? 'कम' : 'ज़्यादा'} है।`
      : `इन्हीं चीज़ों के लिए ${b.course} का खर्च बराबर है।`
  return d
    ? `${b.course} is ${rupees(Math.abs(d))} ${d < 0 ? 'less' : 'more'} for the same items.`
    : `${b.course} costs the same for these items.`
}
export function inText(e: Estimate, first: string, hindi: boolean, other?: Estimate): string {
  const lines = e.lines.map((l) => `${lineName(l.key, hindi)}: ${rupees(l.amount)}`)
  if (e.lines.length > 1) lines.push(`${hindi ? 'कुल' : 'Together'}: ${rupees(e.total)}`)
  return [
    hindi
      ? `नमस्ते${first ? ` ${first}` : ''}, ${e.year} में ${e.course} के एक साल का खर्च:`
      : `Hi${first ? ` ${first}` : ''}, one year of ${e.course} in ${e.year}:`,
    ...lines,
    ...(other ? [difference(e, other, hindi)] : []),
    hindi ? 'अन्य शुल्क और छात्रवृत्ति इसमें शामिल नहीं हैं।' : 'Other charges and scholarships are not included.',
  ].join('\n')
}

/** What a message with a cost promised, item by item: the year, the last day, each line, and the course that it was compared with. */
export type Quote = {
  course: string
  room: boolean
  other: string
  year: string
  until: string
  lines: Line[]
  total: number
  otherLines: Line[]
  at: number
}
export function quote(p: Prices, course: string, room: boolean, other: string, now: number): Quote | { why: string } {
  const e = estimate(p, course, room, now)
  if ('why' in e) return e
  const o = other ? estimate(p, other, room, now) : null
  if (o && 'why' in o) return o
  return {
    course,
    room,
    other,
    year: e.year,
    until: p.until,
    lines: e.lines,
    total: e.total,
    otherLines: o?.lines ?? [],
    at: now,
  }
}
/** The same promise, whenever it was worked out. */
export const sameQuote = (a: Quote, b: Quote) =>
  (['course', 'room', 'other', 'year', 'until', 'total', 'lines', 'otherLines'] as const).every(
    (k) => JSON.stringify(a[k]) === JSON.stringify(b[k]),
  )
const oneYear = (x: string) => x.replace(/^(20\d\d)\s?[-–—−/]\s?(?:20)?(\d\d)$/, '$1-$2'),
  /** By which words each amount is known. Two that were swapped still add up. */
  called: Record<Line['key'], RegExp> = {
    tuition: /tuition|teaching|padhai|पढ़ाई|पढ़ाई|ट्यूशन/iu,
    room: /room|hostel|meals?|stay|कमर|भोजन|हॉस्टल/iu,
  }
/** The course, the year and every figure of the quote still stand in the words, each beside its own name. If one was changed by hand, it is no longer the office's figure. */
export const stillSays = (text: string, q: { course: string; year: string; lines: Line[]; total: number }) => {
  const parts = text.split(/\n+|[;.।]\s|,\s|\s(?:and|plus|और)\s/u),
    beside = (l: Line) =>
      parts.some(
        (x) =>
          x.includes(rupees(l.amount)) &&
          (called[l.key].test(x) || !q.lines.some((o) => o.key !== l.key && called[o.key].test(x))),
      )
  return (
    text.includes(q.course) &&
    (text.match(/20\d\d\s?[-–—−/]\s?(?:20)?\d\d(?!\d)/g) ?? []).every((y) => oneYear(y) === oneYear(q.year)) &&
    text.includes(rupees(q.total)) &&
    q.lines.every(beside)
  )
}

const less = /(?<![\p{L}\p{M}])(?:less|cheaper|lower|fewer|kam|sast[aie]|कम|सस्त[ािीे]+)(?![\p{L}\p{M}])/iu,
  more =
    /(?<![\p{L}\p{M}])(?:more|costlier|dearer|higher|expensive|extra|zyada|jyada|mehng[aie]|ज़्यादा|ज्यादा|अधिक|महँग[ािीे]+|महंग[ािीे]+)(?![\p{L}\p{M}])/iu
/**
 * What a text says about the difference between two courses. A number has no direction: "₹25,000 less" and "₹25,000 more" hold the same one.
 * `wrong`: the right sum, the wrong way round. `unclear`: the sum stands there, and nobody can say by a rule what is meant. `none`: the sum isn't there.
 */
export function comparison(
  text: string,
  q: { course: string; total: number; other: string; otherTotal: number },
): 'right' | 'wrong' | 'unclear' | 'none' {
  const d = q.otherTotal - q.total,
    as = (course: string, total: number): Estimate => ({ course, total, year: '', lines: [] })
  if ([false, true].some((h) => text.includes(difference(as(q.course, q.total), as(q.other, q.otherTotal), h))))
    return 'right'
  if (!d) return 'unclear'
  let found: 'right' | 'unclear' | 'none' = 'none'
  for (const part of text.split(/(?<=[.!?।])\s+|\n+/)) {
    if (!amounts(part).includes(Math.abs(d))) continue
    const way = less.test(part) === more.test(part) ? 0 : less.test(part) ? -1 : 1,
      // "BCA is less than BBA", "BBA से BCA कम है": what it is measured against isn't what it speaks of.
      about = part
        .replace(
          new RegExp(`(?:than|compared (?:to|with)|vs\\.?) (?:${[q.course, q.other].map(plain).join('|')})`, 'giu'),
          ' ',
        )
        .replace(
          new RegExp(
            `(?:${[q.course, q.other].map(plain).join('|')}) (?:se|ke mukable|ki tulna|से|के मुकाबले|की तुलना)`,
            'giu',
          ),
          ' ',
        ),
      [at, otherAt] = [about.indexOf(q.course), about.indexOf(q.other)]
    if (!way || (at < 0 && otherAt < 0)) {
      found = found === 'none' ? 'unclear' : found
      continue
    }
    const speaksOfOther = otherAt >= 0 && (at < 0 || otherAt < at)
    if (way !== Math.sign(speaksOfOther ? d : -d)) return 'wrong'
    found = 'right'
  }
  return found
}
const plain = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
