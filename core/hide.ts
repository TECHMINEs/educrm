/**
 * Finds phone numbers and addresses that people write inside a message, however they write them,
 * and takes them out before anyone in the office sees the text.
 */
const zero = 'zero shunya sunya shoonya jiro ziro zeero sifar poojyam sunna sonne शून्य ज़ीरो जीरो झिरो'
const lists: string[][] = [
  zero.split(' '),
  'one ek wan ikk onnu okati ondu एक'.split(' '),
  'two do tu dui don rendu eradu दो दोन'.split(' '),
  'three teen tin tinn moonu moodu mooru तीन'.split(' '),
  'four char chaar naalu nalugu nalku चार'.split(' '),
  'five paanch panch paach pach panj anju aidu पांच पाँच पाच'.split(' '),
  'six chhe che chah chhah cheh chhoy saha aaru छह छः छ छे सहा'.split(' '),
  'seven saat sat satt ezhu edu elu सात'.split(' '),
  'eight aath aat ath atth ettu enimidi entu आठ'.split(' '),
  'nine nau nou no noy ombathu tommidi ombattu नौ नो नऊ'.split(' '),
]
const words: Record<string, string> = { oh: '0', o: '0' }
lists.forEach((list, digit) => {
  for (const w of list) words[w] = String(digit)
})
const teens: Record<string, string> = {
  ten: '10',
  eleven: '11',
  twelve: '12',
  thirteen: '13',
  fourteen: '14',
  fifteen: '15',
  sixteen: '16',
  seventeen: '17',
  eighteen: '18',
  nineteen: '19',
  das: '10',
  dus: '10',
}
const tens: Record<string, string> = {
  twenty: '2',
  thirty: '3',
  forty: '4',
  fourty: '4',
  fifty: '5',
  sixty: '6',
  seventy: '7',
  eighty: '8',
  ninety: '9',
}
/** These also mean something else, so they count only between other digits. */
const doubtful = new Set('do no che sat char tin ath aat oh o don edu elu entu saha noy das tu wan ten'.split(' '))
const repeats: Record<string, number> = { double: 2, dabal: 2, डबल: 2, triple: 3, tripal: 3, ट्रिपल: 3 }
const looksLikeDigit: Record<string, string> = {
  o: '0',
  O: '0',
  l: '1',
  I: '1',
  i: '1',
  '|': '1',
  S: '5',
  s: '5',
  B: '8',
  Z: '2',
  z: '2',
}
/** Small words that may stand between two halves of a number. */
const joiners = new Set(
  'and aur or phir then ends ending end with n plus dash hyphen space next part is rest baki baaki remaining second half uske baad aage और फिर तब बाकी'.split(
    ' ',
  ),
)
const english = 'zero one two three four five six seven eight nine'.split(' ')

type Piece = { from: number; to: number; digits: string; doubtful?: boolean; joiner?: boolean }
export type Found = { kind: 'phone' | 'email' | 'handle' | 'idnumber'; value: string; from: number; to: number }

