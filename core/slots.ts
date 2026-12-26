import { day, hour, minute, type Office } from './office.ts'
import { isOpen } from './hours.ts'

/**
 * One counsellor can talk with one family at a time. A time is taken by an appointment, or for a day by one that was offered and not answered yet.
 * Whoever asks learns only that it is taken, never by whom.
 */
export const heldFor = 24 * 36e5
export function taken(o: Office, owner: number | null, at: number, except: number): boolean {
  if (!owner) return false
  const length = o.settings.callMinutes * minute
  return Boolean(
    o.db.get(
      `SELECT 1 FROM students WHERE owner_id = ? AND id <> ? AND next_kind IS NOT NULL AND next_at > ? AND next_at < ? AND stage NOT IN ('Closed') AND erased_at IS NULL
       UNION ALL
       SELECT 1 FROM proposals p JOIN students s ON s.id = p.student_id WHERE s.owner_id = ? AND s.id <> ? AND p.at > ? AND p.at < ? AND p.made_at > ? AND s.stage NOT IN ('Closed') AND s.erased_at IS NULL LIMIT 1`,
      owner,
      except,
      at - length,
      at + length,
      owner,
      except,
      at - length,
      at + length,
      o.now() - heldFor,
    ),
  )
}
/** The nearest times that really are possible: in office hours, not in the past, not taken. */
export function nearest(o: Office, owner: number | null, wish: number, except: number, n = 2): number[] {
  const step = o.settings.callMinutes * minute,
    found: number[] = []
  // Within the same hours first, then up to a week away.
  for (let i = 1; i * step < 7 * day && found.length < n; i++)
    for (const at of [wish + i * step, wish - i * step])
      if (
        found.length < n &&
        at > o.now() + 5 * minute &&
        isOpen(o.settings.hours, at) &&
        isOpen(o.settings.hours, at + step - minute) &&
        (i * step < 7 * day || at > wish) &&
        !taken(o, owner, at, except)
      )
        found.push(at)
  return found.sort((a, b) => a - b)
}
export const clockIn = (at: number, hindi: boolean) => {
  const f = (x: Intl.DateTimeFormatOptions) =>
    new Date(at).toLocaleString(hindi ? 'hi-IN' : 'en-IN', { timeZone: 'Asia/Kolkata', ...x })
  const m = Math.round(((at + 5.5 * hour) % day) / minute),
    h = Math.floor(m / 60),
    clock = `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}`
  return hindi
    ? `${f({ weekday: 'long' })}, ${f({ day: 'numeric', month: 'long' })} को ${h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : 'शाम'} ${clock} बजे`
    : `${clock} ${h < 12 ? 'AM' : 'PM'} on ${f({ weekday: 'long' })}, ${f({ day: 'numeric', month: 'long' })}`
}
export const askForTime = (first: string, wish: number, at: number, hindi: boolean) =>
  hindi
    ? `नमस्ते${first ? ` ${first}` : ''}, जो समय आपने चाहा था वह खाली नहीं है। क्या ${clockIn(at, true)} बात करना ठीक रहेगा?`
    : `Hi${first ? ` ${first}` : ''}, the time you asked for is not free any more. Would ${clockIn(at, false)} work for you?`
