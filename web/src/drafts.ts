import type { Channel } from '../../core/types.ts'

/**
 * What was begun and not sent yet, while this page is open. A note for the office and a message to somebody are two different things,
 * so they are kept apart and never turn into each other. A message is kept with whom it is for, by which way, when, and with which file.
 * Nothing is stored. Everything goes when somebody locks, signs out, is signed out, or another person takes the seat.
 */
export type Priced = { course: string; room: boolean; total: number; other?: string }
/** An approved answer that stands in the words, and what it rested on when it was put in. */
export type Took = { topic: string; mark: string }
export type Begun = {
  text: string
  to: 'student' | 'parent'
  channel: Channel
  sheet: number
  later: number
  priced?: Priced | null
  /** Which questions it answers, where the counsellor said so by hand. */
  mine?: Record<number, boolean>
  took?: Took[]
}
const messages = new Map<number, Begun>(),
  notes = new Map<number, string>(),
  /** Which of the two was on the screen last. */
  atNote = new Set<number>()

export const drafts = {
  message: (id: number) => messages.get(id),
  note: (id: number) => notes.get(id) ?? '',
  wasNote: (id: number) => atNote.has(id),
  keepMessage(id: number, d: Begun) {
    if (d.text || d.sheet) messages.set(id, d)
    else messages.delete(id)
  },
  keepNote(id: number, text: string) {
    if (text) notes.set(id, text)
    else notes.delete(id)
  },
  showNote(id: number, yes: boolean) {
    if (yes) atNote.add(id)
    else atNote.delete(id)
  },
  /** This file is no longer theirs. */
  forget(id: number) {
    messages.delete(id)
    notes.delete(id)
    atNote.delete(id)
  },
  clear() {
    messages.clear()
    notes.clear()
    atNote.clear()
  },
}
type Way = { channel: string; ok: boolean }
/** A kept message goes on only where it was going. If that way is closed now, a person has to say who should get it. */
export const mayResume = (d: Begun, student: Way[], parent: Way[]) =>
  Boolean((d.to === 'parent' ? parent : student).find((w) => w.channel === d.channel)?.ok)
globalThis.addEventListener?.('educrm-locked', () => drafts.clear())
