import type { Office } from './office.ts'

/** What a student may see of their own file: how far it is, which documents are missing, and the appointment. Never a note, a name of a colleague or an inner stage. */
export type Standing = {
  /** The file is closed. What was shown before no longer holds; the reason stays in the office. */
  ended?: boolean
  step: number
  papers: { kind: string; done: boolean; state?: 'done' | 'review' | 'again' | 'missing'; reason?: string | null; asked?: number }[]
  appointment: { what: 'call' | 'visit'; at: number } | null
  counsellor: string
}
/** The student's words for our stages. "New" and "Contacted" are the same to them: we are talking. */
export const standingSteps = ['Question', 'Applied', 'Documents', 'Offer', 'Welcome'] as const
const stepOf: Record<string, number> = {
  New: 0,
  Contacted: 0,
  Counselled: 0,
  Applied: 1,
  Documents: 2,
  Offer: 3,
  Enrolled: 4,
}

/** What the office asks for with one paper at this moment. If it asks again, also with the same words, this is another one. */
export const askFor = (p: Standing['papers'][number]) => [p.state ?? (p.done ? 'done' : 'missing'), p.reason ?? '', p.asked ?? ''].join('|')

export function standingOf(o: Office, id: number): Standing | null {
  const s = o.db.get('SELECT * FROM students WHERE id = ?', id)
  if (!s || s.erased_at || s.stage === 'Closed' || (s.under18 && !s.parent_ok_at)) return null
  return {
    step: stepOf[s.stage] ?? 0,
    papers: o.paperStates(id).map(({ kind, done, state, reason, asked }) => ({
      kind,
      done,
      state,
      reason,
      ...(asked ? { asked } : {}),
    })),
    appointment: s.next_at && s.next_kind && s.next_at > o.now() ? { what: s.next_kind, at: s.next_at } : null,
    counsellor: s.owner_id ? (o.person(s.owner_id)?.name.split(' ')[0] ?? '') : '',
  }
}