const digitBlocks = [
  0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50,
  0x0ed0, 0x0f20, 0x1040,
]
function digitOf(c: string): string | null {
  if (c >= '0' && c <= '9') return c
  const code = c.codePointAt(0)!
  if (code < 0x0660) return null
  for (const start of digitBlocks) if (code >= start && code <= start + 9) return String(code - start)
  return null
}
/** One plain form for all the ways to write a character: ９, ⑨, 9️⃣ and ९ are nines, and invisible characters are gone. Each place knows where it came from. */
function plain(text: string): { text: string; at: number[] } {
  let out = '',
    i = 0
  const at: number[] = []
  for (const c of text) {
    if (!/[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufe00-\ufe0f\ufeff\u20e3]/u.test(c))
      for (const d of c.normalize('NFKC')) {
        const x = digitOf(d) ?? d
        out += x
        for (let k = 0; k < x.length; k++) at.push(i)
      }
    i += c.length
  }
  at.push(i)
  return { text: out, at }
}
/** Number words that can be read without a space. Longer ones first, so that "chaar" isn't read as something else. */
const gluable: [string, string][] = [
  ...english.map((w, i): [string, string] => [w, String(i)]),
  ...('shunya:0 ek:1 do:2 teen:3 char:4 chaar:4 paanch:5 panch:5 chhe:6 chhah:6 saat:7 aath:8 nau:9'
    .split(' ')
    .map((x) => x.split(':')) as [string, string][]),
].sort((a, b) => b[0].length - a[0].length)
/** "nineeightone", "nine8one00", "98100one2345", "nauaathek": numbers written without a space, also mixed. */
function glued(word: string): string | null {
  if (word.length > 80) return null
  const dead = new Set<number>()
  const read = (at: number): string | null => {
    if (at === word.length) return ''
    if (dead.has(at)) return null
    const c = word[at]!
    if (c >= '0' && c <= '9') {
      const rest = read(at + 1)
      if (rest !== null) return c + rest
    } else
      for (const [w, digit] of gluable)
        if (word.startsWith(w, at)) {
          const rest = read(at + w.length)
          if (rest !== null) return digit + rest
        }
    dead.add(at)
    return null
  }
  return read(0)
}
function pieces(text: string): Piece[] {
  const out: Piece[] = []
  let repeat: { times: number; from: number } | null = null,
    ten: { digit: string; from: number; to: number } | null = null
  const flushTen = () => {
    if (ten) out.push({ from: ten.from, to: ten.to, digits: `${ten.digit}0` })
    ten = null
  }
  const all = [...text.matchAll(/[\p{L}\p{M}\p{N}|]+/gu)].map((m) => ({
    word: m[0],
    from: m.index,
    to: m.index + m[0].length,
  }))
  for (let i = 0; i < all.length; i++) {
    // "n i n e": letters written one by one.
    if (/^[a-z]$/i.test(all[i]!.word)) {
      let k = i,
        spelled = ''
      while (
        k < all.length &&
        spelled.length < 60 &&
        /^[a-z]$/i.test(all[k]!.word) &&
        (k === i || all[k]!.from - all[k - 1]!.to <= 3)
      )
        spelled += all[k++]!.word.toLowerCase()
      const digits = spelled.length > 2 ? glued(spelled) : null
      if (digits) {
        flushTen()
        out.push({ from: all[i]!.from, to: all[k - 1]!.to, digits })
        repeat = null
        i = k - 1
        continue
      }
    }
    const { word, from, to } = all[i]!,
      lower = word.toLowerCase(),
      run = word.length >= 5 && !/^\d+$/.test(word) ? glued(lower) : null
    if (repeats[lower]) {
      flushTen()
      repeat = { times: repeats[lower]!, from }
      continue
    }
    if (tens[lower]) {
      flushTen()
      ten = { digit: tens[lower]!, from, to }
      continue
    }
    let digits: string | null = null,
      unsure = false
    if (/^\d+$/.test(word)) digits = word
    else if (words[lower] !== undefined) {
      digits = words[lower]!
      unsure = doubtful.has(lower)
    } else if (teens[lower]) {
      digits = teens[lower]!
      unsure = doubtful.has(lower)
    } else if (run && run.length >= (/\d/.test(word) || english.some((w) => lower.startsWith(w)) ? 3 : 4)) digits = run
    else {
      const count = word.replace(/\D/g, '').length
      if (count > 0 && count * 2 >= word.length && [...word].every((c) => /\d/.test(c) || looksLikeDigit[c])) {
        digits = [...word].map((c) => (/\d/.test(c) ? c : looksLikeDigit[c])).join('')
        unsure = word.length < 3
      } else if (count > 0) {
        const inner = /\d{10,13}/.exec(word)
        if (inner) {
          flushTen()
          out.push({ from: from + inner.index, to: from + inner.index + inner[0].length, digits: inner[0] })
          repeat = null
          continue
        }
      } else if (word.length === 1 && 'OlI|'.includes(word)) {
        digits = looksLikeDigit[word]!
        unsure = true
      }
    }
    // "ninety eight" is 98, "ninety" alone is 90.
    if (ten && digits?.length === 1) {
      out.push({ from: ten.from, to, digits: ten.digit + digits })
      ten = null
      continue
    }
    flushTen()
    if (digits !== null)
      out.push(
        repeat && digits.length === 1
          ? { from: repeat.from, to, digits: digits.repeat(repeat.times) }
          : { from, to, digits, doubtful: unsure },
      )
    else out.push({ from, to, digits: '', joiner: joiners.has(lower) })
    repeat = null
  }
  flushTen()
  return out
}

