import { wantsToApply } from './wants.ts'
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
const free = (x: string) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${x})(?![\\p{L}\\p{M}])`, 'iu')
/** Words that ask for something to be told. */
const question = String.raw`what|which|who|when|where|why|how|is there|are there|can|could|do you|does|kya|kitn[aie]|kaun|kaunsa|kaunse|kon|konsa|konse|kab|kaha+n?|kaise|kese|क्या|कितन[ािीे]+|कौन|कौनसा|कौनसे|कब|कहाँ|कहां|कैसे`,
  words = free(question),
  everyQuestion = new RegExp(words.source, 'giu'),
  /** Or for something to be sent, or simply said. A question mark is enough. */
  asking = new RegExp(
    `\\?|${free(`${question}|please|pls|plz|kindly|tell|send|share|needs?|wants?|know|details?|info|about|batao|bataye|bataiye|bata|bhejo|bhej|bhejiye|chahiye|chaiye|chahie|milega|milegi|बताओ|बताएँ|बताएं|बताइए|भेजो|भेजें|चाहिए|मिलेगा|मिलेगी|जानकारी`).source}`,
    'iu',
  ),
  /** What has happened already is told, not asked: "I already paid the fee". */
  told = free(
    'already|paid|sent|submitted|received|deposited|filled|jama|de diya|de di|bhej diya|bhej di|kar diya|kar di|ho gaya|ho gayi|चुका|चुकी|चुके|दिया|दे दी|भेज दी|जमा|हो गया|हो गई',
  ),
  /** "No hostel", "I don't need a hostel", "hostel nahi chahiye": they name it to say that they don't want it. */
  declines = new RegExp(
    [
      String.raw`^\W*(?:no|without|except)(?![\p{L}\p{M}])`,
      free(String.raw`(?:not|don'?t|dont|do not|does not|doesn'?t)(?: \w+)? (?:need|want|require|looking)`).source,
      free('(?:nah?i+n?|nhi|नहीं|नही) (?:chah\\w*|chaiye|चाहिए|चाहत[ािीे]+|चाह रह[ािीे]+)').source,
      free('(?:zaroorat|jarurat|ज़रूरत|जरूरत) (?:nah?i+n?|nhi|नहीं|नही)').source,
    ].join('|'),
    'iu',
  )
/** "I know the fees", "फ़ीस मालूम है", "hostel ka pata hai": this is settled. A doubt, a no or a "but" in the same words says that it isn't. */
const settled = new RegExp(
    [
      free(
        String.raw`(?:i|we)(?:'ve| have)?(?: already| now)? (?:know|knew|got|seen|checked|read|understood|paid|submitted|received)`,
      ).source,
      free(
        'already (?:know|have|got|paid|submitted|received|checked)|got (?:the|your|all)|(?:is|are|its|all) (?:clear|sorted|done)|sorted',
      ).source,
      free(
        '(?:pata|pta|maa?loom|malum) (?:hai|h)|mil ga[iy]a?|mil gayi|samajh (?:gaya|gayi|aa gaya)|(?:bhar|de|dekh|kar) (?:di|diya|li|liya)',
      ).source,
      free('(?:पता|मालूम) है|मिल (?:गया|गई|गयी)|समझ (?:गया|गई|आ गया)|(?:भर|दे|देख|कर) (?:दी|दिया|ली|लिया)').source,
    ].join('|'),
    'iu',
  ),
  doubtful = free(
    String.raw`but|not|no|nothing|don'?t|dont|didn'?t|question|doubt|query|confus\w*|problem|issue|unclear|only|high|less|nah?i+n?|nhi|lekin|par|magar|नहीं|नही|पर|लेकिन|मगर|सवाल`,
  )
const announced =
  /\b(?:(?:i|we) (?:have|had|got) )?(?:a |an |one |two |some |another |any )?(?:small |quick |little )?(?:question|doubt|quer(?:y|ie)|enquir(?:y|ie))s? (?:about|regarding|on|related to|for)\b/iu
/** Sentences end at their mark, with a space after it or not. A full stop needs one, because of "B.Com" and "1.5 lakh". */
const sentences = (text: string) =>
  text
    .split(/(?<=[.!?।])\s+|(?<=[!?।])(?=[\p{L}\p{N}])|\n+/u)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 12)
