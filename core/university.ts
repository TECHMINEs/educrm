import { endOf, rupees } from './estimate.ts'

/** What a university offers, and how several of them stand beside each other. Pure: the screen shows the same sums that the office checks. */
export const modes = { campus: 'On campus', online: 'Online', distance: 'Distance' } as const
export type Mode = keyof typeof modes
/** Sums are for the first year, in whole rupees. null: nobody has said, and that is never a zero. */
export type Offer = {
  id: number
  university: string
  course: string
  mode: Mode
  intake: string
  fee: number | null
  /** Everything else that has to be paid, such as a lab or an examination fee. */
  other: number | null
  room: number | null
  /** Comes back at the end, so it is never part of a sum. */
  deposit: number | null
  lastDay: string
  validUntil: string
  source: string
  checkedBy: string | null
  checkedAt: number
}
export const states = ['wish', 'draft', 'sent', 'correct', 'offer', 'enrolled', 'refused', 'withdrawn'] as const
export type State = (typeof states)[number]
export const stateName: Record<State, string> = {
  wish: 'Considering',
  draft: 'Preparing',
  sent: 'Handed in',
  correct: 'To be corrected',
  offer: 'Has an offer',
  enrolled: 'Enrolled',
  refused: 'Refused',
  withdrawn: 'Withdrawn',
}
export type StepKey = 'abc' | 'deb' | 'form' | 'papers' | 'fee' | 'confirmed'
export const stepName: Record<StepKey, string> = {
  abc: 'Has an ABC ID',
  deb: 'Has a DEB ID',
  form: 'University’s form is filled in',
  papers: 'University has the documents',
  fee: 'University’s fee is paid',
  confirmed: 'University has confirmed the admission',
}
export type Compared = Offer & {
  /** The first year, with everything that is known. null: the figures hold no longer, so none is said. */
  total: number | null
  /** Nothing that belongs into the sum is missing. */
  complete: boolean
  missing: ('fee' | 'other' | 'room')[]
  stale: boolean
}
/** The same things for the same time beside each other. An online course has no room, and that is no gap. */
export function compareOffers(list: Offer[], room: boolean, now: number): Compared[] {
  return list.map((x) => {
    const stale = !((endOf(x.validUntil) ?? 0) > now),
      parts = [
        ['fee', x.fee] as const,
        ['other', x.other] as const,
        ...(room && x.mode === 'campus' ? [['room', x.room] as const] : []),
      ],
      missing = parts.filter(([, n]) => n === null).map(([k]) => k),
      sum = parts.reduce((n, [, a]) => n + (a ?? 0), 0)
    return { ...x, stale, missing, complete: !missing.length && !stale, total: stale || x.fee === null ? null : sum }
  })
}
const partName = { fee: ['the fee', 'फ़ीस'], other: ['other charges', 'अन्य शुल्क'], room: ['a room', 'कमरा'] } as const
/** For the family, in one language. What isn't known is said in words, and what came back at the end stands apart. */
export function comparisonText(list: Compared[], first: string, room: boolean, hindi: boolean): string {
  const line = (x: Compared) => {
    const name = `${x.course}, ${x.university} (${hindi ? { campus: 'कैंपस', online: 'ऑनलाइन', distance: 'दूरस्थ' }[x.mode] : modes[x.mode].toLowerCase()})`
    if (x.total === null)
      return `${name}: ${hindi ? 'ताज़ा फ़ीस विश्वविद्यालय से पूछनी होगी' : 'we have to ask the university for the present fee'}`
    const gaps = x.missing.map((k) => partName[k][hindi ? 1 : 0]).join(hindi ? ' और ' : ' and '),
      more = [
        gaps && (hindi ? `${gaps} अभी पता नहीं` : `${gaps} not known yet`),
        x.deposit &&
          (hindi ? `${rupees(x.deposit)} जमा राशि अलग, वापस मिलती है` : `a deposit of ${rupees(x.deposit)} comes back`),
        x.lastDay && (hindi ? `आख़िरी तारीख़ ${inDay(x.lastDay, true)}` : `last day ${inDay(x.lastDay, false)}`),
      ].filter(Boolean)
    return `${name}: ${gaps ? (hindi ? 'कम से कम ' : 'at least ') : ''}${rupees(x.total)}${more.length ? `. ${more.join('; ')}` : ''}`
  }
  return [
    hindi
      ? `नमस्ते${first ? ` ${first}` : ''}, पहले साल का खर्च${room ? ', कमरे के साथ' : ''}:`
      : `Hi${first ? ` ${first}` : ''}, the first year${room ? ' with a shared room' : ''}:`,
    ...list.map(line),
    hindi ? 'सीट और छात्रवृत्ति विश्वविद्यालय तय करता है।' : 'The university decides on seats and scholarships.',
  ].join('\n')
}
export const inDay = (d: string, hindi: boolean) =>
  new Date(`${d}T12:00:00+05:30`).toLocaleDateString(hindi ? 'hi-IN' : 'en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'long',
  })
