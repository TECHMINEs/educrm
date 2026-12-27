import { day, hour, minute, startOfToday } from './office.ts'
import { opensNext, type Hours } from './hours.ts'
import { wishes } from './wishes.ts'

/**
 * Leads are lost between "I will call you tomorrow" and tomorrow. This reads promises in what counsellors write, and appointments in what students write,
 * and offers them as a plan with the right time. Fixed rules in English, Hinglish and Hindi. It only ever offers; a person decides.
 */
export type Plan = { what: 'call' | 'visit' | 'send' | 'find' | 'write'; at: number; said: string }

const B = '(?<![\\p{L}\\p{M}\\p{N}])',
  E = '(?![\\p{L}\\p{M}\\p{N}])',
  word = (x: string) => new RegExp(`${B}(?:${x})${E}`, 'iu')
const weekdays: [RegExp, number][] = (
  [
    ['sundays?|sun|ravivar|itwar|itvar|रविवार|इतवार', 0],
    ['mondays?|mon|somvar|somwar|सोमवार', 1],
    ['tuesdays?|tues?|mangalvar|mangalwar|मंगलवार', 2],
    ['wednesdays?|wed|budhvar|budhwar|बुधवार', 3],
    ['thursdays?|thurs?|guruvar|guruwar|veervar|गुरुवार|वीरवार', 4],
    ['fridays?|fri|shukravar|shukrawar|शुक्रवार', 5],
    ['saturdays?|shanivar|shaniwar|शनिवार', 6],
  ] as const
).map(([x, d]) => [word(x), d])
/** Parts of a day, and the hour that people mean by them. */
const parts: [RegExp, number][] = [
  [word('mornings?|subah|savere|सुबह|सवेरे'), 10],
  [word('noon|lunch ?time|dopahar|दोपहर'), 13],
  [word('afternoons?'), 15],
  [word('evenings?|sha+m|शाम'), 18],
  [word('nights?|tonight|raat|रात'), 20],
]

/** A day stands in these words, not only an hour. */
export const namesDay = (text: string) =>
  word('today|aaj|आज|tomorrow|tomorow|tmrw|tmr|tom|kal|कल|day after tomorrow|parso|parson|परसों').test(text) ||
  weekdays.some(([x]) => x.test(text))

/** The moment that a sentence means, from now on. null when it names none. */
export function whenIn(text: string, now: number): number | null {
  const t = text
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)),
    today = startOfToday(now),
    weekday = new Date(today + 12 * hour).getUTCDay()
  let days: number | null = null
  if (word('day after tomorrow|parso|parson|परसों').test(t)) days = 2
  else if (word('tomorrow|tomorow|tmrw|tmr|tom|kal|कल').test(t)) days = 1
  else if (word('today|aaj|tonight|आज').test(t)) days = 0
  else if (word('next week|agle hafte|अगले हफ़्ते|अगले हफ्ते').test(t)) days = 7
  const named = weekdays.find(([x]) => x.test(t))
  if (named && days === null) days = (named[1] - weekday + 7) % 7
  const part = parts.find(([x]) => x.test(t))?.[1]
  // "at 5", "5 pm", "5:30", "11 baje", "after 6". A bare number, as in "2 seats", is no time.
  const clock =
    new RegExp(`${B}(\\d{1,2})(?:[:.](\\d{2}))? ?(am|pm|a\\.m\\.|p\\.m\\.|o'?clock|baje|bje|bajey|बजे)${E}`, 'iu').exec(
      t,
    ) ??
    new RegExp(
      `${B}(?:at|after|by|around|before|till|until|from) (\\d{1,2})(?:[:.](\\d{2}))?()(?! ?(?:%|percent|marks|lakh|days?|weeks?|months?|years?|st|nd|rd|th|k\\b))${E}`,
      'iu',
    ).exec(t)
  let at: number | null = null
  if (clock && Number(clock[1]) >= 1 && Number(clock[1]) <= 23 && Number(clock[2] ?? 0) < 60) {
    let h = Number(clock[1])
    const half = clock[3] ?? ''
    if (/^p/.test(half) && h < 12) h += 12
    else if (/^a/.test(half)) h = h === 12 ? 0 : h
    else if (h < 12 && part !== 10 && (h <= 7 || (part ?? 0) >= 15)) h += 12
    at = h * hour + Number(clock[2] ?? 0) * minute
  } else if (part) at = part * hour
  if (days === null && at === null) return null
  let moment = today + (days ?? 0) * day + (at ?? 11 * hour)
  // The hour has passed today, or it is Monday already and they mean the next one.
  if (moment <= now + 5 * minute) {
    if (days === null) moment += day
    else if (named && days === 0) moment += 7 * day
    else if (days === 0) moment = now + hour
  }
  return moment
}