const clauses = (sentence: string) =>
  sentence
    .split(/\s*[,;]\s+|\s+(?:and|aur|or|also|plus|ya|&|\+|और|एवं|तथा|या)\s+/iu)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 6)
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
  /** What these words are about, one clear topic for each sentence. A second guess about the same sentence is no second one. */
  names(text: string): string[] {
    const found = new Set<string>()
    for (const part of sentences(text)) for (const t of this.clear(part)) found.add(t)
    return [...found]
  }
  /**
   * What somebody really asked. "Fees kitni hai aur hostel hai kya?" are two questions, "Hostel for boys and girls?" is one:
   * a sentence is taken apart only where each part asks something of its own. "No hostel, just the fees" asks about the fees.
   */
  asks(text: string): string[] {
    return [...this.where(text).keys()]
  }
  /** The same, and for each topic the very words that ask it. */
  where(text: string): Map<string, string> {
    const all = this.heard(text),
      parts = sentences(text).flatMap((s) => s.split(/\s*[,;]\s+/)),
      told = parts.filter((x) => settled.test(x) && !/\?/.test(x) && !doubtful.test(x) && !words.test(x))
    if (all.size < 2 || !told.length || told.length === parts.length) return all
    // What is known already is left out only where the rest of the message asks something without it. Otherwise everything stays.
    const rest = this.heard(parts.filter((x) => !told.includes(x)).join('. '))
    if (![...rest.keys()].some((t) => !['no', 'parent'].includes(t))) return all
    const known = new Set(told.flatMap((x) => [...this.heard(x).keys()]))
    return new Map([...all].filter(([t]) => rest.has(t) || !known.has(t)))
  }
  private heard(text: string): Map<string, string> {
    const found = new Map<string, string>()
    for (const said of sentences(text)) {
      // "I have a question about the fees" asks about the fees. The words in front of it say nothing about a topic, and would drown it.
      const part = said.replace(announced, 'what about')
      const parts = clauses(part),
        refused = new Set<string>(),
        each = new Map<string, string>()
      if (parts.length > 1 || declines.test(part))
        for (const x of parts) {
          const no = declines.test(x),
            // "What" and "how much" stand in questions about anything. The rest of the words says what it is about.
            bare = x.replace(no ? declines : everyQuestion, ' ').trim(),
            best = this.behind(bare) ?? this.one(bare)[0]
          if (!best) continue
          if (no) {
            refused.add(best.topic)
            continue
          }
          const whole = this.one(x)[0],
            // One word alone has to leave no doubt: "hostel" does, "stream" doesn't.
            sure = best.sure >= (/\s/.test(bare) ? 0.6 : 0.9) || (whole?.topic === best.topic && whole.sure >= 0.6)
          if (sure && asking.test(part) && (!told.test(x) || words.test(x)) && !each.has(best.topic))
            each.set(best.topic, x)
        }
      const whole = this.clear(part),
        apart = each.size > 1 || (each.size && (refused.size || whole.every((t) => t === 'parent')))
      for (const t of apart ? each.keys() : whole)
        if (!refused.has(t) && !found.has(t)) found.set(t, (apart && each.get(t)) || part)
    }
    return found
  }
  /** Is there a question that nobody could sort, beside others that are clear? Small talk is none. */
  unsorted(text: string): boolean {
    return sentences(text).some(
      (part) =>
        /\?\s*$/.test(part) &&
        !this.clear(part).length &&
        !this.chat(part) &&
        part.split(/\s+/).filter((x) => x.length > 2 && !words.test(x) && !asking.test(x)).length > 1,
    )
  }
  private clear(sentence: string): string[] {
    const [first, second] = this.one(sentence)
    const behind = this.behind(sentence)
    if (behind) return ['parent', behind.topic]
    return [...(first ? [first.topic] : []), ...(second && second.sure >= 0.35 ? [second.topic] : [])]
  }
  /** "My son wants to know the fee": that a parent writes is one thing, what they ask is another. */
  private behind(text: string): { topic: string; sure: number } | null {
    if (this.one(text)[0]?.topic !== 'parent') return null
    const rest = this.one(text.replace(new RegExp(asking.source, 'giu'), ' '))[0]
    return rest && rest.topic !== 'parent' && rest.sure >= 0.6 ? rest : null
  }
  /** "How are you?" and "Are you there?" ask nothing that somebody has to look up. */
  private chat(text: string) {
    return (this.weigh(text).find((s) => !s.topic)?.sure ?? 0) > 0.3
  }
  /** What the words are like, and where that says nothing, or takes a keen student for a lost one, whether they want to apply. */
  private one(text: string): { topic: string; sure: number }[] {
    // That somebody has lost interest is the first thing in their words, or it is not in them. As a second guess it would cost a student.
    const found = this.like(text).filter((x, i) => !i || x.topic !== 'no'),
      first = found[0]
    if (first && !['no', 'parent'].includes(first.topic) && first.sure >= 0.5) return found
    if (!wantsToApply(text)) return found
    const apply = { topic: 'apply', sure: 0.9 }
    return first?.topic === 'parent' ? [first, apply] : [apply]
  }
  private like(text: string): { topic: string; sure: number }[] {
    if (noWords.test(text.trim())) return []
    const found = features(text).filter((f) => this.known.has(f)),
      all = this.weigh(text),
      quiet = all.find((s) => !s.topic)?.sure ?? 0
    if (!found.length || (all.find((s) => s.topic)?.sure ?? 0) < tuned.first) return []
    return all
      .filter((s) => s.topic && s.sure > (s.topic === 'no' ? 0.4 : 0.12) && s.sure * tuned.silence > quiet)
      .filter((s) => this.points(found, s.topic))
      .slice(0, 3)
  }
  /** Every topic with its share, the strongest first. Small talk is the one without a name. */
  private weigh(text: string): { topic: string; sure: number }[] {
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
    return scores.map((s, i) => ({ topic: s.topic, sure: weights[i]! / sum }))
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
