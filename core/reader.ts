import { topics } from './words.ts'

/**
 * Reads what a message is about, on the office computer. Naive Bayes over words and short letter groups,
 * so that spelling mistakes and Hindi in English letters still count. No message leaves the office for this.
 */
function features(text: string): string[] {
  const clean = text
    .toLowerCase()
    .replace(/\[[^\]]*hidden\]/g, ' ')
    .replace(/[^\p{L}\p{M}\p{N}% ]/gu, ' ')
  const out: string[] = []
  for (const word of clean.split(/\s+/)) {
    if (!word) continue
    out.push(`w:${word}`)
    const padded = `<${word}>`
    for (let n = 3; n <= 4; n++) for (let i = 0; i + n <= padded.length; i++) out.push(padded.slice(i, i + n))
  }
  return out
}
export type Example = { text: string; topic: string }
export class Reader {
  private counts = new Map<string, Map<string, number>>()
  private totals = new Map<string, number>()
  private known = new Set<string>()
  constructor(examples: Example[] = topics.flatMap((t) => t.examples.map((text) => ({ text, topic: t.key })))) {
    for (const e of examples) {
      const counts = this.counts.get(e.topic) ?? new Map<string, number>()
      this.counts.set(e.topic, counts)
      for (const f of features(e.text)) {
        counts.set(f, (counts.get(f) ?? 0) + 1)
        this.totals.set(e.topic, (this.totals.get(e.topic) ?? 0) + 1)
        this.known.add(f)
      }
    }
  }
  /** The best topics with a share of certainty each. Empty when nothing fits well enough: no guess is better than a wrong one. */
  read(text: string): { topic: string; sure: number }[] {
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
    return scores
      .map((s, i) => ({ topic: s.topic, sure: weights[i]! / sum }))
      .filter((s) => s.sure > 0.15)
      .slice(0, 3)
  }
}
