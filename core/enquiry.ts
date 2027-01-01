import { needsPhone, type FormFields } from './form.ts'

/** What the student's page has to decide without a screen, so that it can be tested without one. */
export type College = { key: string; college: string; courses: string[]; contact: string }
/** The form opens only with the whole answer of the letterbox: without the name of the college nobody knows whom they permit something. */
export function collegeIn(x: unknown): College | null {
  const c = x as Partial<College> | null
  if (!c || typeof c.key !== 'string' || c.key.length < 40) return null
  if (typeof c.college !== 'string' || !c.college.trim()) return null
  if (!Array.isArray(c.courses) || !c.courses.every((v) => typeof v === 'string')) return null
  return { key: c.key, college: c.college, courses: c.courses, contact: typeof c.contact === 'string' ? c.contact : '' }
}

/** Only what the chosen ways need leaves the page. A number that was typed for a way that nobody ticked any more goes nowhere, and hinders nothing. */
export const onlyChosen = <T extends FormFields>(f: T): T => ({
  ...f,
  phone: needsPhone(f.allowed) ? f.phone : '',
  email: f.allowed.includes('email') ? f.email : '',
  parentPhone: f.under18 ? f.parentPhone : '',
})

/** Three things that are not the same: it was taken, it was surely not taken, or nobody knows. */
export type Fate = { is: 'taken' } | { is: 'refused'; wait: number } | { is: 'unknown' }
export function fateOf(status: number, retryAfter: string | null): Fate {
  if (status >= 200 && status < 300) return { is: 'taken' }
  if (status === 429) {
    const s = Number(retryAfter)
    return { is: 'refused', wait: Number.isFinite(s) && s > 0 ? Math.min(Math.ceil(s), 3600) : 300 }
  }
  // The letterbox said no before it kept anything. A fault on its side leaves it open.
  return status >= 400 && status < 500 ? { is: 'refused', wait: 0 } : { is: 'unknown' }
}

/** What was written while the earlier words were on their way. They stay, and nothing that was typed is lost. */
export const newerThan = (gone: string, now: string) =>
  now === gone ? '' : now.startsWith(gone) ? now.slice(gone.length).trimStart() : now
