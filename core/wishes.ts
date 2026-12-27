import type { Channel } from './types.ts'

/**
 * What a message says about how somebody wants to be reached: "Do not call me. Send it here."
 * Fixed rules, kept apart from the reader that guesses topics: permission never hangs on a guess.
 * What isn't clear is marked `unsure`, and a person reads it.
 */
export type Wishes = {
  no: Channel[]
  yes: Channel[]
  unsure: boolean
  /** They ask for a copy of their data, or for its deletion. */
  data?: 'copy' | 'delete'
}
const all: Channel[] = ['whatsapp', 'call', 'sms', 'email', 'webchat', 'video']
const names: [Channel, string][] = [
  ['video', String.raw`video(?: ?calls?)?|वीडियो(?: ?कॉल)?`],
  ['call', String.raw`(?:phone |tele)?call(?:s|ing)?|phone|ring|dial|fone|कॉल|फ़ोन|फोन`],
  ['whatsapp', String.raw`wh?ats ?app|wa|व्हाट्स ?[एऐ]प|वॉट्स ?[एऐ]प|वाट्स ?[एऐ]प`],
  ['sms', 'sms|एसएमएस'],
  ['email', 'e-?mails?|e-?mailing|mails?|ई-?मेल|मेल'],
  ['webchat', '(?:web ?)?chat|चैट'],
]
const writing = String.raw`messag(?:es?|ing)|msgs?|texts?|texting|writ(?:e|ing)|spam(?:ming)?|मैसेज|मेसेज|संदेश`,
  anything = String.raw`contact(?:ing)?|disturb(?:ing)?|bother(?:ing)?|reach out|pareshan|tang|संपर्क|परेशान`,
  target = [...names.map((n) => n[1]), writing, anything].join('|')
/** A word, in Latin or Devanagari letters. \b doesn't know the second. */
const w = (x: string) => `(?<![\\p{L}\\p{M}\\p{N}])(?:${x})(?![\\p{L}\\p{M}\\p{N}])`,
  has = (x: string, text: string) => new RegExp(w(x), 'iu').test(text)

const strong = String.raw`do ?n[o'’]?t|do not|dnt|stop|quit|mat|band|मत|बंद`,
  weak = String.raw`never|no more|no|not|na|ना|न`,
  between = String.raw`(?:[\s,]+[\p{L}\p{M}'’]+){0,4}?[\s,]+`
