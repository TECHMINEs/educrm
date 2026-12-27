const minute = 60_000,
  day = 1440 * minute,
  startOfDay = (t: number) => Math.floor((t + 330 * minute) / day) * day - 330 * minute

/** A date on which nobody is here although the week says so, like 2027-01-26, Republic Day. */
export type DayOff = { day: string; name: string }
/** When somebody is in the office. Days: 0 is Sunday. From and to: minutes after midnight, in India. */
export type Hours = { days: number[]; from: number; to: number; off?: DayOff[] }

export const dateIn = (t: number) => new Date(t + 330 * minute).toISOString().slice(0, 10)
/** So many closed days in a row are looked through, for a long winter break. */
const far = 60

const weekday = (t: number) => new Date(startOfDay(t) + 12 * 60 * minute).getUTCDay()
const worksOn = (h: Hours, t: number) => h.days.includes(weekday(t)) && !h.off?.some((o) => o.day === dateIn(t))
export const isOpen = (h: Hours, t: number) => {
  const m = (t - startOfDay(t)) / minute
  return m >= h.from && m < h.to && worksOn(h, t)
}
export function opensNext(h: Hours, t: number) {
  for (let i = 0; i < far; i++) {
    const at = startOfDay(t) + i * day + h.from * minute
    if (at > t && worksOn(h, at)) return at
  }
  return null
}
export function closedSince(h: Hours, t: number) {
  for (let i = 0; i < far; i++) {
    const at = startOfDay(t) - i * day + h.to * minute
    if (at <= t && worksOn(h, at)) return at
  }
  return t - 7 * day
}

/** What a manager typed, as a list that the program can trust: real dates, each once, in their order. */
export function daysOff(list: unknown): DayOff[] {
  const found = new Map<string, DayOff>()
  for (const o of Array.isArray(list) ? list.slice(0, 200) : []) {
    const at = /^20\d\d-\d\d-\d\d$/.test(String(o?.day)) ? Date.parse(`${o.day}T00:00:00Z`) : NaN
    if (new Date(Number.isNaN(at) ? 0 : at).toISOString().slice(0, 10) === o?.day)
      found.set(o.day, {
        day: o.day,
        name: String(o.name ?? '')
          .trim()
          .slice(0, 40),
      })
  }
  return [...found.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(0, 80)
}

/** How much of the time between two moments the office was open, by the hours that hold today. */
export function openBetween(h: Hours, from: number, to: number) {
  let sum = 0
  for (let d = startOfDay(from), i = 0; d < to && i < 400; d += day, i++)
    if (worksOn(h, d + 12 * 60 * minute))
      sum += Math.max(0, Math.min(to, d + h.to * minute) - Math.max(from, d + h.from * minute))
  return sum
}

const english = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  hindi = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार']
/** "tomorrow from 9:30 AM" */
export function inWords(at: number, now: number, inHindi: boolean) {
  const days = Math.round((startOfDay(at) - startOfDay(now)) / day),
    m = Math.round((at - startOfDay(at)) / minute),
    clock = `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''}`
  // Further away than a week, the name of the day alone would mean the wrong one.
  const date = (x: string) =>
    days > 6
      ? `, ${new Date(at).toLocaleDateString(x, { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long' })}`
      : ''
  if (inHindi) return `${['आज', 'कल'][days] ?? hindi[weekday(at)] + date('hi-IN')} ${clock} बजे से`
  return `${['today', 'tomorrow'][days] ?? `on ${english[weekday(at)]}${date('en-IN')}`} from ${clock} ${m < 720 ? 'AM' : 'PM'}`
}
