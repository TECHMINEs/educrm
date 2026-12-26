const minute = 60_000,
  day = 1440 * minute,
  startOfDay = (t: number) => Math.floor((t + 330 * minute) / day) * day - 330 * minute

/** When somebody is in the office. Days: 0 is Sunday. From and to: minutes after midnight, in India. */
export type Hours = { days: number[]; from: number; to: number }

const weekday = (t: number) => new Date(startOfDay(t) + 12 * 60 * minute).getUTCDay()
export const isOpen = (h: Hours, t: number) => {
  const m = (t - startOfDay(t)) / minute
  return h.days.includes(weekday(t)) && m >= h.from && m < h.to
}
export function opensNext(h: Hours, t: number) {
  for (let i = 0; i < 8; i++) {
    const at = startOfDay(t) + i * day + h.from * minute
    if (at > t && h.days.includes(weekday(at))) return at
  }
  return null
}
export function closedSince(h: Hours, t: number) {
  for (let i = 0; i < 8; i++) {
    const at = startOfDay(t) - i * day + h.to * minute
    if (at <= t && h.days.includes(weekday(at))) return at
  }
  return t - 7 * day
}

const english = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  hindi = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार']
/** "tomorrow from 9:30 AM" */
export function inWords(at: number, now: number, inHindi: boolean) {
  const days = Math.round((startOfDay(at) - startOfDay(now)) / day),
    m = Math.round((at - startOfDay(at)) / minute),
    clock = `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''}`
  if (inHindi) return `${['आज', 'कल'][days] ?? hindi[weekday(at)]} ${clock} बजे से`
  return `${['today', 'tomorrow'][days] ?? `on ${english[weekday(at)]}`} from ${clock} ${m < 720 ? 'AM' : 'PM'}`
}