const between = /^[^\p{L}\p{N}₹$%?!]*$/u
const phoneShape = /^(?:0|91|0?091)?([6-9]\d{9})$/
const phoneBehind =
  /\b(?:call|phone|mobile|whats\s?app|contact|dial|reach|ring|msg|message|text|sms|baat)\b|फ़ोन|फोन|कॉल|मोबाइल|मैसेज/iu
/** A label explains only the figure right behind it: "roll number: 98…", but not "form bhar diya, 98… pe call karo". */
const label =
    'rank|roll|marks?|scored?|percent(?:age|ile)?|[sc]?gpa|fees?|lakhs?|applications?|app|registration|reg|enrol?lment|admit card|hall ticket|transaction|txn|utr|ref(?:erence)?|order|receipt|cuet|jee|neet|cat|board|form|challan|अंक|फीस|फ़ीस|रैंक|रोल|फॉर्म|आवेदन|पंजीकरण|रसीद',
  filler =
    'no|num|number|nambar|nmbr|id|code|is|was|hai|h|ka|ki|ke|of|for|mera|meri|my|the|a|in|payment|नंबर|संख्या|है|का|की|मेरा',
  labelled = new RegExp(
    `(?<![\\p{L}\\p{M}])(?:${label})(?![\\p{L}\\p{M}])(?:[\\s:.#=()/-]{0,3}(?<![\\p{L}\\p{M}])(?:${label}|${filler})(?![\\p{L}\\p{M}])){0,5}[\\s:.#=(/-]{0,4}(?:[a-z]{2,6}[-/])?$`,
    'iu',
  )
/** A place on the map: 12.9716 N, 77.5946 E. */
const places =
  /(?<![\d.])(?:[6-9]|[12]\d|3[0-7])\.\d{3,8}\s?°?\s?N?\s?[,;/ ]\s?(?:6[89]|[78]\d|9[0-8])\.\d{3,8}(?![\d.])/giu