const first = (text: string) => text.split(/(?<=[.!?।\n])\s+/)
const says = (list: [Plan['what'], string][]) =>
  list.map(([what, x]): [Plan['what'], RegExp] => [what, new RegExp(x, 'iu')])
const will = String.raw`(?:i|we|he|she|they|your counsellor|our team|somebody|someone) ?(?:will|'ll|shall|am going to|are going to)|i'll|we'll|let me`
/** What a counsellor promises. "Shall I send it?" is a question and no promise. */
const promised = says([
  [
    'call',
    `(?:${will}) (?:\\w+ ){0,2}(?:call|phone|ring)\\b|\\b(?:call|phone) (?:kar)?(?:unga|ungi|enge|dunga|dungi|denge|karunga|karungi|karenge|krunga|krungi)\\b|(?:कॉल|फ़ोन|फोन) (?:करूँगा|करूँगी|करूंगा|करूंगी|करेंगे)`,
  ],
  [
    'find',
    `(?:${will}) (?:\\w+ ){0,2}(?:find out|check|ask|confirm|look into|look (?:it|this|that) up)\\b|\\b(?:pata|check|confirm|puch) ?(?:kar(?:ke)?|ke)? ?(?:batata|batati|bataunga|bataungi|batayenge|bataenge|karunga|karungi|karenge)\\b|(?:पता|पूछ) ?कर(?:के)? (?:बताऊँगा|बताऊँगी|बताऊंगा|बताऊंगी|बताएँगे|बताएंगे)`,
  ],
  [
    'send',
    `(?:${will}) (?:\\w+ ){0,2}(?:send|share|email|mail|forward)\\b|\\bbhej ?(?:dunga|dungi|denge|deta|deti|dete|unga|ungi)\\b|भेज ?(?:दूँगा|दूँगी|दूंगा|दूंगी|देंगे|ूँगा|ूँगी)`,
  ],
  [
    'write',
    `(?:${will}) (?:\\w+ ){0,2}(?:write|get back|come back|reply|answer|update|let you know|tell you|inform)\\b|\\b(?:bataunga|bataungi|batayenge|bataenge|bata dunga|bata dungi)\\b|(?:बताऊँगा|बताऊँगी|बताऊंगा|बताऊंगी|बताएँगे|बताएंगे|लिखूँगा|लिखूँगी)`,
  ],
])
/** What is left of a reply without its promises and its questions back. "I will check the fee" says nothing about the fee yet. */
export const withoutPromises = (text: string) =>
  first(text)
    .filter((line) => !/\?\s*$/.test(line) && !promised.some(([, x]) => x.test(line)))
    .join(' ')
/** A student who names a time for coming. */
const comes =
  /\b(?:i|we|me and|my (?:father|mother|parents))\b[^.!?]{0,40}\b(?:come|coming|visit|visiting|reach)\b|\b(?:can|could|may) (?:i|we) (?:come|visit)\b|\b(?:aa|a) ?(?:unga|ungi|enge|yenge|rahe|raha|rahi|sakte|sakta|sakti)\b|\baa(?:na|ne)\b|(?:आऊँगा|आऊँगी|आऊंगा|आऊंगी|आएँगे|आएंगे|आ सकते|आ रहे)/iu

/** The newest thing worth planning in one message. `ours`: a counsellor wrote it. */
export function planIn(text: string, ours: boolean, now: number, hours: Hours): Plan | null {
  const lines = first(text.replace(/\[[^\]]*hidden\]/g, ' ').slice(0, 1200))
  if (ours) {
    for (const line of lines.reverse()) {
      if (/\?\s*$/.test(line)) continue
      const hit = promised.find(([, x]) => x.test(line))
      if (!hit) continue
      // Without a time it is meant for the next day on which somebody is here.
      const at =
        whenIn(line, now) ?? (opensNext(hours, startOfToday(now) + day) ?? startOfToday(now) + day) + 90 * minute
      return { what: hit[0], at, said: line.trim().slice(0, 160) }
    }
    return null
  }
  const at = whenIn(text, now)
  if (!at) return null
  const wish = wishes(text, 'whatsapp'),
    line = lines.find((x) => whenIn(x, now)) ?? text,
    said = line.trim().slice(0, 160)
  if (wish.yes.includes('call') || wish.yes.includes('video')) return { what: 'call', at, said }
  // "Don't call before six" names the time from which a call is welcome.
  if (
    wish.unsure &&
    /\b(?:call|phone|ring)\b|कॉल|फ़ोन|फोन/iu.test(text) &&
    word('before|pehle|till|until|पहले').test(text)
  )
    return { what: 'call', at: at + 5 * minute, said }
  if (!wish.no.length && comes.test(line)) return { what: 'visit', at, said }
  return null
}
