/** The figures of docs/EduCRM-cost-per-seat.xlsx, so that anybody can change an assumption and see what follows. Nothing here is measured in this office. */
export type Assume = { seats: number; pc: 'there' | 'new'; relay: number; usage: 'none' | 'free' | 'charged' }
export const published: Assume = { seats: 100, pc: 'there', relay: 0, usage: 'none' }
const months = 36,
  hoursInMonth = 730,
  unit = 8
/** A busy counsellor, before tax, partly assumed: 30 WhatsApp answers, 2 marketing messages, 2 SMS and 60 call minutes a day. */
export const perCounsellor = { none: 0, free: 835.2812, charged: 923.8312 }
export function seatCost(a: Assume) {
  const lines = [
      { name: 'Computer, over 3 years', amount: a.pc === 'new' ? 34299 / months : 0 },
      { name: 'Backup drive, over 3 years', amount: 4000 / months },
      { name: 'Electricity, day and night', amount: (((a.pc === 'new' ? 15 : 35) * hoursInMonth) / 1000) * unit },
      { name: 'Letterbox', amount: a.relay },
    ],
    office = lines.reduce((n, l) => n + l.amount, 0),
    seats = Math.max(1, Math.min(1000, Math.round(a.seats) || 1)),
    usage = perCounsellor[a.usage]
  return { lines, office, seats, shared: office / seats, usage, total: office / seats + usage }
}