const refusals = [
  new RegExp(`${w(strong)}${between}${w(target)}`, 'iu'),
  // In Hindi the refusal comes after: "call mat karna", "मुझे मैसेज न करें".
  new RegExp(
    `${w(target)}${String.raw`(?:[\s,]+[\p{L}\p{M}'’]+){0,3}?[\s,]+`}${w(
      String.raw`mat|band|मत|बंद|na (?:kar\w*|kr\w*|bhej\w*)|न (?:कर|भेज)[\p{L}\p{M}]*|nah?i+n? (?:chah\w*|karna|karo|krna|bhejna)|नहीं (?:चाहिए|करना|करें|भेजना)`,
    )}`,
    'iu',
  ),
]
const weakly = new RegExp(`${w(weak)}${between}${w(target)}`, 'iu')
/** "No call came" and "I never got the email" report something. They refuse nothing. */
const reports = String.raw`came|come|receiv\w*|got|get|getting|gotten|yet|connect\w*|pick\w*|answer\w*|repl\w*|aa?ya|aa?yi|aa?ye|aa? raha|mila|mili|laga?|lag raha|hua|hui|work\w*|there|is|are|was|were|need|necessary|problem|आया|आई|मिला|मिली|लगा|लग`
/** "Don't call before six" is about time, not about calls. */
const times = String.raw`before|after|until|till|unless|between|during|while|today|tonight|tomorrow|now|yet|mornings?|evenings?|nights?|noon|afternoons?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|weekends?|weekdays?|am|pm|baje|bje|abhi|aaj|kal|subah|sha+m|raat|dopahar|pehle|baad|exams?|class(?:es)?|meeting|office|अभी|आज|कल|सुबह|शाम|रात|दोपहर|बजे|पहले|बाद|\d+(?::\d+)?(?: ?[ap]m)?`

/** Everything ends where they wrote it, when a message is nothing but this. */
const bare =
  /^(?:\W*(?:please|pls|plz|kindly|ok|sir|mam|maam|hi|hello)\W+)*\W*(?:s+t+o+p+\W*$|stop\s+(?:all|it|this|now|please|sending)\b|unsubscribe|mat\s+bhej\w*|band\s+(?:kar\w*|kr\w*)|(?:do ?n[o'’]?t|do not|never|no more)\s+send\s*(?:me\s*)?(?:any\w*|more|these|this|such|it)?\W*$|रोको|रोकें|रुको|बंद\s*कर|मत\s+भेज)/iu
const everywhere =
  /\bleave (?:me|us) alone\b|\b(?:remove (?:me|my (?:number|name|contact))|take me off|unsubscribe (?:me )?(?:from )?all|stop all\b(?!\w))|\b(?:list|number|naam|contact)\s+(?:se|ko)?\s*(?:hata|nikal|delete)\w*|(?:सूची|लिस्ट|नंबर|नाम)[^.!?]{0,20}(?:हटा|निकाल)/iu
const again =
  /^\W*(?:start|unstop|resume|subscribe)\W*$|\byou (?:can|may) (?:message|msg|text|write|contact)(?: to)? me\b|\bmsg kar sakte\b/iu

const asksFor: [Channel, RegExp][] = [
  ['video', new RegExp(w(String.raw`video ?call (?:me|karo|kar|kare|please|pls|chah\w*|possible)`), 'iu')],
  [
    'call',
    new RegExp(
      w(
        String.raw`(?:call|phone|ring|fone) (?:me|us|back|my|kar|karo|karna|krna|kro|kijiye|kariye|karen?|karein|kr|chah\w*|please|pls|plz)|call ?back|(?:want|need|arrange|schedule|request|book)(?: for)?(?: an?)? (?:phone )?call|(?:कॉल|फ़ोन|फोन) (?:कर|करें|करो|करना|कीजिए|कीजिये|करिए|चाहिए|कर दीजिए|कर दें)`,
      ),
      'iu',
    ),
  ],
  [
    'email',
    new RegExp(
      w(
        String.raw`(?:e-?mail|mail) (?:me|it|us|kar|karo|kr|kijiye|pe|par|bhej\w*|please|pls)|(?:by|via|through|on|over)(?: my)? (?:e-?mail|mail)|(?:ईमेल|मेल) (?:कर|करें|करो|पर|भेज|भेजें|कीजिए)`,
      ),
      'iu',
    ),
  ],
  [
    'whatsapp',
    new RegExp(
      w(
        String.raw`(?:wh?ats ?app|wa) (?:me|it|kar|karo|kr|pe|par|bhej\w*|please|pls)|(?:by|via|through|on|over)(?: my)? wh?ats ?app|(?:व्हाट्स ?[एऐ]प|वॉट्स ?[एऐ]प|वाट्स ?[एऐ]प) (?:कर|करें|करो|पर|भेज|भेजें)`,
      ),
      'iu',
    ),
  ],
  ['sms', new RegExp(w(String.raw`sms (?:me|kar|karo|kr|bhej\w*|please|pls)|(?:by|via|through) sms`), 'iu')],
]
/** "I sent it by email" and "are you on WhatsApp?" ask for nothing. */
const tells = String.raw`sent|send kiya|bheja|bhej diya|kiya|kar diya|i have|i will|i'?ll|i called|we called|already|are you|is there|do you have|can i|may i|should i|kya (?:aap|main|mai)|भेजा|भेज दिया|किया|क्या`

const clauses = (text: string) =>
  text
    .replace(/\bdo ?n[o'’]?t (?:forget|hesitate) to\b/giu, 'please')
    .replace(/\bdo(?: ?n[o'’]?t| not) (?:know|have|understand|see|think|remember|worry|mind)\b/giu, ' ; ')
    .split(
      /[.!?;,\n।|]+|\s(?:but|lekin|magar|instead|rather|bas|लेकिन|मगर)\s|\s(?:and|aur|और)\s(?=(?:do|don|stop|send|never|please|just|only|mat|call|mail|email|whatsapp)\b)/iu,
    )
    .map((x) => x.trim())
    .filter(Boolean)

export function wishes(text: string, here: Channel): Wishes {
  text = text.slice(0, 600).replace(/\[[^\]]*hidden\]/g, ' ')
  const no = new Set<Channel>(),
    yes = new Set<Channel>()
  let unsure = false
  const data =
    /\b(?:delete|erase|remove|wipe)\b[^.!?]{0,20}\bmy (?:data|details|information|info|records?|account|profile)\b|\bmer[ai] (?:data|record|details?|account)\b[^.!?]{0,20}\b(?:delete|hata|mita|remove)|मेर[ाी] (?:डेटा|डाटा|रिकॉर्ड|जानकारी)[^.!?]{0,20}(?:हटा|मिटा|डिलीट)/iu.test(
      text,
    )
      ? 'delete'
      : /\bcopy of (?:all )?my (?:data|details|information|records?)\b|\bwhat (?:data|information|details) (?:do you|you) (?:have|keep|hold)\b/iu.test(
            text,
          )
        ? 'copy'
        : undefined
  for (const c of clauses(text)) {
    const named = names
      .filter(([, x], i) => has(x, i === 1 ? c.replace(/video ?calls?|वीडियो ?कॉल/giu, ' ') : c))
      .map(([ch]) => ch)
    const refuses = refusals.some((r) => r.test(c)) || (weakly.test(c) && !has(reports, c))
    if (refuses) {
      if (has(times, c) && !has('stop|band|बंद', c)) {
        unsure = true
        continue
      }
      if (has(anything, c)) for (const x of named.length ? named : all) no.add(x)
      else {
        for (const x of named) no.add(x)
        if (has(writing, c)) for (const x of named.some((n) => n !== 'call' && n !== 'video') ? [] : [here]) no.add(x)
        if (has('texts?|texting', c)) no.add('sms')
      }
      continue
    }
    const only = named.filter((ch) => {
      const x = names.find((n) => n[0] === ch)![1]
      return new RegExp(
        `${w('only|sirf|keval|सिर्फ|सिर्फ़|केवल')}(?:\\s+[\\p{L}\\p{M}]+){0,2}\\s+${w(x)}|${w(x)}(?:\\s+[\\p{L}\\p{M}]+)?\\s+${w('only|hi')}`,
        'iu',
      ).test(c)
    })
    if (only.length && !has(tells, c)) {
      if (has(times, c)) unsure = true
      else for (const x of all) (only.includes(x) ? yes : no).add(x)
      continue
    }
    if (!has(tells, c))
      for (const [ch, x] of asksFor) if (x.test(c) && !(ch === 'call' && yes.has('video'))) yes.add(ch)
  }
  if (/\bharass|\bstill (?:messag|call|text|send)|\bba+r ba+r\b|\bfed up\b|\bcomplain|बार[- ]?बार|शिकायत/iu.test(text))
    unsure = true
  if (everywhere.test(text)) for (const x of all) no.add(x)
  else if (!no.size && bare.test(text)) no.add(here)
  if (again.test(text)) yes.add(here)
  // Whoever says both about one channel is asked.
  for (const c of yes) if (no.has(c)) (yes.delete(c), (unsure = true))
  return { no: [...no], yes: [...yes], unsure, ...(data ? { data } : {}) }
}
