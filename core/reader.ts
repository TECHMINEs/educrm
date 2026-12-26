import { more, moreSmallTalk } from './examples.ts'
import { smallTalk, topics } from './words.ts'

/** What a provider's reader writes when there are no words, such as "Sent a photo". */
const noWords = /^Sent an? [a-z ]+$/

/**
 * Reads what a message is about, on the office computer. Naive Bayes over words and short letter groups,
 * so that spelling mistakes and Hindi in English letters still count. No message leaves the office for this.
 */
/** Polite words say nothing about the topic. */
const polite = new Set(
  'hi hii hello hey sir maam mam madam please pls plz thanks thank thankyou thx ok okay ji and the a an'.split(' '),
)
const byEar: Record<string, string> = Object.fromEntries(
  'कk खk गg घg चc छc जj झj टt ठt डd ढd णn तt थt दd धd नn पp फf बb भb मm यy रr लl वv शs षs सs हh ृr ऋr'
    .split(' ')
    .map((x) => [x[0]!, x.slice(1)]),
)
/** How a word sounds without its vowels, in either script: "हॉस्टल" and "hostel" are both "hstl", "फ़ीस" and "fees" both "fs". */
export function sound(word: string): string {
  const out = /[\u0900-\u097f]/.test(word)
    ? [
        ...word
          .normalize('NFD')
          .replace(/[ंँ](?=[पफबभम])/g, 'म')
          .replace(/[ंँ]/g, 'न'),
      ]
        .map((c) => byEar[c] ?? '')
        .join('')
    : word
        .replace(/sch/g, 'sk')
        .replace(/ph/g, 'f')
        .replace(/ch/g, '1')
        .replace(/c(?=[eiy])/g, 's')
        .replace(/ck|q/g, 'k')
        .replace(/c/g, 'k')
        .replace(/1/g, 'c')
        .replace(/tion/g, 'sn')
        .replace(/g(?=[ei])/g, 'j')
        .replace(/z/g, 'j')
        .replace(/w/g, 'v')
        .replace(/x/g, 'ks')
        .replace(/(?<=[bcdgjkpst])h/g, '')
        .replace(/[aeiou]/g, '')
        .replace(/[^a-z]/g, '')
  const plain = out.replace(/(?<=.)y/g, '').replace(/(.)\1+/g, '$1')
  return plain.length > 3 ? plain.replace(/s$/, '') : plain
}
export function features(text: string): string[] {
  const clean = text
    .toLowerCase()
    .replace(/\[[^\]]*hidden\]/g, ' ')
    .replace(/[^\p{L}\p{M}\p{N}% ]/gu, ' ')
  const out: string[] = []
  for (const word of clean.split(/\s+/)) {
    if (!word || polite.has(word)) continue
    out.push(`w:${word}`)
    const ear = sound(word)
    if (ear.length > 2 || (ear.length === 2 && word.length > 3)) out.push(`s:${ear}`, `s:${ear}`)
    const padded = `<${word}>`
    for (let n = 3; n <= 4; n++) for (let i = 0; i + n <= padded.length; i++) out.push(padded.slice(i, i + n))
  }
  return out
}
export const lines = (list: string) => list.split('\n').filter(Boolean)
export type Example = { text: string; topic: string }
/** `silence` is how much stronger small talk has to be before it wins. Below `first`, the best guess is too weak to be shown: a wrong suggestion costs more trust than none. */
const tuned = { silence: 1, share: 0.6, seen: 2, first: 0.35 }
export class Reader {
  private counts = new Map<string, Map<string, number>>()
  private totals = new Map<string, number>()
  private known = new Set<string>()
  private inTopics = new Map<string, number>()
  constructor(
    examples: Example[] = [
      ...topics.flatMap((t) => t.examples.map((text) => ({ text, topic: t.key }))),
      ...Object.entries(more).flatMap(([topic, list]) => lines(list).map((text) => ({ text, topic }))),
      ...[...smallTalk, ...lines(moreSmallTalk)].map((text) => ({ text, topic: '' })),
    ],
  ) {
    for (const e of examples) {
      const counts = this.counts.get(e.topic) ?? new Map<string, number>()
      this.counts.set(e.topic, counts)
      for (const f of features(e.text)) {
        counts.set(f, (counts.get(f) ?? 0) + 1)
        this.totals.set(e.topic, (this.totals.get(e.topic) ?? 0) + 1)
        this.known.add(f)
        this.inTopics.set(f, (this.inTopics.get(f) ?? 0) + 1)
      }
    }
  }
  /** The best topics with a share of certainty each. Empty when nothing fits well enough: no guess is better than a wrong one. */
  read(text: string): { topic: string; sure: number }[] {
    const whole = this.one(text),
      parts = text
        .split(/(?<=[.!?।])\s+|\n+/)
        .map((x) => x.trim())
        .filter((x) => x.split(/\s+/).length > 1)
    if (parts.length < 2) return whole
    // People ask two or three things at once. Each sentence is read by itself, and only a clear one adds its topic.
    const found = new Map(whole.map((t) => [t.topic, t.sure]))
    for (const part of parts.slice(0, 8)) {
      const t = this.one(part)[0]
      if (t && t.sure >= 0.6) found.set(t.topic, Math.max(t.sure, found.get(t.topic) ?? 0))
    }
    return [...found]
      .map(([topic, sure]) => ({ topic, sure }))
      .sort((a, b) => b.sure - a.sure)
      .slice(0, 3)
  }
  /** What somebody really asked, one clear topic for each sentence. A second guess about the same sentence is no second question. */
  asks(text: string): string[] {
    const found = new Set<string>()
    for (const part of text.split(/(?<=[.!?।])\s+|\n+/).slice(0, 12)) {
      const [first, second] = this.one(part.trim())
      if (first) found.add(first.topic)
      if (second && second.sure >= 0.35) found.add(second.topic)
    }
    return [...found]
  }
  private one(text: string): { topic: string; sure: number }[] {
    if (noWords.test(text.trim())) return []
    const found = features(text).filter((f) => this.known.has(f))
    if (!found.length) return []
    const scores = [...this.counts]
      .map(([topic, counts]) => {
        let score = 0
        for (const f of found)
          score += Math.log(((counts.get(f) ?? 0) + 0.3) / (this.totals.get(topic)! + 0.3 * this.known.size))
        return { topic, score }
      })
      .sort((a, b) => b.score - a.score)
    const best = scores[0]!.score
    const softness = Math.max(1, Math.sqrt(found.length) / 1.5)
    const weights = scores.map((s) => Math.exp((s.score - best) / softness))
    const sum = weights.reduce((a, b) => a + b, 0)
    const all = scores.map((s, i) => ({ topic: s.topic, sure: weights[i]! / sum })),
      quiet = all.find((s) => !s.topic)?.sure ?? 0
    if ((all.find((s) => s.topic)?.sure ?? 0) < tuned.first) return []
    return all
      .filter((s) => s.topic && s.sure > (s.topic === 'no' ? 0.4 : 0.12) && s.sure * tuned.silence > quiet)
      .filter((s) => this.points(found, s.topic))
      .slice(0, 3)
  }
  /** Whether something in the message really belongs to this topic: seen there more than once, and mostly there. */
  private points(found: string[], topic: string): boolean {
    const counts = this.counts.get(topic)!
    return found.some((f) => {
      const n = counts.get(f) ?? 0
      return n >= tuned.seen && n / this.inTopics.get(f)! >= tuned.share
    })
  }
}
