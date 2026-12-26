import { topics } from './words.ts'
import { papers, type Channel } from './types.ts'

/**
 * A case in short, for whoever takes it over or picks up the phone: what was asked and is still open, what was said on the phone, what is missing,
 * how they want to be reached. Everything in it is taken from the file, word for word or counted, so nothing can be made up.
 */
export type Short = {
  since: number
  messages: number
  channels: Channel[]
  asked: { name: string; open: boolean }[]
  note: { text: string; person: string | null; at: number } | null
  /** Their own words about when or how to reach them. */
  wish: { text: string; at: number } | null
  missing: string[]
}
type Event = {
  at: number
  channel: string
  direction: string
  kind: string
  text: string
  person: string | null | undefined
  extra: any
  status: string
}
export function shorten(
  s: { created_at: number; stage: string },
  events: Event[],
  inOrder: string[],
  /** Kept one by one since questions are followed. For older files, a real answer still settles what was asked before it. */
  open: { topic: string }[] = [],
  followed: string[] = [],
): Short | null {
  const real = events.filter((e) => e.direction !== 'office')
  if (!real.length) return null
  // A talk or a written answer settles what was asked before it. The reply by itself answers only what it names.
  const settles = (e: Event) =>
      e.direction === 'out' &&
      !['held', 'stopped', 'failed'].includes(e.status) &&
      e.extra.auto === undefined &&
      !e.extra.many &&
      (e.kind === 'message' || e.extra.outcome === 'Talked'),
    // By place and not by time: two things can happen in the same second.
    answered = real.findLastIndex(settles),
    asked = new Map<string, boolean>()
  real.forEach((e, i) => {
    const topic = e.direction === 'in' && !e.extra.claims && !e.extra.parent && e.extra.topic
    if (topic && !['no', 'parent'].includes(topic))
      asked.set(topic, i > answered && !real.slice(i).some((x) => x.extra.auto === topic))
  })
  for (const topic of followed)
    asked.set(
      topic,
      open.some((q) => q.topic === topic),
    )
  const last = <T>(list: T[]) => list.at(-1),
    note = last(
      events.filter(
        (e) => e.text && (e.kind === 'note' || (e.kind === 'call' && e.direction === 'out') || e.kind === 'video'),
      ),
    ),
    wish = last(real.filter((e) => e.direction === 'in' && e.extra.wish))
  const cut = (x: string, n: number) => (x.length > n ? `${x.slice(0, n).replace(/\s+\S*$/, '')}…` : x)
  return {
    since: s.created_at,
    messages: real.length,
    channels: [...new Set(real.map((e) => e.channel as Channel))],
    asked: [...asked].map(([key, open]) => ({
      name: topics.find((t) => t.key === key)?.name ?? 'Another question',
      open,
    })),
    note: note ? { text: cut(note.text, 180), person: note.person ?? null, at: note.at } : null,
    wish: wish ? { text: cut(wish.text, 140), at: wish.at } : null,
    missing: ['Applied', 'Documents'].includes(s.stage) ? papers.filter((p) => !inOrder.includes(p)) : [],
  }
}
