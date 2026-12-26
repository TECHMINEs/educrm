/**
 * What a first year costs, from the figures that the office approved in its settings, never from the words of a message.
 * Whatever isn't a plain figure for the same year gives no sum: "Confirm with the office" is better than a wrong promise.
 * Used by the screen for the preview, and by the office to check what is sent.
 */
export type Prices = { year: string; until: string; room: string; courses: { name: string; fee: string }[] }
export type Line = { key: 'tuition' | 'room'; amount: number }
export type Estimate = { course: string; year: string; lines: Line[]; total: number }

/** "₹1,85,000" and nothing around it. "from 1.8 lakh" is no figure. */
export function figure(x: string | undefined): number | null {
  const m = /^\s*(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d{3,8})\s*(?:\/-)?\s*$/i.exec(x ?? '')
  const n = m ? Number(m[1]!.replaceAll(',', '')) : 0
  return n > 0 ? n : null
}
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`

export function estimate(p: Prices, course: string, room: boolean, now: number): Estimate | { why: string } {
  if (!p.year.trim() || !p.until) return { why: 'The office has not said for which year its fees are.' }
  const end = Date.parse(`${p.until}T23:59:59+05:30`)
  if (!(end > now)) return { why: `The fees for ${p.year} are no longer valid. Confirm with the office.` }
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