/** `strict` is for what the office sends: there, "application number 98…" is no excuse. */
function numbers(text: string, strict = false): Found[] {
  const found: Found[] = [],
    maps = [...text.matchAll(places)].map((m) => [m.index, m.index + m[0].length] as const)
  let run: Piece[] = []
  const figures = (from: number, to: number) => {
    const raw = text.slice(from, to).trim(),
      groups = raw.split(/[^\d.,]+/).filter(Boolean),
      before = text.slice(Math.max(0, from - 45), from)
    if (maps.some(([a, b]) => from >= a && to <= b)) return true
    // 85,000 / 96,000 are amounts. 8.5 9.1 7.8 are grades.
    if (
      groups.length > 1 &&
      groups.every((g) => /^\d{1,3}(?:,\d{2,3})*,\d{3}$/.test(g) && Number(g.replaceAll(',', '')) % 50 === 0)
    )
      return true
    if (groups.length > 2 && groups.every((g) => /^\d{1,2}\.\d{1,2}$/.test(g.replace(/,$/, '')))) return true
    if (/(?:₹|\brs\.?|\binr)\s*$/iu.test(before)) return true
    // Whoever says "call" or "WhatsApp" right behind it means a phone, whatever stood before.
    if (strict || phoneBehind.test(text.slice(to, to + 28).split(/[.!?;,\n]/)[0]!)) return false
    return labelled.test(before)
  }
  const finish = () => {
    const all = run
    run = []
    while (all.length && (all[0]!.doubtful || all[0]!.joiner)) all.shift()
    while (all.length && all.at(-1)!.joiner) all.pop()
    while (all.length && all.at(-1)!.doubtful && all.reduce((n, p) => n + p.digits.length, 0) > 10) all.pop()
    for (let i = 0; i < all.length; i++) {
      let digits = ''
      for (let j = i; j < all.length && digits.length < 14; j++) {
        digits += all[j]!.digits
        const next = all.slice(j + 1).find((p) => p.digits),
          used = all.slice(i, j + 1).filter((p) => p.digits)
        const phone = phoneShape.exec(digits),
          longer = next && /^(?:0|91|0?091)[6-9]\d{9}$/.test(digits + next.digits)
        const from = all[i]!.from,
          to = all[j]!.to
        const abroad =
            /\+\s?\(?$/.test(text.slice(0, from)) &&
            /^[1-9]\d{8,13}$/.test(digits) &&
            !(next && (digits + next.digits).length <= 13),
          landline = /^0[1-5]\d{9}$/.test(digits) && !(next && digits.length < 11)
        if ((phone || abroad || landline) && !longer) {
          if (!figures(from, to))
            found.push({
              kind: 'phone',
              value: phone ? `+91${phone[1]}` : landline ? `+91${digits.slice(1)}` : `+${digits}`,
              from,
              to,
            })
          i = j
          break
        }
        if (used.length === 3 && used.every((p) => p.digits.length === 4) && /^[2-9]\d{11}$/.test(digits)) {
          found.push({ kind: 'idnumber', value: digits, from, to })
          i = j
          break
        }
      }
    }
  }
  for (const piece of pieces(text)) {
    const last = run.at(-1)
    if (!piece.digits && !piece.joiner) {
      finish()
      continue
    }
    if (last && !between.test(text.slice(last.to, piece.from))) finish()
    if (piece.digits || run.length) run.push(piece)
  }
  finish()
  return found.map((f) => {
    const plus = /\(?\+\s?\(?$|\($/.exec(text.slice(Math.max(0, f.from - 3), f.from))
    return plus ? { ...f, from: f.from - plus[0].length } : f
  })
}

const hosts =
  'gmail|yahoo|ymail|outlook|hotmail|rediff(?:mail)?|icloud|proton(?:mail)?|live|जीमेल|जी मेल|याहू|आउटलुक|हॉटमेल|रेडिफ(?:मेल)?'
/** Words that follow "Instagram" or "Telegram" without being somebody's name there. */
const notNames = new Set(
  'page pages par pe reel reels story post posts account link group channel ads dekha dekhi dekhkar and the for from with your you aapka aapki college admission kaise kahan message messages about ka ki ke ko se me mein hai hain tha thi nahi wala wali also only both live video videos photos update updates team official available please kya handle username user id is'.split(
    ' ',
  ),
)
function addresses(text: string): Found[] {
  const found: Found[] = []
  const add = (kind: Found['kind'], pattern: RegExp, tidy: (s: string) => string | null = (s) => s) => {
    for (const m of text.matchAll(pattern)) {
      const value = tidy(m[0])
      if (value !== null) found.push({ kind, value, from: m.index, to: m.index + m[0].length })
    }
  }
  // Every repeat has an upper limit, so that no message, however odd, takes long to read.
  add(
    'email',
    /(?<![\p{L}\d._%+-])[\p{L}\d._%+-]{1,64}\s{0,3}@\s{0,3}[\p{L}\d-]{1,40}(?:\s{0,2}\.\s{0,2}[a-z]{2,10}){1,3}/giu,
    (s) => s.replace(/\s/g, '').toLowerCase(),
  )
  const atWords = 'at the rate(?: of)?|at|एट द रेट|ऐट द रेट|एट|ऐट|ऍट',
    dotWords = 'dot|डॉट|डाट|डोट|dott',
    ends = 'com|in|co|edu|ac|org|net|me|info|io|gov|कॉम|इन|नेट|ऑर्ग|को'
  const spoken = (s: string) =>
    s
      .toLowerCase()
      .replace(/[([{)\]}<>]/g, ' ')
      .replace(new RegExp(`\\s+(?:${atWords}|@)\\s+|\\s*@\\s*`, 'u'), '@')
      .replace(new RegExp(`\\s*(?<![\\p{L}\\p{M}])(?:${dotWords})(?![\\p{L}\\p{M}])\\s*`, 'gu'), '.')
      .replace(/\s/g, '')
  // "riya gmail com": the signs left out. A host and its end one after the other stand in no other sentence.
  add(
    'email',
    /(?<![\p{L}\p{M}\d._%+-])[\p{L}\d._%+-]{2,64}\s{1,3}(?:gmail|yahoo|ymail|outlook|hotmail|rediffmail|icloud)[\s.]{1,3}(?:com|in|co)(?![\p{L}\d])/giu,
    (s) =>
      s
        .toLowerCase()
        .replace(/^(\S+)\s+/, '$1@')
        .replace(/\s+/g, '.'),
  )
  // Every letter by itself: r i y a @ g m a i l . c o m
  add('email', /(?<![\p{L}\d])(?:[a-z\d._] ){2,40}@(?: [a-z\d.]){4,40}(?![\p{L}\d])/giu, (s) =>
    s.replace(/\s/g, '').toLowerCase(),
  )
  // In brackets a word needs no space around it: name[at]example[dot]com.
  const boxed = (w: string) => String.raw`\s{0,3}[([{<]\s{0,2}(?:${w})\s{0,2}[)\]}>]\s{0,3}`,
    aloud = (w: string) => String.raw`\s{1,3}(?:${w})\s{1,3}`,
    dash = (w: string) => `[-_](?:${w})[-_]`,
    at = `(?:${boxed(`${atWords}|@`)}|${aloud(`${atWords}|@`)}|\\s{0,3}@\\s{0,3})`,
    dot = `(?:${boxed(`${dotWords}|\\.`)}|${aloud(dotWords)}|\\s{0,2}\\.\\s{0,2})`,
    said = `(?:${boxed(`${dotWords}|\\.`)}|${aloud(dotWords)}|${dash(dotWords)})`,
    name = String.raw`(?<![\p{L}\p{M}\d._%+-])[\p{L}\p{M}\d._%+]{1,64}(?:(?:\s{1,3}(?:${dotWords}|\.)\s{1,3}|-)[\p{L}\p{M}\d_]{1,40}){0,3}`,
    end = String.raw`(?:${ends})(?![\p{L}\p{M}\d])`
  add('email', new RegExp(`${name}${at}(?:${hosts})(?:${dot}${end})?(?![\\p{L}\\p{M}\\d])`, 'giu'), spoken)
  // With another host, either the "at" stands in brackets or as a sign, or the "dot" is said in words. "Look at example.com" is neither.
  add('email', new RegExp(`${name}${at}[\\p{L}\\p{M}\\d-]{2,40}${said}${end}(?:${dot}${end})?`, 'giu'), spoken)
  add(
    'email',
    new RegExp(
      `${name}(?:${boxed(`${atWords}|@`)}|${dash(atWords)})[\\p{L}\\p{M}\\d-]{2,40}(?:${dot}|${dash(dotWords)})${end}(?:${dot}${end})?`,
      'giu',
    ),
    (s) => spoken(s.replace(/[-_](at|dot)[-_]/gi, ' $1 ')),
  )
  add('handle', /(?<![\p{L}\d._-])[a-z\d._-]{2,64}@[a-z\d]{2,30}(?![\w@]|\.[a-z])/giu)
  add(
    'handle',
    /(?:https?:\/\/)?(?:www\.|m\.)?(?:wa\.me|t\.me|api\.whatsapp\.com|instagram\.com|facebook\.com|fb\.com|fb\.me|m\.me|linkedin\.com|discord\.gg|signal\.me|snapchat\.com|x\.com|twitter\.com|chat\.whatsapp\.com)\/\S{1,200}/giu,
  )
  for (const m of text.matchAll(
    /\b(?:insta(?:gram)?|telegram|snap(?:chat)?|ig|tg|fb|facebook|discord|skype|linkedin|arattai|threads)\b((?:[\s:=\-–]{1,3}(?:id|handle|username|user|name|account|is|hai|par|pe|mera|meri|my)\b){0,4})[\s:=\-–]{1,3}@?([a-z\d_.]{4,40})/giu,
  )) {
    const name = m[2]!,
      from = m.index + m[0].length - name.length
    if (!notNames.has(name.toLowerCase()))
      found.push({
        kind: 'handle',
        value: name,
        from: text[from - 1] === '@' ? from - 1 : from,
        to: from + name.length,
      })
  }
  add('handle', /(?<![\w.@])@[a-z\d_.]{3,40}/giu)
  return found
}

export const shown = {
  phone: '[number hidden]',
  email: '[email hidden]',
  handle: '[account hidden]',
  idnumber: '[ID number hidden]',
}

export function findContacts(text: string, strict = false): Found[] {
  const p = plain(text.slice(0, 5000))
  const all = [...addresses(p.text), ...numbers(p.text, strict)].sort((a, b) => a.from - b.from || b.to - a.to)
  const kept: Found[] = []
  for (const f of all) if (!kept.length || f.from >= kept.at(-1)!.to) kept.push(f)
  return kept.map((f) => ({ ...f, from: p.at[f.from]!, to: endOf(text, p.at[f.to - 1]!) }))
}
/** The end of a character, together with the marks that belong to it. */
function endOf(text: string, start: number): number {
  return (
    start +
    (/^(?:[\ud800-\udbff][\udc00-\udfff]|[^])[\u0300-\u036f\u200b-\u200f\ufe00-\ufe0f\u20e3]*/.exec(
      text.slice(start, start + 12),
    )?.[0].length ?? 1)
  )
}

export type Stray = { kind: Found['kind'] | 'link' | 'bank' | 'number'; shown: string }
const freeMail = /^(?:gmail|yahoo|ymail|outlook|hotmail|rediffmail|icloud|protonmail|proton|live)\./,
  /** A map shows the way to the campus. */
  maps = /^(?:maps\.app\.goo\.gl|maps\.google\.[a-z.]+|(?:www\.)?google\.[a-z.]+\/maps|goo\.gl\/maps)/,
  social = 'insta(?:gram)?|telegram|snap(?:chat)?|facebook|fb|discord|skype|linkedin|twitter',
  mailers = 'gmail|yahoo|outlook|hotmail|rediffmail|icloud',
  // Somebody's name there has a digit, a dot or a line in it: asha.v22, asha_verma. "Our page on Instagram" has none.
  called = String.raw`(?=[a-z\d._-]*[a-z])(?=[a-z\d._-]*(?:\d|[a-z][._-][a-z]))[a-z\d._-]{4,40}`
const leads: [Stray['kind'], RegExp][] = [
  ['link', /(?:https?:\/\/|www\.)[^\s<>"]{3,200}/giu],
  // Without "https" only what can't be a missing space: "b.com" is a course, and "the fees.In case" is a sentence.
  [
    'link',
    /(?<![\p{L}\d@._-])(?:[a-z\d-]{1,40}\.){0,3}[a-z\d-]{3,40}\.(?:com|org|net|edu|ly|gle|gl|info|xyz|link|site|online|app|io|page|(?:ac|co|edu|org|net|gov)\.in)(?![\p{L}\d])(?:\/[^\s<>"]{0,200})?/giu,
  ],
  ['link', /(?<![\p{L}\d@._-])[a-z\d-]{1,40}\.[a-z]{2,6}\/[^\s<>"]{1,200}/giu],
  ['link', /(?<![\p{L}\d])[a-z\d]{1,30} dot (?:me|ly|com|in|gle|link) slash \S{1,60}/giu],
  // Fees are paid into the account of the college. Nobody types another one into a chat.
  ['bank', /(?<![a-z\d])[a-z]{4}0[a-z\d]{6}(?![a-z\d])/giu],
  ['bank', /(?:account|a\/c|acct?|khata|खाता|खाते)(?![\p{L}\p{M}])[^\d\n]{0,25}\d(?:[ -]?\d){8,17}(?!\d)/giu],
  ['number', /(?<![\d,.])\d{10,18}(?![\d,])/gu],
  ['handle', new RegExp(String.raw`(?<![\p{L}\d])(?:${social})(?: [a-z]+){0,2} (?:as|by|is|under) @?${called}`, 'giu')],
  [
    'handle',
    new RegExp(String.raw`(?<![\p{L}\d._-])${called} (?:on|at|pe|par) (?:my )?(?:${social})(?![\p{L}\d])`, 'giu'),
  ],
  ['email', new RegExp(String.raw`(?<![\p{L}\d])(?:${mailers})(?: id| address)?(?: is| hai|:)? ${called}`, 'giu')],
  [
    'email',
    new RegExp(String.raw`(?<![\p{L}\d._-])${called} (?:on|at|pe|par) (?:my )?(?:${mailers})(?![\p{L}\d])`, 'giu'),
  ],
]
/**
 * What leads a student away from the office: private numbers and accounts, foreign links, and bank accounts that aren't the college's.
 * `own`: what the manager has entered as the office's own, a website and a bank account included.
 */
export function strays(text: string, own: (value: string) => boolean, ours: string[] = []): Stray[] {
  const found: Stray[] = findContacts(text, true)
    // Twelve digits of the college's own bank account look like an ID number.
    .filter(
      (f) => !own(f.value) && !(f.kind === 'idnumber' && ours.some((o) => o.replace(/\D/g, '').startsWith(f.value))),
    )
    .map((f) => ({ kind: f.kind, shown: text.slice(f.from, f.to).slice(0, 60) }))
  const t = plain(text.slice(0, 5000)).text,
    same = (x: string) =>
      x
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
        .replace(/[\s-]/g, ''),
    list = ours.map(same),
    hosts = list
      .map((x) => x.split('@').at(-1)!.split('/')[0]!)
      .filter((h) => /\.[a-z]{2,}$/.test(h) && !freeMail.test(h))
  for (const [kind, x] of leads)
    for (const m of t.matchAll(x)) {
      const what = same(m[0].replace(/[.,;:!?)]+$/, '')),
        host = what.split(/[/?#]/)[0]!
      if (kind === 'link' && (maps.test(what) || hosts.some((h) => host === h || host.endsWith(`.${h}`)))) continue
      const digits = what.replace(/\D/g, '')
      if (
        kind !== 'link' &&
        list.some((o) => o === what || (digits.length > 8 && o.replace(/\D/g, '').endsWith(digits)))
      )
        continue
      // The number of one of the office's own lines, or the address inside a longer one.
      if (kind === 'number' && own(`+${digits}`)) continue
      // "App ID 2026122701" says what it is.
      if (kind === 'number' && labelled.test(t.slice(Math.max(0, m.index - 45), m.index))) continue
      if (!found.some((f) => f.shown.includes(m[0]) || m[0].includes(f.shown)))
        found.push({ kind, shown: m[0].slice(0, 60) })
    }
  return found
}
/** A website of the college, its bank account or the code of its bank, as a manager enters it in Settings. */
export const ownPlace = (x: string) => {
  const t = x.trim()
  return /^(?:https?:\/\/)?(?:[a-z\d-]+\.)+[a-z]{2,}(?:\/\S*)?$/i.test(t) ||
    /^\d[\d -]{7,22}\d$/.test(t) ||
    /^[a-z]{4}0[a-z\d]{6}$/i.test(t)
    ? t.toLowerCase()
    : null
}
export const strayName: Record<Stray['kind'], string> = {
  phone: 'a private phone number',
  email: 'a private email address',
  handle: 'a private account',
  idnumber: 'a private ID number',
  link: 'a link to a page that isn’t the office’s',
  bank: 'a bank account that isn’t the college’s',
  number: 'a private number',
}

export function hideContacts(text: string): { text: string; found: Found[] } {
  const found = findContacts(text)
  let out = '',
    at = 0
  for (const f of found) {
    out += text.slice(at, f.from) + shown[f.kind]
    at = f.to
  }
  return { text: out + text.slice(at), found }
}
/**
 * A number split over several messages: "98100", "and then", "12345". Gives the number, and what each message should show instead.
 * The last text is the new one.
 */
export function acrossMessages(texts: string[], strict = false): { value: string; texts: string[] } | null {
  const all = texts.join('\n'),
    p = plain(all),
    starts: number[] = []
  let n = 0
  for (const t of texts) {
    starts.push(n)
    n += t.length + 1
  }
  const last = starts.at(-1)!
  const f = numbers(p.text, strict)
    .map((x) => ({ ...x, from: p.at[x.from]!, to: endOf(all, p.at[x.to - 1]!) }))
    .find((x) => x.kind === 'phone' && x.from < last && x.to > last)
  if (!f) return null
  return {
    value: f.value,
    texts: texts.map((t, i) => {
      const a = Math.max(0, f.from - starts[i]!),
        b = Math.min(t.length, f.to - starts[i]!)
      return a < b ? `${t.slice(0, a)}${shown.phone}${t.slice(b)}` : t
    }),
  }
}

/** A number as the phone network knows it. Indian numbers may come in any usual form, others need their country code. */
export function cleanPhone(value: string): string | null {
  const text = plain(String(value)).text,
    digits = text.replace(/\D/g, '')
  const indian = phoneShape.exec(digits)
  if (indian) return `+91${indian[1]}`
  if (/^0[1-5]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`
  return /^\s*(?:\+|00)/.test(text) && /^(?:00)?[1-9]\d{7,14}$/.test(digits) ? `+${digits.replace(/^00/, '')}` : null
}
export function cleanEmail(value: string): string | null {
  const v = String(value).trim().toLowerCase()
  return v.length < 200 && /^[^\s@]{1,64}@[^\s@.]+(?:\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(v) ? v : null
}
/** What the office is allowed to see. The full value never leaves the server. */
export function mask(kind: string, value: string): string {
  if (kind === 'phone') return `${value.startsWith('+91') ? '+91' : '+••'} ••••• ••${value.slice(-3)}`
  if (kind === 'email') {
    const [name = '', host = ''] = value.split('@')
    return `${name.slice(0, 1)}•••••@${host}`
  }
  return 'Website visitor'
}
