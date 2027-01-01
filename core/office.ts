import { day, hour, minute, startOfToday } from './time.ts'
import { prepare, together, type Db } from './db.ts'
import { Keys, fromB64, hash, hidePassword, passwordFits, random, signatureFits, toB64, toSign } from './crypto.ts'
import { Log, type Who } from './log.ts'
import {
  acrossMessages,
  cleanEmail,
  cleanPhone,
  findContacts,
  hideContacts,
  mask,
  ownPlace,
  strayName,
  strays,
} from './hide.ts'
import { askAgeText, under18In } from './age.ts'
import { choose, loads, toPerson } from './allocate.ts'
import { copyOf } from './copy.ts'
import { onlyCourtesy } from './courtesy.ts'
import { cityOf, languageOf, numbersIn, shortDegree, wellCased } from './tidy.ts'
import { shorten } from './short.ts'
import { namesDay, planIn, whenIn, withoutPromises, type Plan } from './promises.ts'
import { standingOf, type Standing } from './standing.ts'
import type { Cutoff } from './rescue.ts'
import { isQuiet, threadAgain, usualHours } from './quiet.ts'
import { Reader } from './reader.ts'
import type { Caught } from './since.ts'
import { agreedTo } from './list.ts'
import { whoIsHere, whyNow } from './desk.ts'
import { isOff } from './leave.ts'
import { applicationsOf, markOfOffer } from './offers.ts'
import { accepted, hear, nameOf, openIds, openOnes, reopen, settle, type Question } from './questions.ts'
import { askForTime, clockIn, draftFor, fits, heldFor, nearest, shortSlot, taken } from './slots.ts'
import {
  amounts,
  endOf,
  figure,
  inForce,
  quote,
  sameQuote,
  comparison,
  stillSays,
  type Prices,
  type Quote,
} from './estimate.ts'
import { askAgain, isReason } from './again.ts'
import { closedText, standsAlone, topics } from './words.ts'
import { fillSms, gaps, readSms, type SmsText } from './sms.ts'
import { wishes, type Wishes } from './wishes.ts'
import { closedSince, daysOff, inWords, isOpen, opensNext, type Hours } from './hours.ts'
import {
  channelNames,
  channels,
  papers,
  stages,
  type Channel,
  type Envelope,
  type Outgoing,
  type Person,
  type Role,
  type Status,
} from './types.ts'

/** An answer the person can act on, with the reason that goes into the log. */
export class Refused extends Error {
  status: 400 | 401 | 403 | 404 | 409 | 429 | 503
  code: string
  constructor(status: Refused['status'], code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}
export { day, hour, minute, startOfToday }
export type Settings = {
  college: string
  network: string[]
  practice: boolean
  outside: boolean
  ownNumbers: string[]
  opensPerHour: Record<Role, number>
  namesPerHour: Record<Role, number>
  sessionIdle: number
  /** `needs`: what somebody has to have to apply, as it stands after "you need". */
  courses: { name: string; fee: string; needs?: string }[]
  lastDate: string
  /** A shared room with meals for a year, and the year that all these fees are for. `feesUntil`: 2027-07-31. */
  room: string
  feeYear: string
  feesUntil: string
  /** Until when a course can be applied for, to the minute, each entered by a manager. */
  cutoffs?: Cutoff[]
  /** How long a counsellor is taken by one call or visit. */
  callMinutes: number
  answers: Record<string, { english: string; hindi: string }>
  answersChecked: boolean
  hours: Hours
  /** One reply by itself to whoever writes while nobody is here. `answer`: with the approved answer, if the question is clear. */
  closed: { on: boolean; answer: boolean; english: string; hindi: string }
  /** Who answers questions about personal data, and how to reach them (Rules 3 and 9). Students read it before they send anything. */
  privacy: string
  /** The companies that carry messages, as a student who asks for a copy reads them (section 11). */
  /** After so many office minutes without a first answer, a new student may go to a colleague. `pass`: by itself, or only shown to the team lead. */
  firstAnswer: { minutes: number; pass: boolean }
  /** This office advises for several universities: it has their offers, and applications for each student. */
  universities: boolean
  helpers: string[]
  /** The registered SMS texts. null: any text may go out, as outside India. */
  smsTexts: SmsText[] | null
  lateWhatsApp: number
  prices: Record<Channel, number>
}
export const defaults: Settings = {
  college: 'Aravalli Institute, Gurgaon',
  network: ['127.0.0.1/32', '::1/128'],
  practice: false,
  outside: false,
  ownNumbers: ['+918047100100', 'admissions@aravalli.example'],
  opensPerHour: { counsellor: 60, lead: 120, manager: 120 },
  namesPerHour: { counsellor: 150, lead: 200, manager: 250 },
  sessionIdle: 10 * minute,
  courses: [
    { name: 'BBA', fee: '₹1,85,000', needs: '50% in Class 12' },
    { name: 'BCA', fee: '₹1,60,000', needs: '50% in Class 12' },
    { name: 'B.Com', fee: '₹1,10,000', needs: '50% in Class 12' },
    { name: 'B.Tech CSE', fee: '₹2,40,000', needs: '60% in Class 12 with Physics and Maths' },
    { name: 'MBA', fee: '₹3,90,000', needs: 'a degree with 50%' },
    { name: 'BA Design', fee: '₹2,10,000', needs: '50% in Class 12' },
  ],
  lastDate: '31 January',
  room: '₹96,000',
  feeYear: '2027-28',
  feesUntil: '2027-07-31',
  callMinutes: 15,
  answers: {},
  answersChecked: true,
  hours: { days: [1, 2, 3, 4, 5, 6], from: 570, to: 1110 },
  closed: { on: false, answer: false, english: closedText.english, hindi: closedText.hindi },
  privacy: 'Neha Kapoor, privacy@aravalli.example',
  firstAnswer: { minutes: 15, pass: false },
  universities: false,
  helpers: [
    'Meta: WhatsApp messages',
    'Exotel: calls through the office number',
    'MSG91: SMS',
    'Cloudflare: passes on web chat and forms, locked, for three days at most',
  ],
  smsTexts: null,
  lateWhatsApp: 0.8631,
  prices: { whatsapp: 0.115, call: 1, sms: 0.2, email: 0, webchat: 0, video: 0, walkin: 0 },
}
/** Channels that a counsellor can write on. */
export const writable: Channel[] = ['whatsapp', 'sms', 'email', 'webchat']
const contactFor: Record<Channel, 'phone' | 'email' | 'chat'> = {
  whatsapp: 'phone',
  call: 'phone',
  sms: 'phone',
  email: 'email',
  webchat: 'chat',
  video: 'phone',
  walkin: 'phone',
}
/** "No problem" and "koi baat nahi" say yes, whatever words stand in them. */
const noTrouble =
  /(?<![\p{L}\p{M}])(?:no (?:problem|issues?|worries)|not a problem|koi (?:baat|dikkat|problem) nah?i+n?|कोई (?:बात|दिक्कत|दिक़्क़त|समस्या) नहीं)(?![\p{L}\p{M}])[\s,.!]*/giu
/** Another time is wanted, or none for now. An earlier yes doesn't stand any more, and somebody has to read it. */
const laterWords =
  /(?<![\p{L}\p{M}])(?:postpone|re-?schedule|pre-?pone|some other time|(?:change|shift|move) (?:the |our |my |it|this)|baad me(?:in|n)?|aage (?:badha|kar)\w*|टाल|बाद में|आगे बढ़ा|आगे बढ़ा|समय बदल|टाइम बदल)/iu
/** "Actually I can't", "please cancel", "nahi ho payega". */
const noWords =
  /(?<![\p{L}\p{M}])(?:no|nope|not|can'?t|can’t|cannot|won'?t|won’t|cancel|another|instead|different|busy|stop|nahi+n?|nhi|mat|नहीं|नही|मत|रद्द|कैंसल|दूसरा)(?![\p{L}\p{M}])/iu
/** A yes with a word more: "11:15 is fine", "haan chalega". */
const fineWords =
  /^\W*(?:(?:actually|sorry|wait|then|so|well|achha|accha|अच्छा|yes|ok(?:ay)?|haa?n|ji|हाँ|हां|जी)\W+){0,3}(?:(?:that|this|it|the time|\d{1,2}[:.]\d\d(?: ?[ap]m)?)\W+(?:is |will be |works?|suits?)?\W*)?(?:fine|perfect|good|great|works?|suits?|done|confirmed|chalega|chalegi|theek|thik|चलेगा|ठीक|पक्का)(?:\W+(?:for|with) (?:me|us)|\W+(?:hai|rahega|है|रहेगा))?[\s.!👍🙏]*$/iu
/** A photo that says it is something else than a document of the application. */
const somethingElse = /receipt|payment|paid|transaction|screenshot|challan|fees?\b|rasee?d|रसीद|भुगतान|फ़ीस|फीस/iu
/** Words that say outright what a reply is about. */
const plainWords: Record<string, RegExp> = {
  scholarship: /scholarship|discount|concession|waiver|छात्रवृत्ति|स्कॉलरशिप/iu,
  hostel: /hostel|\brooms?\b|\bmess\b|हॉस्टल|कमर[ाे]/iu,
  visit: /\btour\b|visit|मुलाक़ात|घूम/iu,
  eligibility: /class 1[02]|1[02]th|\bmarks\b|percent|eligib|stream|अंक|प्रतिशत/iu,
  fees: /\bfees?\b|tuition|फ़ीस|फीस|शुल्क/iu,
  deadline: /last date|deadline|आख़िरी तारीख|अंतिम तिथि/iu,
  documents: /marksheet|documents?\b|मार्कशीट|दस्तावेज़/iu,
  placement: /placement|\bpackage\b|\bjobs?\b|\blpa\b|प्लेसमेंट/iu,
}
/** Questions whose answer differs from course to course. */
const byCourse = new Set(['fees', 'eligibility'])
const confirmFee = (hindi: boolean) =>
  hindi
    ? 'नमस्ते {name}, {course} की इस साल की फ़ीस मैं दफ़्तर से पक्की करके आपको लिखूँगा।'
    : 'Hi {name}, I will confirm the current fee for {course} with the office and write to you.'
const clockOnly = (at: number) => {
  const m = Math.round(((at + 5.5 * hour) % day) / minute)
  return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`
}
/** Is the time in these words the one that was offered? null: there is none in them. "4:30 pm is fine" and "23:15" are no yes to 11:15 in the morning. */
const sameTime = (text: string, at: number) => {
  const m = /(\d{1,2})[:.](\d\d)(?: ?([ap])\.?m)?|(\d{1,2}) ?([ap])\.?m/iu.exec(text)
  if (!m) return null
  const half = (m[3] ?? m[5])?.toLowerCase(),
    said = Number(m[1] ?? m[4]),
    h = Math.floor(((at + 5.5 * hour) % day) / hour)
  return (
    `${said % 12 || 12}:${m[2] ?? '00'}` === clockOnly(at) &&
    (!half || (half === 'p') === h >= 12) &&
    // From 13 on, a clock has 24 hours.
    (said < 13 || said === h)
  )
}
/** The day that these words name isn't the day of the offer: "11:15 on Wednesday works", when Tuesday was offered. */
const otherDay = (text: string, at: number, now: number) => {
  const means = whenIn(text, now)
  return means !== null && namesDay(text, now) && startOfToday(means) !== startOfToday(at)
}
/**
 * Do these words offer exactly this moment? Whoever changes the day, the hour or AM into PM by hand sends their own words.
 * A yes to those is read by a person: it can't put another time into the plan than the one that the student saw.
 */
const offers = (text: string, at: number, now: number) => {
  const clocks = new Set((text.match(/(?<!\d)\d{1,2}[:.]\d\d(?!\d)/g) ?? []).map((x) => x.replace('.', ':')))
  if (clocks.size > 1) return false
  return (
    [false, true].some((hindi) => text.includes(clockIn(at, hindi))) ||
    text.includes(shortSlot(at)) ||
    whenIn(text, now) === at
  )
}
export const unknownDelivery = 'Nobody knows whether this arrived. Check it before you send it again'
const yesWords = /^\s*(?:(?:ok|okay|yes|y|haan?|han|ji|theek hai|agreed?|i agree|हाँ|हां|जी|ठीक है)[\s,.!]*)+$/i

export type Deliver = (out: Outgoing, eventId: number) => void
export type Options = { db: Db; key: Uint8Array; settings?: Partial<Settings>; now?: () => number }
/** An approved answer that stands in a message, and what it rested on at that moment. */
export type Took = { topic: string; mark: string }
/** What set off that a student got a counsellor: the rules by themselves, somebody who shared out a list, or somebody who chose. */
export type Given = 'rule' | 'pass' | 'shared' | 'hand'
export type Visitor = { person: Person; deviceId: number; address: string; sessionPrint: string }
/** How somebody made sure that a parent is an adult and the parent. The first also stands for a yes given at the desk. */
export const parentChecks = ['Showed an ID at the desk', 'Showed an ID on video', 'DigiLocker document'] as const
/** Someone waits for us only if we may answer. Under 18, a parent has to agree first. */
/** Known to be 18 or older. Whatever isn't an answer to a question of theirs, such as a message to many or a study of what works, is for these alone. */
export const adult = '(s.age_known = 1 AND s.under18 = 0)'
export const isAdult = (s: any) => Boolean(s.age_known && !s.under18)
/** An answer that reached somebody: handed over by the provider, or a talk. Not one that waits, failed, went to many or went by itself. */
export const realAnswer =
  "(e.direction = 'out' AND ((e.kind = 'message' AND e.status IN ('sent','delivered','read') AND e.person_id IS NOT NULL AND json_extract(e.extra, '$.many') IS NULL AND json_extract(e.extra, '$.auto') IS NULL) OR (e.kind IN ('call','video') AND json_extract(e.extra, '$.outcome') = 'Talked')))"
export const canAnswer = '(s.under18 = 0 OR s.parent_ok_at IS NOT NULL)'
export const who = (v: Visitor): Who => ({ personId: v.person.id, deviceId: v.deviceId, address: v.address })

/** How the letters of a course are written in Hindi: बीसीए is BCA, बी.टेक is B.Tech. Only words that hold nothing else are turned. */
const letterNames: Record<string, string> = Object.fromEntries(
  'एक्स:x एच:h एफ:f एल:l एम:m एन:n एस:s आर:r आई:i जी:g जे:j के:k ओ:o पी:p क्यू:q टी:t यू:u वी:v बी:b सी:c डी:d ई:e ए:a टेक:tech कॉम:com कॉम:com काम:com एड:ed डिज़ाइन:design डिज़ाइन:design डिजाइन:design'
    .split(' ')
    .map((x) => x.split(':') as [string, string]),
)
const letterName = `(?:${Object.keys(letterNames)
  .sort((a, b) => b.length - a.length)
  .join('|')})(?!\\p{M})`
const onlyLetters = new RegExp(`^(?:${letterName})+$`, 'u'),
  eachLetter = new RegExp(letterName, 'gu')
const inLatin = (x: string) =>
  x.replace(/[\p{Script=Devanagari}]+/gu, (w) =>
    onlyLetters.test(w) ? w.replace(eachLetter, (l) => letterNames[l]!) : w,
  )

export class Office {
  readonly db: Db
  readonly keys: Keys
  readonly log: Log
  readonly settings: Settings
  readonly reader = new Reader()
  readonly now: () => number
  /** What the outside world gets to see of a message that was sent. The server and the demo each plug in their own. */
  deliver: Deliver = () => {}
  /** Which providers have an account. The server fills it in from its settings file. */
  connected: Partial<Record<Channel, 'on' | 'off'>> = {}
  /** When the letterbox was emptied last, and what was wrong if it didn't answer. */
  collected: { at: number | null; problem: string } = { at: null, problem: '' }
  /** Shows a student on their own page how far they are. The server and the demo each plug in their own. */
  show: (chat: string, standing: Standing, id: number) => void = () => {}
  private shown = new Map<string, string>()
  /** Whose page would have changed while nothing may go out. */
  private behind = new Set<number>()
  /** What a student may see right now. null: nothing goes to this page, because the office is on hold, they said no, or a parent has to agree. */
  standingNow(id: number, chat: string): Standing | null {
    const s = this.db.get('SELECT * FROM students WHERE id = ?', id)
    if (this.paused || !s || this.contactValue(id, 'chat') !== chat) return null
    return this.waysNow(s).find((w) => w.channel === 'webchat')?.ok ? standingOf(this, id) : null
  }
  private showStanding(id: number) {
    // After a backup was brought back, a STOP can be missing here. Nothing is shown and nothing is noted as shown.
    if (this.paused) return void this.behind.add(id)
    const s = this.db.get('SELECT * FROM students WHERE id = ?', id)!,
      chat = this.contactValue(id, 'chat')
    if (!chat) return
    const open = this.waysNow(s).find((w) => w.channel === 'webchat')?.ok,
      standing = open ? standingOf(this, id) : null,
      text = JSON.stringify(standing)
    // The same news twice is no news. And only somebody who has seen a status has to hear that it ended.
    if (this.shown.get(chat) === text || (!standing && s.stage !== 'Closed')) return
    this.shown.set(chat, text)
    this.show(chat, standing ?? { ended: true, step: -1, papers: [], appointment: null, counsellor: '' }, id)
  }
  /** Greetings for a video call pass through here. Picture and sound never do. */
  readonly rooms = new Map<string, { at: number; notes: unknown[]; say?: (note: unknown) => void }>()
  private looks = new Map<string, number>()
  private approvals = new Map<string, { key: string; at: number; ids: Set<number> }>()
  private once = new Map<string, number>()
  private startedAt: number
  private wrong = new Map<string, { n: number; until: number }>()
  private listed = new Map<number, Map<number, number>>()

  constructor(options: Options) {
    this.db = options.db
    this.keys = new Keys(options.key)
    this.log = new Log(this.db, this.keys)
    this.now = options.now ?? Date.now
    this.settings = { ...defaults, ...options.settings }
    prepare(this.db)
    const kept = this.db.get("SELECT value FROM settings WHERE key = 'office'")
    // An office from before this rule never said for which year its fees are. It has to say so before a fee goes out.
    if (kept) Object.assign(this.settings, { feeYear: '', feesUntil: '', room: '' }, JSON.parse(kept.value))
    const paused = this.db.get("SELECT value FROM settings WHERE key = 'paused'")
    if (paused) this.paused = JSON.parse(paused.value)
    this.startedAt = this.now()
    this.rememberStages()
    if (!this.db.get('SELECT 1 FROM questions LIMIT 1')) this.recallQuestions()
  }
  /** An office from an earlier version kept the way of a student only in the timeline. */
  private rememberStages() {
    if (this.db.get('SELECT 1 FROM reached LIMIT 1') || !this.db.get('SELECT 1 FROM students LIMIT 1')) return
    together(this.db, () => {
      for (const s of this.db.all("SELECT id, stage, created_at FROM students WHERE stage NOT IN ('New','Closed')"))
        this.db.run('INSERT OR IGNORE INTO reached (student_id, stage, at) VALUES (?,?,?)', s.id, s.stage, s.created_at)
      for (const e of this.db.all("SELECT student_id, at, body_enc FROM events WHERE kind = 'stage'")) {
        const to = /→ (\w+)$/.exec(this.readable(e.body_enc, `event:${e.student_id}`, ''))?.[1]
        if (to && to !== 'Closed')
          this.db.run('INSERT OR IGNORE INTO reached (student_id, stage, at) VALUES (?,?,?)', e.student_id, to, e.at)
      }
    })
  }

  // ─── The gates ────────────────────────────────────────────────────────────────────────────────

  onOfficeNetwork(address: string) {
    return this.settings.network.some((range) => inRange(address, range))
  }

  /** Gates 1 to 3: the network, the computer, the person. Gates 4 and 5 are `needs` and `student`. */
  enter(
    request: {
      address: string
      method: string
      path: string
      body: string
      device?: string
      time?: string
      once?: string
      signature?: string
      session?: string
    },
    needPerson = true,
  ): Visitor {
    const now = this.now()
    if (!this.onOfficeNetwork(request.address))
      throw this.refuse(
        request.address,
        'network',
        'EduCRM opens only on the office network.',
        'Not on the office network',
      )
    const device = request.device
      ? this.db.get('SELECT * FROM devices WHERE id = ?', Number(request.device))
      : undefined
    if (!device)
      throw this.refuse(request.address, 'device', 'This computer is not registered.', 'Computer not registered')
    if (device.blocked_at)
      throw this.refuse(
        request.address,
        'device',
        'This computer has been blocked.',
        `Blocked computer: ${device.name}`,
        device.id,
      )
    const time = Number(request.time)
    // Used numbers are remembered in memory, so nothing signed before a restart is accepted after it.
    if (!time || Math.abs(now - time) > minute || time < this.startedAt - 1000)
      throw this.refuse(
        request.address,
        'late',
        'This request is too old. Check the clock of this computer.',
        'Request too old',
        device.id,
      )
    const signed = toSign({
      method: request.method,
      path: request.path,
      time: request.time!,
      once: request.once ?? '',
      body: request.body,
    })
    if (!request.once || !request.signature || !signatureFits(signed, request.signature, device.public_key))
      throw this.refuse(
        request.address,
        'signature',
        'This request was not signed by a registered computer.',
        `Signature does not fit ${device.name}`,
        device.id,
      )
    const used = `${device.id}:${request.once}`
    if (this.once.has(used))
      throw this.refuse(
        request.address,
        'repeat',
        'This request was already used once.',
        'A copied request was sent again',
        device.id,
      )
    if (this.once.size > 20_000) for (const [k, until] of this.once) if (until < now) this.once.delete(k)
    this.once.set(used, now + 2 * minute)
    if (now - (device.seen_at ?? 0) > minute) this.db.run('UPDATE devices SET seen_at = ? WHERE id = ?', now, device.id)
    const nobody = {
      person: null as unknown as Person,
      deviceId: device.id as number,
      address: request.address,
      sessionPrint: '',
    }
    if (!needPerson) return nobody
    const print = request.session ? hash(request.session) : ''
    const session = this.db.get('SELECT * FROM sessions WHERE print = ? AND ended_at IS NULL', print)
    if (!session) throw new Refused(401, 'person', 'Please sign in.')
    if (session.device_id !== device.id)
      throw this.refuse(
        request.address,
        'session',
        'This sign-in belongs to another computer.',
        'A sign-in was used on another computer',
        device.id,
      )
    if (now - session.seen_at > this.settings.sessionIdle || now - session.started_at > 12 * hour) {
      this.db.run('UPDATE sessions SET ended_at = ? WHERE print = ?', now, print)
      throw new Refused(401, 'idle', 'Locked after a pause. Please sign in again.')
    }
    // The page asks for news by itself. That is not a person at work, so it doesn't keep the sign-in alive.
    if (now - session.seen_at > 20_000 && request.path !== '/api/pulse')
      this.db.run('UPDATE sessions SET seen_at = ? WHERE print = ?', now, print)
    return { ...nobody, person: this.person(session.person_id)!, sessionPrint: print }
  }
  /** Large uploads are read only from computers that are registered. Whether the request is really theirs is checked afterwards. */
  knowsDevice = (id: string | null) =>
    Boolean(id && this.db.get('SELECT 1 FROM devices WHERE id = ? AND blocked_at IS NULL', Number(id)))
  /** For the server, which turns strangers away before reading what they send. */
  stranger(address: string) {
    const e = this.refuse(address, 'network', 'EduCRM opens only on the office network.', 'Not on the office network')
    return { code: e.code, message: e.message }
  }
  private refuse(address: string, code: string, message: string, detail: string, deviceId: number | null = null) {
    // Thirty entries a minute from one address say enough. More would only fill the disk.
    const lately = this.db.get(
      "SELECT count(*) AS n FROM log WHERE address = ? AND at > ? AND action = 'refused'",
      address,
      this.now() - minute,
    )!.n
    if (lately < 30)
      this.log.write(
        this.now(),
        { address, deviceId },
        'refused',
        lately === 29 ? `${detail}. More from this address in this minute are not listed one by one` : detail,
      )
    return new Refused(403, code, message)
  }
  person(id: number): Person | undefined {
    const row = this.db.get('SELECT * FROM people WHERE id = ?', id)
    return row && toPerson(row)
  }
  needs(v: Visitor, ...roles: Role[]) {
    if (roles.includes(v.person.role)) return
    this.log.write(this.now(), who(v), 'refused', `Not allowed for a ${v.person.role}`)
    throw new Refused(403, 'role', 'Your role does not allow this.')
  }
  /** Gate 5: is this student theirs? */
  student(v: Visitor, id: number) {
    const s = this.db.get('SELECT * FROM students WHERE id = ?', id)
    const p = v.person
    const theirs =
      s &&
      !(p.role !== 'manager' && s.erased_at) &&
      (p.role === 'manager' ||
        (p.role === 'counsellor' ? s.owner_id === p.id : s.team_id === p.team_id || s.team_id === null))
    if (theirs) return s
    // The file was open on their screen when it went to somebody else. The screen asks once more by itself, which is nobody's fault.
    if (
      s &&
      this.db.get(
        "SELECT 1 FROM events e WHERE e.student_id = ? AND e.kind = 'given' AND e.at > ? AND EXISTS (SELECT 1 FROM log l WHERE l.person_id = ? AND l.student_id = e.student_id AND l.action = 'opened student' AND l.at > ?) AND NOT EXISTS (SELECT 1 FROM log l WHERE l.person_id = ? AND l.student_id = e.student_id AND l.action = 'screen let go' AND l.at >= e.at)",
        id,
        this.now() - minute,
        p.id,
        this.now() - 12 * hour,
        p.id,
      )
    ) {
      this.log.write(this.now(), who(v), 'screen let go', 'Given to somebody else', id)
      throw new Refused(404, 'notyours', 'This student is not on your list.')
    }
    this.log.write(this.now(), who(v), 'refused', s ? 'Not their student' : 'No such student', s ? id : null)
    const tries = this.db.get(
      'SELECT count(*) AS n FROM log WHERE person_id = ? AND action = ? AND at > ?',
      p.id,
      'refused',
      this.now() - 10 * minute,
    )!.n
    if (tries >= 10) {
      this.db.run('UPDATE sessions SET ended_at = ? WHERE person_id = ? AND ended_at IS NULL', this.now(), p.id)
      this.log.write(this.now(), who(v), 'alarm', 'Signed out after 10 refusals in 10 minutes')
      throw new Refused(401, 'guessing', 'Signed out: too many refused requests. The manager has been told.')
    }
    // The same answer either way, so that nobody learns which students exist.
    throw new Refused(404, 'notyours', 'This student is not on your list.')
  }
  /** Names on lists are data too. Each person can see so many different ones in an hour. */
  countListed(v: Visitor, ids: number[]) {
    const now = this.now(),
      seen = this.listed.get(v.person.id) ?? new Map<number, number>()
    for (const [id, at] of seen) if (now - at > hour) seen.delete(id)
    for (const id of ids) if (!seen.has(id)) seen.set(id, now)
    this.listed.set(v.person.id, seen)
    const limit = this.settings.namesPerHour[v.person.role]
    if (seen.size > limit) {
      if (
        !this.db.get(
          "SELECT 1 FROM log WHERE person_id = ? AND action = 'alarm' AND detail LIKE 'Listed more%' AND at > ?",
          v.person.id,
          now - 10 * minute,
        )
      )
        this.log.write(now, who(v), 'alarm', `Listed more than ${limit} students in an hour`)
      throw new Refused(429, 'limit', `You have seen ${limit} names in the last hour. Lists open again later.`)
    }
  }
  scope(p: Person): { where: string; values: unknown[] } {
    if (p.role === 'manager') return { where: '1=1', values: [] }
    if (p.role === 'lead') return { where: '(s.team_id = ? OR s.team_id IS NULL)', values: [p.team_id] }
    return { where: 's.owner_id = ?', values: [p.id] }
  }

  /**
   * After a backup was brought back, nothing goes out by itself. Every STOP and deletion that the office had noted since was entered again
   * (`caught`, from since.ts); a manager looks at what can't be known and then lets the office send. What was written before the backup is never sent on its own.
   */
  paused: { at: number; copy: string; caught?: Caught } | null = null
  restored(copy: string, caught?: Caught) {
    this.paused = { at: this.now(), copy, caught }
    this.db.run(
      "INSERT INTO settings (key, value) VALUES ('paused', ?) ON CONFLICT DO UPDATE SET value = excluded.value",
      JSON.stringify(this.paused),
    )
    this.log.write(
      this.now(),
      { address: 'server' },
      'brought back backup',
      `${copy}: ${caught?.knownTo ? `${caught.stops} refusals, ${caught.deletions} deletions, ${caught.computers} computers entered again` : 'no file with later decisions'}`,
    )
  }
  /** A refusal that a copy didn't know. It holds for everybody with this contact, as it did when it was said. null: nobody here has it. */
  sayNoAgain(n: { prints: string[]; channel: Channel; whose: string; at: number; how: string }): number | null {
    const ids = new Set(
      n.prints.flatMap((p) =>
        this.db
          .all('SELECT student_id FROM contacts WHERE print = ? AND whose = ?', p, n.whose)
          .map((c) => c.student_id as number),
      ),
    )
    if (!ids.size) return null
    let changed = 0
    for (const id of ids) {
      const now = this.db.get(
        'SELECT allowed FROM consents WHERE student_id = ? AND channel = ? AND whose = ?',
        id,
        n.channel,
        n.whose,
      )
      if (now?.allowed === 0) continue
      this.setConsent(id, n.channel, n.whose, 0, n.at, n.how, { anyway: true })
      changed++
    }
    return changed
  }
  resume(v: Visitor) {
    this.needs(v, 'manager')
    if (!this.paused) throw new Refused(409, 'paused', 'Nothing is held back.')
    together(this.db, () => {
      for (const r of this.db.all(
        "SELECT o.event_id, e.student_id, e.at FROM outbox o JOIN events e ON e.id = o.event_id WHERE o.sent_at IS NULL AND o.next_try > 0 AND e.status IN ('held','queued','retry','')",
      ))
        this.stop(r, 'Written before the backup was brought back. Please look at it and send it again')
      this.db.run("DELETE FROM settings WHERE key = 'paused'")
      this.log.write(this.now(), who(v), 'let the office send again', 'What the copy did not know was looked at')
    })
    this.paused = null
    const late = [...this.behind]
    this.behind.clear()
    for (const id of late) this.showStanding(id)
  }

  // ─── What a manager can set ───────────────────────────────────────────────────────────────────

  private keep(s: Partial<Settings>) {
    Object.assign(this.settings, s)
    const {
      college,
      network,
      courses,
      lastDate,
      room,
      feeYear,
      feesUntil,
      cutoffs,
      callMinutes,
      ownNumbers,
      answers,
      answersChecked,
      hours,
      closed,
      smsTexts,
      privacy,
      helpers,
      firstAnswer,
      universities,
    } = this.settings
    this.db.run(
      "INSERT INTO settings (key, value) VALUES ('office', ?) ON CONFLICT DO UPDATE SET value = excluded.value",
      JSON.stringify({
        college,
        network,
        courses,
        lastDate,
        room,
        feeYear,
        feesUntil,
        cutoffs,
        callMinutes,
        ownNumbers,
        answers,
        answersChecked,
        hours,
        closed,
        smsTexts,
        privacy,
        helpers,
        firstAnswer,
        universities,
      }),
    )
  }
  /** Was this data written with this key? The first key that writes here leaves its mark. */
  keyFits(): boolean {
    const mark = this.keys.fingerprint('office key', 'mark'),
      left = this.db.get("SELECT value FROM settings WHERE key = 'key mark'")
    if (left) return left.value === mark
    const s = this.db.get('SELECT id, name_enc FROM students LIMIT 1')
    if (s)
      try {
        this.keys.unlock(s.name_enc, `name:${s.id}`)
      } catch {
        return false
      }
    this.db.run("INSERT INTO settings (key, value) VALUES ('key mark', ?)", mark)
    return true
  }
  /** The server says how its daily backup went. The manager sees it, not only the window on the server. */
  backedUp(problem = '') {
    const last = this.lastBackup()
    this.db.run(
      "INSERT INTO settings (key, value) VALUES ('backup', ?) ON CONFLICT DO UPDATE SET value = excluded.value",
      JSON.stringify({ at: problem ? (last?.at ?? null) : this.now(), problem: problem.slice(0, 200) }),
    )
  }
  lastBackup(): { at: number | null; problem: string } | null {
    const kept = this.db.get("SELECT value FROM settings WHERE key = 'backup'")
    return kept ? JSON.parse(kept.value) : null
  }
  keepSettings = () => this.keep({})
  answers() {
    return topics.map((t) => ({
      key: t.key,
      name: t.name,
      english: this.settings.answers[t.key]?.english ?? t.answer,
      hindi: this.settings.answers[t.key]?.hindi ?? t.hindi,
      changed: Boolean(this.settings.answers[t.key]),
    }))
  }
  set(v: Visitor, b: any) {
    const next: Partial<Settings> = {},
      text = (x: unknown, n: number) =>
        String(x ?? '')
          .trim()
          .slice(0, n)
    if (b.college !== undefined) {
      next.college = text(b.college, 80)
      if (!next.college) throw new Refused(400, 'college', "Write the college's name.")
    }
    if (b.network !== undefined) {
      const list = (Array.isArray(b.network) ? b.network : [])
        .map((x: unknown) => text(x, 60))
        .filter(Boolean) as string[]
      for (const n of list)
        if (!validRange(n))
          throw new Refused(400, 'network', `“${n}” is not an address range. It looks like 192.168.1.0/24.`)
      if (list.some((n) => widthOf(n) < 16))
        throw new Refused(400, 'network', 'This range is much larger than an office.')
      if (!list.some((n) => inRange(v.address, n)))
        throw new Refused(400, 'network', `This would lock you out: your computer is ${v.address}.`)
      next.network = list
    }
    if (b.courses !== undefined)
      next.courses = (Array.isArray(b.courses) ? b.courses : [])
        .map((c: any) => ({ name: text(c?.name, 60), fee: text(c?.fee, 30), needs: text(c?.needs, 120) }))
        .filter((c: { name: string }) => c.name)
        .slice(0, 60)
    if (b.lastDate !== undefined) next.lastDate = text(b.lastDate, 40)
    if (b.room !== undefined) next.room = text(b.room, 30)
    if (b.feeYear !== undefined) next.feeYear = text(b.feeYear, 20)
    if (b.cutoffs !== undefined) {
      const known = (next.courses ?? this.settings.courses).map((c) => c.name),
        list = new Map<string, Cutoff>()
      for (const c of Array.isArray(b.cutoffs) ? b.cutoffs.slice(0, 60) : []) {
        const at = Number(c?.at),
          course = text(c?.course, 60),
          intake = text(c?.intake, 60)
        if (
          !known.includes(course) ||
          !Number.isFinite(at) ||
          at < this.now() - 366 * day ||
          at > this.now() + 1100 * day
        )
          throw new Refused(400, 'cutoff', 'A deadline needs a course, a date and a time.')
        if (list.has(course))
          throw new Refused(400, 'cutoff', `There are two deadlines for ${course}. Keep the next one.`)
        const old = this.settings.cutoffs?.find((x) => x.course === course)
        // Whoever changed it last stands beside it.
        list.set(
          course,
          old?.at === at && old.intake === intake ? old : { course, intake, at, by: v.person.name, set: this.now() },
        )
      }
      next.cutoffs = [...list.values()].sort((x, y) => x.at - y.at)
    }
    if (b.feesUntil !== undefined) {
      next.feesUntil = text(b.feesUntil, 10)
      if (next.feesUntil && !endOf(next.feesUntil))
        throw new Refused(400, 'fees', 'Choose until when these fees are valid.')
    }
    if (b.callMinutes !== undefined) {
      next.callMinutes = Math.round(Number(b.callMinutes))
      if (!(next.callMinutes >= 5 && next.callMinutes <= 120))
        throw new Refused(400, 'minutes', 'A call takes between 5 and 120 minutes.')
    }
    if (b.universities !== undefined) next.universities = b.universities === true
    if (b.firstAnswer !== undefined) {
      const minutes = Math.round(Number(b.firstAnswer?.minutes))
      if (!(minutes >= 5 && minutes <= 480))
        throw new Refused(400, 'minutes', 'Choose between 5 and 480 minutes for a first answer.')
      next.firstAnswer = { minutes, pass: b.firstAnswer?.pass === true }
    }
    if (b.privacy !== undefined) next.privacy = text(b.privacy, 120)
    if (b.helpers !== undefined)
      next.helpers = (Array.isArray(b.helpers) ? b.helpers : [])
        .map((x: unknown) => text(x, 100))
        .filter(Boolean)
        .slice(0, 12) as string[]
    const foreign = (words: string) => {
      const ours = [...this.settings.ownNumbers, ...(next.ownNumbers ?? [])]
      return strays(words, (x) => ours.includes(x), ours).length > 0
    }
    if (b.ownNumbers !== undefined)
      next.ownNumbers = (Array.isArray(b.ownNumbers) ? b.ownNumbers : [])
        .map((x: unknown) => cleanPhone(text(x, 40)) ?? cleanEmail(text(x, 100)) ?? ownPlace(text(x, 100)))
        .filter(Boolean)
        .slice(0, 20) as string[]
    if (b.answers !== undefined) {
      next.answers = {}
      next.answersChecked = true
      for (const t of topics) {
        const a = b.answers?.[t.key]
        if (a && (text(a.english, 1500) !== t.answer || text(a.hindi, 1500) !== t.hindi))
          next.answers[t.key] = { english: text(a.english, 1500) || t.answer, hindi: text(a.hindi, 1500) || t.hindi }
      }
      for (const a of Object.values(next.answers))
        if (foreign(`${a.english} ${a.hindi}`))
          throw new Refused(400, 'answers', "An answer has a number or address in it that is not the office's own.")
    }
    if (b.hours !== undefined) {
      const { days, from, to } = b.hours ?? {}
      next.hours = {
        days: [0, 1, 2, 3, 4, 5, 6].filter((d) => Array.isArray(days) && days.includes(d)),
        from: Math.round(Number(from)),
        to: Math.round(Number(to)),
        off: daysOff(b.hours?.off),
      }
      if (!next.hours.days.length) throw new Refused(400, 'hours', 'Choose the days on which somebody is here.')
      if (!(next.hours.from >= 0 && next.hours.from < next.hours.to && next.hours.to <= 1440))
        throw new Refused(400, 'hours', 'The office has to open before it closes.')
    }
    if (b.closed !== undefined) {
      const c = b.closed ?? {}
      next.closed = {
        on: Boolean(c.on),
        answer: Boolean(c.answer),
        english: text(c.english, 600) || closedText.english,
        hindi: text(c.hindi, 600) || closedText.hindi,
      }
      if (foreign(`${next.closed.english} ${next.closed.hindi}`))
        throw new Refused(400, 'closed', "This reply has a number or address in it that is not the office's own.")
    }
    if (b.smsTexts !== undefined) {
      const wrong = (why: string) => new Refused(400, 'sms', why)
      next.smsTexts =
        b.smsTexts === null
          ? null
          : (Array.isArray(b.smsTexts) ? b.smsTexts : [])
              .map((t: any) => ({ id: text(t?.id, 40), text: text(t?.text, 600), topic: text(t?.topic, 20) }))
              .filter((t: SmsText) => t.id || t.text)
              .slice(0, 40)
      for (const t of next.smsTexts ?? []) {
        if (!t.id || !t.text) throw wrong('A registered SMS text needs its number from the provider and its words.')
        for (const gap of t.text.match(/\{\w*\}/g) ?? [])
          if (!(gaps as readonly string[]).includes(gap))
            throw wrong(`${gap} can't be filled in. Use ${gaps.join(', ')}.`)
        if (foreign(t.text)) throw wrong("An SMS text has a number or address in it that is not the office's own.")
      }
    }
    this.keep(next)
    this.log.write(this.now(), who(v), 'changed settings', Object.keys(next).join(', '))
    return { back: this.comeBack() }
  }
  /** Messages that wait with a figure or an answer that the office has just changed. They come back to their counsellors now, and not only when their hour has come. */
  private comeBack(): number {
    let n = 0
    for (const r of this.db.all(
      "SELECT o.event_id, e.student_id, e.at, e.extra FROM outbox o JOIN events e ON e.id = o.event_id WHERE o.sent_at IS NULL AND o.next_try > 0 AND e.kind = 'message' AND e.status IN ('held','queued','retry') AND (json_extract(e.extra, '$.rates') IS NOT NULL OR json_extract(e.extra, '$.estimate') IS NOT NULL OR json_extract(e.extra, '$.took') IS NOT NULL)",
    ))
      if (!this.stillApproved(JSON.parse(r.extra))) {
        this.stop(r, 'The approved fee has changed since it was written')
        n++
      }
    return n
  }
  /** The first start: nobody is known yet, so the code from the server's own window stands for the manager. */
  setUp(address: string, b: { college: string; name: string; password: string; network: string }) {
    if (this.db.get('SELECT 1 FROM people LIMIT 1')) throw new Refused(403, 'done', 'This office is set up already.')
    if (!String(b.name ?? '').trim()) throw new Refused(400, 'name', 'Write your name.')
    if (String(b.password ?? '').length < 10) throw new Refused(400, 'password', 'Take ten characters or more.')
    if (!validRange(String(b.network)) || widthOf(String(b.network)) < 16)
      throw new Refused(400, 'network', 'This is not the range of an office. It looks like 192.168.1.0/24.')
    this.addPerson({ name: String(b.name).trim().slice(0, 60), role: 'manager', password: b.password })
    // The server itself always gets in, so that a wrong range can be put right there.
    this.keep({
      college:
        String(b.college ?? '')
          .trim()
          .slice(0, 80) || 'Our college',
      network: ['127.0.0.1/32', '::1/128', b.network],
      // The examples in this program belong to a college that doesn't exist. No student may get them.
      courses: [],
      ownNumbers: [],
      lastDate: '',
      room: '',
      feeYear: '',
      feesUntil: '',
      answersChecked: false,
      smsTexts: [],
      privacy: '',
      helpers: [],
    })
    this.log.write(this.now(), { address }, 'office set up', b.network)
  }

  // ─── Computers and people ─────────────────────────────────────────────────────────────────────

  /**
   * The computer that the office has to let in by itself, because nobody can do it from inside: the very first one, one after all others were
   * blocked, and the one on which the office came back from a backup, where no other may reach it. The code stands only in the window of the
   * server. Whoever sits there has the key of the office anyway, and still needs a password.
   */
  firstComputer(): string {
    if (!this.db.get('SELECT 1 FROM people LIMIT 1')) return 'Server'
    if (this.paused) return 'New office computer'
    return this.db.get('SELECT 1 FROM devices WHERE hidden = 0 AND blocked_at IS NULL') ? '' : "Manager's computer"
  }
  makeDeviceCode(name: string, by: Who | null) {
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
    const code = [...random(8)].map((b) => alphabet[b % alphabet.length]).join('')
    this.db.run(
      'INSERT INTO device_codes (print, name, made_by, expires_at) VALUES (?,?,?,?)',
      this.keys.fingerprint('device', code),
      name,
      by?.personId ?? null,
      this.now() + 10 * minute,
    )
    this.log.write(this.now(), by ?? {}, 'computer code made', name)
    return `${code.slice(0, 4)}-${code.slice(4)}`
  }
  register(address: string, code: string, publicKey: string, proof: string, also: () => void = () => {}) {
    const now = this.now()
    if (!this.onOfficeNetwork(address)) {
      this.log.write(now, { address }, 'refused', 'Not on the office network')
      throw new Refused(403, 'network', 'EduCRM opens only on the office network.')
    }
    const wrong = this.db.get(
      "SELECT count(*) AS n FROM log WHERE action = 'refused' AND detail = 'Wrong computer code' AND address = ? AND at > ?",
      address,
      now - 10 * minute,
    )!.n
    if (wrong >= 5) throw new Refused(429, 'wait', 'Too many wrong codes. Wait ten minutes.')
    const print = this.keys.fingerprint('device', code.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    const row = this.db.get(
      'SELECT * FROM device_codes WHERE print = ? AND used_at IS NULL AND expires_at > ?',
      print,
      now,
    )
    if (!row || !signatureFits(`register\n${code}`, proof, publicKey)) {
      this.log.write(now, { address }, 'refused', 'Wrong computer code')
      throw new Refused(403, 'code', 'This code is wrong or too old. Ask the manager for a new one.')
    }
    return together(this.db, () => {
      also()
      this.db.run('UPDATE device_codes SET used_at = ? WHERE print = ?', now, print)
      this.db.run(
        'INSERT INTO devices (name, public_key, added_by, added_at, seen_at) VALUES (?,?,?,?,?)',
        row.name,
        publicKey,
        row.made_by,
        now,
        now,
      )
      const id = this.db.get('SELECT max(id) AS id FROM devices')!.id as number
      this.log.write(now, { deviceId: id, address }, 'computer registered', row.name)
      return { id, name: row.name as string }
    })
  }
  /** Five wrong tries lock this person out at this computer, not everywhere: nobody can shut out the manager from another desk. Thirty in an hour from all desks lock everywhere. */
  signIn(v: Visitor, personId: number, password: string) {
    const now = this.now(),
      row = this.db.get('SELECT * FROM people WHERE id = ? AND hidden = 0 AND left_at IS NULL', personId)
    const here = `${v.deviceId}:${personId}`,
      tries = this.wrong.get(here) ?? { n: 0, until: 0 }
    if (tries.until > now || (row && row.locked_until > now)) {
      this.log.write(
        now,
        { personId: row?.id, deviceId: v.deviceId, address: v.address },
        'refused',
        'Tried again while locked',
      )
      throw new Refused(429, 'wait', 'Too many wrong passwords. Wait 15 minutes, or ask the manager.')
    }
    if (!row || !passwordFits(password, row.pass)) {
      const n = tries.n + 1
      this.wrong.set(here, { n: n >= 5 ? 0 : n, until: n >= 5 ? now + 15 * minute : 0 })
      this.log.write(now, { personId: row?.id, deviceId: v.deviceId, address: v.address }, 'refused', 'Wrong password')
      if (
        row &&
        this.db.get(
          "SELECT count(*) AS n FROM log WHERE person_id = ? AND action = 'refused' AND at > ? AND detail = 'Wrong password'",
          row.id,
          now - hour,
        )!.n >= 30
      )
        this.db.run('UPDATE people SET locked_until = ? WHERE id = ?', now + 15 * minute, row.id)
      throw new Refused(401, 'password', 'The password is not right.')
    }
    this.wrong.delete(here)
    this.db.run('UPDATE people SET locked_until = 0 WHERE id = ?', row.id)
    return this.startSession(row.id, v.deviceId, v.address)
  }
  startSession(personId: number, deviceId: number, address: string) {
    const token = toB64(random(32)),
      now = this.now()
    this.db.run(
      'INSERT INTO sessions (print, person_id, device_id, started_at, seen_at) VALUES (?,?,?,?,?)',
      hash(token),
      personId,
      deviceId,
      now,
      now,
    )
    this.log.write(now, { personId, deviceId, address }, 'signed in')
    return token
  }
  endSessions(personId: number, password?: string) {
    if (password)
      this.db.run('UPDATE people SET pass = ?, locked_until = 0 WHERE id = ?', hidePassword(password), personId)
    this.db.run('UPDATE sessions SET ended_at = ? WHERE person_id = ? AND ended_at IS NULL', this.now(), personId)
  }
  /** People choose their own password. The manager only sets the first one. */
  changePassword(v: Visitor, old: string, password: string) {
    if (!passwordFits(old, this.db.get('SELECT pass FROM people WHERE id = ?', v.person.id)!.pass)) {
      this.log.write(this.now(), who(v), 'refused', 'Wrong password')
      throw new Refused(403, 'password', 'The old password is not right.')
    }
    if (password.length < 10) throw new Refused(400, 'password', 'Take ten characters or more.')
    this.db.run('UPDATE people SET pass = ? WHERE id = ?', hidePassword(password), v.person.id)
    this.db.run(
      'UPDATE sessions SET ended_at = ? WHERE person_id = ? AND ended_at IS NULL AND print <> ?',
      this.now(),
      v.person.id,
      v.sessionPrint,
    )
    this.log.write(this.now(), who(v), 'changed own password')
  }
  tried(v: Visitor, what: string) {
    const now = this.now()
    if (
      !this.db.get(
        "SELECT 1 FROM log WHERE person_id = ? AND action = 'tried' AND detail LIKE ? AND at > ?",
        v.person.id,
        `To ${what}.%`,
        now - minute,
      )
    )
      this.log.write(now, who(v), 'tried', `To ${what}. Screen ${this.screenCode(v)}`)
  }
  signOut(v: Visitor) {
    this.db.run('UPDATE sessions SET ended_at = ? WHERE print = ?', this.now(), v.sessionPrint)
    this.log.write(this.now(), who(v), 'signed out')
  }
  addPerson(p: {
    name: string
    role: Role
    team_id?: number | null
    languages?: string[]
    courses?: string[]
    capacity?: number
    password: string
    hashed?: string
    hidden?: boolean
  }) {
    this.db.run(
      'INSERT INTO people (name, role, team_id, languages, courses, capacity, pass, hidden) VALUES (?,?,?,?,?,?,?,?)',
      p.name,
      p.role,
      p.team_id ?? null,
      JSON.stringify(p.languages ?? ['English', 'Hindi']),
      JSON.stringify(p.courses ?? []),
      p.capacity ?? 40,
      p.hashed ?? hidePassword(p.password),
      p.hidden ? 1 : 0,
    )
    return this.db.get('SELECT max(id) AS id FROM people')!.id as number
  }
  /** The code on the screen. It changes every five minutes and leads back to one person at one computer, for as long as the log is kept. */
  screenCode(v: Visitor) {
    const from = Math.floor(this.now() / (5 * minute)) * 5 * minute,
      mine = () =>
        this.db.get(
          'SELECT code FROM screen_codes WHERE person_id = ? AND device_id = ? AND from_at = ? ORDER BY rowid LIMIT 1',
          v.person.id,
          v.deviceId,
          from,
        )?.code as string | undefined,
      known = mine()
    if (known) return known
    const alphabet = 'ACDEFHJKMNPRTUVWXY3479'
    // A code that was ever used keeps its owner. If chance picks one again, the next is tried; any other fault of the database is not hidden.
    for (let i = 0; i < 12; i++) {
      const code = [...random(7)].map((b) => alphabet[b % alphabet.length]).join('')
      this.db.run(
        'INSERT INTO screen_codes (code, person_id, device_id, from_at) VALUES (?,?,?,?) ON CONFLICT (code) DO NOTHING',
        code,
        v.person.id,
        v.deviceId,
        from,
      )
      if (mine() === code) return code
    }
    throw new Refused(503, 'code', 'This screen got no code, so nothing can be shown. Please try again.')
  }

  /** Which students stood on a screen with name, course and city is kept beside the log entry, by number only. The same look that only refreshes is one entry; somebody new in it, or another computer, makes another. */
  noteList(v: Visitor, what: string, ids: number[]) {
    const now = this.now(),
      last = this.db.get(
        "SELECT l.id, x.ids FROM log l LEFT JOIN listed x ON x.log_id = l.id WHERE l.person_id = ? AND l.action = 'saw list' AND l.at > ? AND l.detail = ? AND l.device_id = ? ORDER BY l.id DESC LIMIT 1",
        v.person.id,
        now - minute,
        what,
        v.deviceId,
      ),
      known = new Set<number>(last?.ids ? JSON.parse(last.ids) : [])
    if (last && ids.every((id) => known.has(id))) return
    // Both or neither: an entry without its list would hide who was seen.
    together(this.db, () => {
      this.log.write(now, who(v), 'saw list', what)
      const entry = this.db.get('SELECT max(id) AS id FROM log')!.id as number,
        list = JSON.stringify([...new Set(ids)].sort((a, b) => a - b))
      this.db.run(
        'INSERT INTO listed (log_id, ids, mac) VALUES (?,?,?)',
        entry,
        list,
        this.keys.fingerprint('listed', `${entry}:${list}`),
      )
    })
  }

  // ─── The gateway: every channel comes in here ─────────────────────────────────────────────────

  receive(e: Envelope): { studentId: number; eventId: number; created: boolean; repeated: boolean } {
    return together(this.db, () => {
      // A provider's clock can be ahead of ours. Nothing arrives from the future.
      const at = Math.min(e.at ?? this.now(), this.now())
      if (e.providerId) {
        const seen = this.db.get(
          'SELECT id, student_id FROM events WHERE channel = ? AND provider_id = ?',
          e.channel,
          e.providerId,
        )
        if (seen) {
          if (e.kind === 'call' && !e.about?.ringing) this.callWent(seen.id, seen.student_id, e.about?.seconds ?? 0)
          return { studentId: seen.student_id, eventId: seen.id, created: false, repeated: true }
        }
      }
      // Proven: the message really came from this number, address or chat. Typed: somebody wrote it into a form, and anybody can write anything.
      const known = this.contactsOf(e.from).map((c) => {
        const holders = this.holders(c.print),
          proven = provenBy(e).includes(c.kind)
        // Brothers and sisters often share one phone. Whoever fills in a form under another name gets a file of their own.
        const same =
          proven || !e.about?.name || !['form', 'visit'].includes(e.kind)
            ? holders
            : holders.filter((h) => sameName(this.name({ id: h.student_id, name_enc: h.name_enc }), e.about!.name!))
        return { ...c, proven, holders, row: this.whichOf(same, e.channel) }
      })
      const sender =
        known.find((c) => c.proven && c.row) ??
        (known.some((c) => c.proven && c.kind !== 'chat') ? undefined : known.find((c) => c.row))
      const match = sender?.row
      // A form or a visit that names a contact of a student we know joins their timeline, and changes nothing else about them.
      const claims = Boolean(match && !sender!.proven)
      let created = false
      let studentId: number
      if (match) studentId = match.student_id
      else {
        studentId = this.addStudent(e, at)
        created = true
      }
      const fromParent = match?.whose === 'parent' && sender!.proven
      if (match && sender!.proven && !match.proven) this.prove(match)
      for (const c of known)
        if (!c.holders.some((h) => h.student_id === studentId))
          this.addContact(studentId, c.kind, c.value, fromParent ? 'parent' : 'student', at, !claims, c.proven)
      if (e.about?.parentPhone && e.about.under18 !== false && !claims) {
        const p = cleanPhone(e.about.parentPhone)
        if (p) this.addContact(studentId, 'phone', p, 'parent', at)
      }
      if (!claims) this.learn(studentId, e)

      const raw = (e.text ?? '').slice(0, 4000)
      const { text, found } = hideContacts(raw)
      let body = text
      const split = found.length ? null : this.splitNumber(studentId, 'in', raw, at)
      if (split) {
        body = split.texts.at(-1)!
        found.push({ kind: 'phone', value: split.value, from: 0, to: 0 })
      }
      const extra: Record<string, unknown> = {}
      if (e.about?.seconds !== undefined) extra.seconds = e.about.seconds
      if (e.about?.missed || e.about?.ringing) extra.missed = true
      if (e.about?.ringing) extra.ringing = true
      if (fromParent) extra.parent = true
      if (claims) extra.claims = true
      // More than one student has this phone. The message went to the one it fits best, and a person can move it.
      if (sender?.proven && sender.holders.length > 1) extra.shared = true
      if (found.length) extra.hidden = found.length
      const eventId = this.addEvent({
        studentId,
        at,
        channel: e.channel,
        direction: 'in',
        kind: e.kind,
        body,
        extra,
        providerId: e.providerId,
      })
      // A contact in a message that only claims to be from this student is hidden, but not offered for saving.
      if (!claims)
        for (const f of found)
          if (f.kind === 'phone' || f.kind === 'email')
            this.db.run(
              'INSERT INTO found_contacts (event_id, student_id, kind, value_enc) VALUES (?,?,?,?)',
              eventId,
              studentId,
              f.kind,
              this.keys.lock(f.value, `found:${studentId}`),
            )

      for (const photo of (e.photos ?? []).slice(0, 5)) this.addPhoto(studentId, eventId, photo.data, at)

      const topic =
        raw && (e.kind === 'message' || e.kind === 'form') ? this.about(text, e.channel)[0]?.topic : undefined
      if (topic) this.db.run("UPDATE events SET extra = json_set(extra, '$.topic', ?) WHERE id = ?", topic, eventId)
      // Whoever sends a document answers something. Only with a question mark do they ask something too.
      const sends = Boolean(e.photos?.length || e.media?.length) && !/\?/.test(raw)
      if (raw && this.tracks && !sends && !claims && !fromParent && (e.kind === 'message' || e.kind === 'form'))
        this.keepQuestions(studentId, eventId, at, text, e.channel)
      const courtesy = e.kind === 'message' && this.closesTalk(studentId, eventId, raw)
      if (courtesy) this.db.run("UPDATE events SET extra = json_set(extra, '$.courtesy', 1) WHERE id = ?", eventId)
      const finished = courtesy || e.channel === 'walkin' || (e.kind === 'call' && !extra.missed) || e.kind === 'video'
      this.db.run(
        `UPDATE students SET last_at = max(last_at, ?), last_channel = ?, topic = coalesce(?, topic), waiting_since = ${finished ? 'waiting_since' : 'coalesce(waiting_since, ?)'} WHERE id = ?`,
        ...[at, e.channel, topic ?? null, ...(finished ? [] : [at]), studentId],
      )
      if (!claims) {
        this.consentFrom(
          studentId,
          e,
          at,
          raw,
          fromParent,
          eventId,
          created || Boolean(match!.checked) || !match!.proven,
        )
        // What a phone says about itself holds for everybody who shares it.
        if (created) this.keepRefusals(studentId)
      }
      // "No" gives the hour back at once. A later yes looks again whether it is still free.
      const offered = this.db.get('SELECT * FROM proposals WHERE student_id = ? AND out_event IS NOT NULL', studentId)
      if (offered && this.offerState(offered) === 'declined')
        this.db.run('UPDATE proposals SET freed = 1 WHERE student_id = ?', studentId)
      if (created) this.giveNew(studentId, e, at)
      else if (!this.db.get('SELECT owner_id FROM students WHERE id = ?', studentId)!.owner_id) this.give(studentId, at)
      const late = this.now() - at
      this.log.write(
        this.now(),
        { address: 'gateway' },
        created ? 'student arrived' : 'message arrived',
        `${channelNames[e.channel]}${late > 5 * minute ? `, sent ${late > day ? `${Math.floor(late / day)} days` : late > hour ? `${Math.floor(late / hour)} hours` : `${Math.floor(late / minute)} minutes`} earlier` : ''}`,
        studentId,
      )
      if (!claims && !courtesy && (e.kind === 'message' || e.kind === 'form'))
        this.whileClosed(studentId, e.channel, raw, fromParent)
      if (!claims && e.channel === 'webchat') this.showStanding(studentId)
      return { studentId, eventId, created, repeated: false }
    })
  }
  /** Off while the practice office is built: its past is made up in one go, and only what is open at the end counts. */
  tracks = true
  /** Thanks for an answer that a person gave, while nothing else is open: nobody has to write back. */
  private closesTalk(id: number, event: number, text: string) {
    const s = this.db.get('SELECT waiting_since FROM students WHERE id = ?', id)!
    if (s.waiting_since !== null || openIds(this, id).length) return false
    if (this.db.get('SELECT 1 FROM proposals WHERE student_id = ?', id)) return false
    const last = this.db.get(
      "SELECT body_enc, kind FROM events WHERE student_id = ? AND id < ? AND direction = 'out' AND json_extract(extra, '$.auto') IS NULL AND status NOT IN ('stopped','failed','held') ORDER BY at DESC, id DESC LIMIT 1",
      id,
      event,
    )
    if (!last) return false
    return onlyCourtesy(text, last.kind === 'askage' || this.readable(last.body_enc, `event:${id}`, '?').includes('?'))
  }
  /** Only clear topics, and nothing that they said no to. */
  private asksIn(text: string, channel: Channel) {
    const said = wishes(text, channel)
    return this.reader.asks(text).filter((t) => t !== 'callme' || !said.unsure)
  }
  /** Writes down what a message asks. "The fee for BCA and MBA?" are two questions, because each has an answer of its own. */
  private keepQuestions(student: number, event: number, at: number, text: string, channel: Channel) {
    const names = (x: string) =>
        this.coursesIn(x)
          .slice(0, 4)
          .map((c) => c.name),
      courses = names(text),
      where = this.reader.where(text)
    hear(
      this,
      student,
      event,
      at,
      text,
      this.asksIn(text, channel),
      // "BCA fees? Am I eligible for MBA?": each question has its own course. One that names none means those of the message.
      (topic) => {
        if (!byCourse.has(topic)) return []
        const own = names(where.get(topic) ?? '')
        return own.length ? own : courses
      },
      this.reader.unsorted(text),
    )
  }
  /**
   * Is this reply about the course of that question? "The MBA fee is ₹3,90,000" leaves the question about BCA open.
   * Where several courses are open, or stand in the reply, the figure of this one has to be in it. In doubt the question stays open.
   */
  private rightCourse(
    s: any,
    said: string,
    q: { topic: string; subject: string },
    open: { topic: string; subject: string }[],
  ) {
    if (!byCourse.has(q.topic)) return true
    const course = q.subject || s.course,
      asked = new Set(open.filter((x) => x.topic === q.topic).map((x) => x.subject || s.course)),
      named = this.coursesIn(said).map((c) => c.name)
    if (!course || (!named.length && asked.size === 1)) return true
    if (named.length && !named.includes(course)) return false
    if (asked.size === 1 && named.length === 1) return true
    const fee = figure(this.settings.courses.find((c) => c.name === course)?.fee)
    return q.topic === 'fees' && fee !== null ? this.sumsOf(said, course).includes(fee) : named.includes(course)
  }
  /**
   * Which open questions a reply answers. Only what the words show counts, however few questions there are: "I will check" answers nothing,
   * and neither does a word about something else. When in doubt a question stays open, and the counsellor can say otherwise.
   */
  /** `spoken`: a counsellor's own summary of a talk. "Told her about the hostel" is enough there. */
  covers(id: number, text: string, spoken = false): number[] {
    const open = openIds(this, id)
    if (!open.length) return []
    const s = this.db.get('SELECT * FROM students WHERE id = ?', id)!,
      said = withoutPromises(text),
      // "It costs so much, and yes, there is a hostel" answers two things in one sentence.
      about = new Set(
        [said, said.split(/[,;]\s+|\s+(?:and|aur|और|तथा)\s+/iu).join('. ')].flatMap((x) => this.reader.names(x)),
      ),
      bare = (x: string) => x.replace(/^[^,]{0,40}, /, ''),
      asked = (event: number) => {
        const e = this.db.get('SELECT body_enc FROM events WHERE id = ?', event)
        return e ? this.readable(e.body_enc, `event:${id}`, '') : ''
      }
    const partOf = (q: { event_id: number; topic: string }) => {
        const all = asked(q.event_id)
        return this.reader.where(all).get(q.topic) ?? all
      },
      /** "How much", "when" and "which" want more than a yes. */
      wantsMore = (q: { event_id: number; topic: string }) =>
        /how (?:much|many|long)|what|when|which|where|kitn|kab|kaun|konsa|kahan|(?:date|fees?|cost) kya h|कितन|कब|कौन|कहाँ|क्या है|तारीख/iu.test(
          partOf(q),
        ) && !/^\W*(?:is|are|do|does|can|will|kya)\b/iu.test(partOf(q)),
      asksCost = (q: { event_id: number; topic: string }) =>
        ['fees', 'hostel'].includes(q.topic) &&
        /how much|cost|price|charges|rent|kitn[aie]|कितन|कीमत|(?:fees?|फ़ीस|फीस) (?:kitn|kya|कितन|क्या)|what (?:is|are) the [^?]*(?:fees?|cost|price)/iu.test(
          partOf(q),
        )
    // An approved answer inside the reply counts, whatever else stands around it.
    for (const q of open) {
      const a = this.approved(s, asked(q.event_id), q.subject ? [q.subject] : undefined).find(
        (x) => x.topic === q.topic && !x.holding,
      )
      if (a && (text.includes(bare(a.text)) || text.includes(bare(a.other)))) about.add(q.topic)
    }
    // Short answers that name no topic: a sum, a date, or "Yes" to the only question there is.
    const only = new Set(open.map((q) => q.topic)).size === 1 ? open[0]! : null,
      // "You can get a 40% scholarship" holds a figure and is about something else. Only plain words count here: a guess about three words is none.
      speaksOf = only ? Object.keys(plainWords).filter((t) => plainWords[t]!.test(said)) : [],
      elsewhere = only && speaksOf.length > 0 && !speaksOf.includes(only.topic)
    if (only) {
      if (
        !elsewhere &&
        (['fees', 'hostel', 'payment'].includes(only.topic) ? !/\d ?%/.test(said) : only.topic === 'scholarship') &&
        /(?:₹|\brs\.?) ?\d|\d,\d{2,3}|\d ?%|\d ?(?:lakhs?|lacs?|k|thousand|hazaa?r|लाख|हज़ार|हजार)(?![\p{L}\p{M}])/iu.test(
          said,
        )
      )
        about.add(only.topic)
      if (
        !elsewhere &&
        only.topic === 'deadline' &&
        !/holiday|\bexams?\b|class(?:es)? (?:start|begin)|\bfair\b|seminar|open day|परीक्षा|छुट्टी/iu.test(said) &&
        // A day with its month. "Talk to you tomorrow" and "open until 6 pm" are no last date.
        /\b\d{1,2}(?:st|nd|rd|th)?(?: of)? ?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2}\b|\d{1,2} ?(?:जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर)/iu.test(
          said,
        )
      )
        about.add(only.topic)
      if (
        /^\W*(?:yes|no|haa?n|ji|nahi+n?|हाँ|हां|जी|नहीं)(?![\p{L}\p{M}])/iu.test(said) &&
        /\?|\bkya\b|क्या/iu.test(asked(only.event_id)) &&
        !wantsMore(only)
      )
        about.add(only.topic)
    }
    const sum = amounts(said).length > 0 || /\d ?%|instal|parts?\b|\bemi\b|kist|हिस्स|किस्त|attach|sheet|शीट/iu.test(said)
    return open
      .filter((q) => {
        if (!about.has(q.topic) || !this.rightCourse(s, said, q, open)) return false
        // Whoever asks what it costs hasn't been answered with "yes, there is one".
        if (asksCost(q)) return sum || spoken
        // "Can I pay in parts?" isn't answered by the sum alone, while another question about the fee is open too.
        return !(
          q.topic === 'fees' &&
          /instal|in (?:two |three )?parts|\bemi\b|kist|loan|किस्त|हिस्स|लोन/iu.test(partOf(q)) &&
          !/instal|parts?\b|\bemi\b|kist|loan|yes|haan|no\b|किस्त|हिस्स|लोन|हाँ|नहीं/iu.test(said)
        )
      })
      .map((q) => q.id)
  }
  /** What was asked since the last answer, for offices that didn't keep questions before, and for the practice office. Past answers aren't guessed at. */
  recallQuestions() {
    for (const s of this.db.all(
      'SELECT id FROM students s WHERE waiting_since IS NOT NULL AND erased_at IS NULL AND NOT EXISTS (SELECT 1 FROM questions q WHERE q.student_id = s.id)',
    )) {
      const out =
        this.db.get(`SELECT max(e.at) AS at FROM events e WHERE e.student_id = ? AND ${realAnswer}`, s.id)!.at ?? 0
      for (const e of this.db.all(
        "SELECT id, at, channel, body_enc FROM events WHERE student_id = ? AND direction = 'in' AND kind IN ('message','form') AND at > ? AND json_extract(extra, '$.claims') IS NULL AND json_extract(extra, '$.parent') IS NULL ORDER BY at, id",
        s.id,
        out,
      )) {
        const text = this.readable(e.body_enc, `event:${s.id}`, '')
        this.keepQuestions(s.id, e.id, e.at, text, e.channel)
      }
      // What the reply by itself has told already is no open question any more: the same topic, and the same course.
      for (const a of this.db.all(
        "SELECT at, body_enc, json_extract(extra, '$.auto') AS topic FROM events WHERE student_id = ? AND direction = 'out' AND at >= ? AND topic <> '' ORDER BY at, id",
        s.id,
        out,
      )) {
        const covers = this.covers(s.id, this.readable(a.body_enc, `event:${s.id}`, ''))
        for (const q of openIds(this, s.id))
          if (q.topic === a.topic && q.at <= a.at && covers.includes(q.id))
            this.db.run('DELETE FROM questions WHERE id = ?', q.id)
      }
    }
  }
  /** Somebody answered this elsewhere, or it was no question. */
  settleQuestion(v: Visitor, id: number, question: number) {
    this.student(v, id)
    const q = openIds(this, id).filter((x) => x.id === question)
    if (!q.length) throw new Refused(404, 'question', 'This question is settled already.')
    together(this.db, () => {
      settle(this, id, [question], null, v.person.id)
      this.stillWaits(id, q[0]!.at)
      this.log.write(this.now(), who(v), 'settled question', nameOf(q[0]!.topic), id)
    })
  }
  /** A wrong press is taken back by whoever made it, within an hour. */
  unsettleQuestion(v: Visitor, id: number, question: number) {
    this.student(v, id)
    const q = this.db.get(
      'SELECT topic FROM questions WHERE id = ? AND student_id = ? AND done_event IS NULL AND done_by = ? AND done_at > ?',
      question,
      id,
      v.person.id,
      this.now() - hour,
    )
    if (!q) throw new Refused(409, 'question', 'This can’t be taken back any more.')
    together(this.db, () => {
      this.db.run('UPDATE questions SET done_at = NULL, done_by = NULL WHERE id = ?', question)
      this.stillWaits(id)
      this.log.write(this.now(), who(v), 'opened question again', nameOf(q.topic), id)
    })
  }
  /** Waiting is as old as the oldest question that is open. With none left, `was` tells whether that question was all they waited for. */
  private stillWaits(id: number, was?: number) {
    const oldest = openIds(this, id)[0]?.at
    if (oldest !== undefined)
      this.db.run("UPDATE students SET waiting_since = ? WHERE id = ? AND stage <> 'Closed'", oldest, id)
    else if (was !== undefined) this.countWaiting(id, was)
  }
  /** Outside the office hours, whoever writes learns once when they will be answered. They go on waiting for a person. */
  private whileClosed(studentId: number, channel: Channel, text: string, parent: boolean) {
    const { closed, hours } = this.settings,
      now = this.now()
    // SMS costs more than it is worth here, and needs its own approved wording.
    if (this.paused || !closed.on || isOpen(hours, now) || !['whatsapp', 'email', 'webchat'].includes(channel)) return
    const s = this.db.get('SELECT * FROM students WHERE id = ?', studentId)!
    if (s.stage === 'Closed' || wishes(text, channel).no.length) return
    // After a day, WhatsApp wants a paid template. The server was off then, and a person answers now.
    if (channel === 'whatsapp' && this.isLate(studentId, parent ? 'parent' : 'student')) return
    if (
      this.db.get(
        "SELECT 1 FROM events WHERE student_id = ? AND at >= ? AND direction = 'out' AND json_extract(extra, '$.auto') IS NOT NULL",
        studentId,
        closedSince(hours, now),
      )
    )
      return
    // Somebody works late: they answer themselves.
    if (
      s.owner_id &&
      this.db.get(
        'SELECT 1 FROM sessions WHERE person_id = ? AND ended_at IS NULL AND seen_at > ?',
        s.owner_id,
        now - 10 * minute,
      )
    )
      return
    const way = (parent ? this.parentWays(s) : this.waysNow(s)).find((w) => w.channel === channel)
    if (!way?.ok) return
    const read = this.about(hideContacts(text).text, channel)
    if (read[0]?.topic === 'no') return
    const hindi = s.language === 'Hindi' || /\p{Script=Devanagari}/u.test(text),
      language = hindi ? 'hindi' : 'english',
      opens = opensNext(hours, now),
      first = this.name(s).split(' ')[0]!,
      name = parent || first.startsWith('New') ? '' : first
    const said = closed[language]
      .replaceAll('{name}', name)
      .replaceAll('{when}', opens ? inWords(opens, now, hindi) : '')
      .replace(/ +([,.।])/g, '$1')
    // Only an answer that is approved, needs nobody to do anything, and fits without doubt.
    const clear =
        this.coursesIn(text).length < 2 &&
        closed.answer &&
        !parent &&
        read[0] &&
        read[0].sure > 0.95 &&
        // What they named only to say no to it is not explained to them.
        this.asksIn(hideContacts(text).text, channel).includes(read[0].topic) &&
        standsAlone.includes(read[0].topic) &&
        read[0].topic,
      answer = clear && this.approved(s, text).find((a) => a.topic === clear && !a.holding)?.text
    const body = answer
      ? `${said}\n\n${closedText.also[language]} ${answer.replace(/^(Hi|Hello|नमस्ते)[^,]{0,40}, */, '').replace(/^./u, (x) => x.toUpperCase())}`
      : said
    const eventId = this.addEvent({
      studentId,
      at: now,
      channel,
      direction: 'out',
      kind: 'message',
      body,
      extra: { auto: answer ? clear : '', ...(parent ? { parent: true } : {}) },
    })
    if (clear && answer) {
      // The same rule as for a reply by hand: an answer about MBA leaves yesterday's question about BCA open.
      const covers = this.covers(studentId, answer)
      settle(
        this,
        studentId,
        openIds(this, studentId)
          .filter((q) => q.topic === clear && covers.includes(q.id))
          .map((q) => q.id),
        eventId,
        null,
        true,
      )
    }
    this.log.write(now, { address: 'gateway' }, 'sent message', `${channelNames[channel]}, office closed`, studentId)
    this.queue(eventId, channel, studentId, body, {}, parent ? 'parent' : 'student')
  }
  /** The second report about the same call: it was picked up after all, or not. */
  private callWent(eventId: number, studentId: number, seconds: number) {
    const e = this.db.get('SELECT at, extra FROM events WHERE id = ?', eventId)!,
      { ringing, missed, ...rest } = JSON.parse(e.extra)
    if (!ringing && !missed) return
    const extra = seconds > 0 ? { ...rest, seconds } : { ...rest, seconds: 0, missed: true }
    this.db.run('UPDATE events SET extra = ? WHERE id = ?', JSON.stringify(extra), eventId)
    // Whoever was waiting before this call still waits. Whoever only called has been answered.
    if (seconds > 0)
      this.db.run('UPDATE students SET waiting_since = NULL WHERE id = ? AND waiting_since = ?', studentId, e.at)
    this.changed(eventId)
  }
  /** Who is calling this person at this moment? */
  ringing(v: Visitor) {
    const e = this.db.get(
      "SELECT e.id AS event_id, e.provider_id, s.* FROM events e JOIN students s ON s.id = e.student_id WHERE e.at > ? AND e.channel = 'call' AND json_extract(e.extra, '$.ringing') = 1 AND s.owner_id = ? ORDER BY e.id DESC LIMIT 1",
      this.now() - 45_000,
      v.person.id,
    )
    if (e) this.sawName(v, e.id, 'Caller')
    return e
      ? {
          id: e.id as number,
          eventId: e.event_id as number,
          name: this.name(e),
          course: e.course as string,
          call: this.settings.practice ? (e.provider_id as string) : '',
        }
      : null
  }
  /** Looks at the last messages of the same direction together, and hides the parts that are already in the timeline. */
  private splitNumber(studentId: number, direction: 'in' | 'out', text: string, at: number, strict = false) {
    if (!text) return null
    const before = this.db
      .all(
        "SELECT id, body_enc FROM events WHERE student_id = ? AND direction = ? AND at > ? AND body_enc <> '' ORDER BY id DESC LIMIT 6",
        studentId,
        direction,
        at - 30 * minute,
      )
      .reverse()
    if (!before.length) return null
    const texts = before.map((x) => this.readable(x.body_enc, `event:${studentId}`, '')),
      split = acrossMessages([...texts, text], strict)
    if (split && direction === 'in')
      before.forEach((x, i) => {
        if (split.texts[i] !== texts[i])
          this.db.run(
            'UPDATE events SET body_enc = ? WHERE id = ?',
            this.keys.lock(split.texts[i]!, `event:${studentId}`),
            x.id,
          )
      })
    return split
  }
  /** The first real message from a number that was only typed so far. Whatever else was typed with it has to be checked now: the form may have come from somebody else. */
  private prove(contact: any) {
    this.db.run('UPDATE contacts SET proven = 1, checked = 1 WHERE id = ?', contact.id)
    if (contact.whose === 'student')
      this.db.run(
        "UPDATE contacts SET checked = 0 WHERE student_id = ? AND id <> ? AND whose = 'student' AND (proven = 0 OR kind = 'chat')",
        contact.student_id,
        contact.id,
      )
  }
  /**
   * A list from a school fair or a portal. Somebody has to say that these students agreed, and to what. Students we know already are left as they are.
   * Every row has one outcome, and all outcomes together are the list. With `trial` nothing is written, so that the numbers are seen first.
   */
  bringIn(
    v: Visitor,
    list: string,
    allowed: Channel[],
    rows: {
      name?: string
      phone?: string
      email?: string
      course?: string
      city?: string
      language?: string
      under18?: boolean
      agreed?: string
    }[],
    trial = false,
  ) {
    const at = this.now(),
      done = {
        added: 0,
        known: 0,
        /** Without a phone number or address that can be read. */
        unusable: [] as string[],
        /** Rows without a name, counted from 1. */
        nameless: [] as number[],
        /** With a contact, and with none for a channel that they agreed to. There is no reason to keep somebody whom nobody may write to. */
        noWay: [] as string[],
        /** The list itself says that they didn't agree, or says it so that nobody can tell. */
        noYes: [] as string[],
        /** New, and with the phone or address of somebody else: brothers and sisters. Each has an own file. Counted among the new ones. */
        family: 0,
        /** Known here for one course, and on this list for another. Their file stays as it is, and a person decides. */
        otherCourse: [] as { id: number; ref: string; name: string; here: string; there: string }[],
      },
      // Two rows of one list can be the same person.
      seen = new Map<string, string[]>(),
      label = hideContacts(list.trim().slice(0, 60)).text
    if (!label) throw new Refused(400, 'list', 'Say where this list comes from.')
    // Looking at a whole list at once finds everybody who stands in it twice.
    if (rows.length > (trial ? 5000 : 200))
      throw new Refused(400, 'list', trial ? 'Bring in 5,000 students at a time.' : 'Send 200 at a time.')
    together(this.db, () => {
      for (const [i, r] of rows.entries()) {
        const phone =
            numbersIn(String(r.phone ?? ''))
              .map(cleanPhone)
              .find(Boolean) ?? null,
          email = r.email ? cleanEmail(String(r.email)) : null,
          name = String(r.name ?? '')
            .trim()
            .slice(0, 80)
        if (!phone && !email) {
          done.unusable.push(name.slice(0, 30) || 'no name')
          continue
        }
        if (!name) {
          done.nameless.push(i + 1)
          continue
        }
        const prints = [
            ['phone', phone],
            ['email', email],
          ].flatMap(([k, x]) => (x ? [this.keys.fingerprint(k!, x)] : [])),
          here = prints
            .flatMap((p) => this.holders(p))
            .find((h) => sameName(this.name({ id: h.student_id, name_enc: h.name_enc }), name))
        if (here || prints.some((p) => seen.get(p)?.some((n) => sameName(n, name)))) {
          done.known++
          if (here) this.alsoOnList(v, here.student_id, r.course, label, done.otherCourse, trial)
          continue
        }
        const theirs = typeof r.agreed === 'string' ? agreedTo(r.agreed, allowed) : allowed
        if (!theirs.length && allowed.length) {
          done.noYes.push(name.slice(0, 30))
          continue
        }
        if (!theirs.some((c) => (contactFor[c] === 'phone' ? phone : contactFor[c] === 'email' ? email : false))) {
          done.noWay.push(name.slice(0, 30))
          continue
        }
        if (prints.some((p) => seen.has(p) || this.holders(p).length)) done.family++
        for (const p of prints) seen.set(p, [...(seen.get(p) ?? []), name])
        done.added++
        if (trial) continue
        const e: Envelope = {
          channel: 'webchat',
          kind: 'form',
          from: {},
          about: {
            name,
            course: r.course && String(r.course),
            city: r.city && String(r.city),
            language: r.language && String(r.language),
            ...(typeof r.under18 === 'boolean' ? { under18: r.under18 } : {}),
            source: label,
          },
        }
        const id = this.addStudent(e, at)
        if (phone) this.addContact(id, 'phone', phone, 'student', at)
        if (email) this.addContact(id, 'email', email, 'student', at)
        this.learn(id, e)
        for (const c of channels)
          if (c !== 'walkin') this.setConsent(id, c, 'student', theirs.includes(c) ? 1 : 0, at, `List: ${label}`)
        this.keepRefusals(id)
        this.addEvent({
          studentId: id,
          at,
          channel: 'office',
          direction: 'office',
          kind: 'list',
          personId: v.person.id,
          body: `Came in with the list “${label}”`,
        })
        this.db.run('UPDATE students SET waiting_since = ? WHERE id = ?', at, id)
        this.give(id, at)
      }
      const held = done.unusable.length + done.nameless.length + done.noWay.length + done.noYes.length
      if (!trial)
        this.log.write(
          at,
          who(v),
          'brought in list',
          `${label}: ${done.added} new, ${done.known} known${held ? `, ${held} left out` : ''}`,
        )
    })
    return done
  }
  /** The list names another course than the file. That can be a second wish or an old list, so it is written down and nothing is changed. */
  private alsoOnList(
    v: Visitor,
    id: number,
    said: unknown,
    label: string,
    found: { id: number; ref: string; name: string; here: string; there: string }[],
    trial: boolean,
  ) {
    const s = this.db.get('SELECT * FROM students WHERE id = ?', id)!,
      there = said ? this.courseCalled(String(said)) : ''
    if (!there || !s.course || there === s.course || s.erased_at) return
    found.push({ id, ref: s.ref, name: this.name(s), here: s.course, there })
    const body = `Also on the list “${label}”, for ${there}. The file stays ${s.course}`
    if (
      trial ||
      this.db
        .all("SELECT * FROM events WHERE student_id = ? AND kind = 'list'", id)
        .some((e) => this.readable(e.body_enc, `event:${id}`) === body)
    )
      return
    this.addEvent({
      studentId: id,
      at: this.now(),
      channel: 'office',
      direction: 'office',
      kind: 'list',
      personId: v.person.id,
      body,
    })
  }
  status(s: Status) {
    const e = this.db.get(
      'SELECT id, student_id, status, at FROM events WHERE channel = ? AND provider_id = ?',
      s.channel,
      s.providerId,
    )
    if (!e) return
    if (s.seconds !== undefined)
      this.db.run("UPDATE events SET extra = json_set(extra, '$.seconds', ?) WHERE id = ?", s.seconds, e.id)
    // News can overtake each other: "delivered" after "read" is old news.
    const order = ['', 'held', 'queued', 'retry', 'sent', 'delivered', 'read']
    // "Sent" that comes after "failed" is old news too. Only an arrival proves the failure wrong.
    if (e.status === 'failed' && s.status === 'sent') return
    if (
      s.status === 'failed'
        ? ['delivered', 'read'].includes(e.status)
        : order.indexOf(s.status) <= order.indexOf(e.status)
    )
      return
    this.db.run('UPDATE events SET status = ? WHERE id = ?', s.status, e.id)
    this.changed(e.id)
    if (s.status === 'failed') {
      this.waitsAgain(e.student_id, e.at, e.id)
      this.firstReply(e.student_id)
    } else if (e.status === 'failed') this.arrivedAfterAll(e.id, e.student_id)
  }
  /** Questions that somebody settled by hand meanwhile stay as they are. */
  private arrivedAfterAll(eventId: number, studentId: number) {
    const kept = JSON.parse(this.db.get('SELECT extra FROM events WHERE id = ?', eventId)!.extra).answered ?? []
    settle(this, studentId, kept, eventId, null)
    this.countWaiting(studentId)
    this.stillWaits(studentId)
    this.firstReply(studentId)
  }
  /** Nobody knew whether it arrived, and now a person does: the student said so, or the provider's own page. It is never sent again by itself. */
  nowKnown(v: Visitor, id: number, eventId: number, arrived: boolean) {
    this.student(v, id)
    const e = this.db.get(
      "SELECT e.status, o.problem FROM events e JOIN outbox o ON o.event_id = e.id WHERE e.id = ? AND e.student_id = ? AND e.direction = 'out'",
      eventId,
      id,
    )
    if (e?.status !== 'failed' || e.problem !== unknownDelivery)
      throw new Refused(409, 'known', 'What became of this message is known already.')
    together(this.db, () => {
      this.db.run(
        'UPDATE outbox SET problem = ?, sent_at = ? WHERE event_id = ?',
        arrived ? null : 'It did not arrive',
        arrived ? this.now() : null,
        eventId,
      )
      if (arrived) {
        this.db.run("UPDATE events SET status = 'delivered' WHERE id = ?", eventId)
        this.arrivedAfterAll(eventId, id)
      }
      this.changed(eventId)
      this.log.write(this.now(), who(v), 'found out about message', arrived ? 'It arrived' : 'It did not arrive', id)
    })
  }
  /** The first answer that really reached the provider and wasn't given back. */
  private firstReply(id: number) {
    this.db.run(
      `UPDATE students SET first_reply_at = (SELECT min(coalesce(o.sent_at, e.at)) FROM events e LEFT JOIN outbox o ON o.event_id = e.id WHERE e.student_id = students.id AND ${realAnswer}) WHERE id = ?`,
      id,
    )
  }
  private waitsAgain(studentId: number, at: number, eventId: number) {
    // What it answered is kept with it: for a receipt that comes late, and for whoever has to look whether it arrived.
    const answers = this.db.all('SELECT id FROM questions WHERE done_event = ?', eventId).map((q) => q.id as number)
    if (answers.length)
      this.db.run(
        "UPDATE events SET extra = json_set(extra, '$.answered', json(?)) WHERE id = ?",
        JSON.stringify(answers),
        eventId,
      )
    reopen(this, eventId)
    this.db.run(
      "UPDATE students SET waiting_since = coalesce(waiting_since, ?) WHERE id = ? AND stage <> 'Closed'",
      at,
      studentId,
    )
    this.stillWaits(studentId)
  }
  /** Keeps a picture or voice file, encrypted. What it is gets read from the first bytes, not from what the sender says. */
  private sniffFile(data: Uint8Array) {
    const starts = (...b: number[]) => b.every((x, i) => data[i] === x)
    return starts(0xff, 0xd8, 0xff)
      ? 'image/jpeg'
      : starts(0x89, 0x50, 0x4e, 0x47)
        ? 'image/png'
        : starts(0x52, 0x49, 0x46, 0x46) &&
            data[8] === 0x57 &&
            data[9] === 0x45 &&
            data[10] === 0x42 &&
            data[11] === 0x50
          ? 'image/webp'
          : starts(0x52, 0x49, 0x46, 0x46) &&
              data[8] === 0x57 &&
              data[9] === 0x41 &&
              data[10] === 0x56 &&
              data[11] === 0x45
            ? 'audio/wav'
            : starts(0x1a, 0x45, 0xdf, 0xa3)
              ? 'audio/webm'
              : starts(0x4f, 0x67, 0x67, 0x53)
                ? 'audio/ogg'
                : [0x66, 0x74, 0x79, 0x70].every((x, i) => data[4 + i] === x)
                  ? 'audio/mp4'
                  : starts(0x49, 0x44, 0x33) || starts(0xff, 0xfb)
                    ? 'audio/mpeg'
                    : null
  }
  addPhoto(studentId: number, eventId: number, data: Uint8Array, at = this.now()) {
    const type = this.sniffFile(data)
    if (!type || data.length > 6_000_000) {
      this.log.write(
        this.now(),
        { address: 'gateway' },
        'refused',
        type ? 'File larger than 6 MB' : 'A file that is neither a photo nor a voice message',
        studentId,
      )
      return null
    }
    this.db.run(
      'INSERT INTO files (student_id, event_id, type, size, data_enc, at) VALUES (?,?,?,?,?,?)',
      studentId,
      eventId,
      type,
      data.length,
      this.keys.lockBytes(data, `file:${studentId}`),
      at,
    )
    this.changed(eventId)
    const id = this.db.get('SELECT max(id) AS id FROM files')!.id as number
    if (type.startsWith('image/')) this.paperCame(studentId, eventId, id)
    return id
  }
  /** The photo was sent for a certain document: from the button beside it, or because exactly one had been asked for again. */
  private paperCame(studentId: number, eventId: number, file: number) {
    const e = this.db.get('SELECT body_enc FROM events WHERE id = ?', eventId),
      text = e?.body_enc ? this.readable(e.body_enc, `event:${studentId}`, '').trim() : '',
      again = this.db.all(
        'SELECT kind FROM paper_state WHERE student_id = ? AND reason IS NOT NULL AND (sent_at IS NULL OR sent_at < reason_at)',
        studentId,
      ),
      kind =
        (papers as readonly string[]).find((k) => k === text) ??
        // A photo without a name answers the one request that is open. One that says what else it is doesn't.
        (again.length === 1 && !somethingElse.test(text) ? (again[0]!.kind as string) : null)
    if (!kind) return
    // By number, not by clock: a photo in the same millisecond is newer too.
    this.db.run(
      'INSERT INTO paper_state (student_id, kind, file_id, sent_at) VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET file_id = excluded.file_id, sent_at = max(excluded.sent_at, coalesce(reason_at, 0) + 1)',
      studentId,
      kind,
      file,
      this.now(),
    )
    this.showStanding(studentId)
  }
  /** Asks for one document once more, for one of the fixed reasons. Everything else that is in order stays in order. */
  paperAgain(v: Visitor, id: number, kind: string, reason: string, file: number | null) {
    const s = this.student(v, id)
    if (!(papers as readonly string[]).includes(kind))
      throw new Refused(400, 'paper', 'This document is not on the list.')
    if (!isReason(reason)) throw new Refused(400, 'reason', 'Choose what is wrong with the photo.')
    this.newest(id, kind, file)
    const now = this.now(),
      first = this.name(s).split(' ')[0]!,
      hindi = s.language === 'Hindi',
      name = first === 'New' ? '' : first
    together(this.db, () => {
      this.db.run(
        'INSERT INTO paper_state (student_id, kind, file_id, sent_at, reason, reason_at, asked_by) VALUES (?,?,?,?,?,?,?) ON CONFLICT DO UPDATE SET reason = excluded.reason, reason_at = max(excluded.reason_at, coalesce(sent_at, 0) + 1), asked_by = excluded.asked_by, file_id = coalesce(file_id, excluded.file_id)',
        id,
        kind,
        file,
        file ? now - 1 : null,
        reason,
        now,
        v.person.id,
      )
      this.db.run('DELETE FROM papers WHERE student_id = ? AND kind = ?', id, kind)
      this.log.write(now, who(v), 'asked for document again', `${kind}: ${reason}`, id)
    })
    this.showStanding(id)
    return { text: askAgain(name, kind, reason, hindi), other: askAgain(name, kind, reason, !hindi) }
  }
  /** Whoever decides has to have looked at the newest photo. An old window never decides about a new one. */
  private newest(id: number, kind: string, seen: number | null | undefined) {
    const file = this.db.get('SELECT file_id FROM paper_state WHERE student_id = ? AND kind = ?', id, kind)?.file_id
    if (file && seen !== undefined && (seen ?? 0) < file)
      throw new Refused(409, 'newer', 'A newer photo of this document has come in. Please look at that one.')
  }
  /** How far each document is, for the file and for the student's own page. */
  paperStates(id: number) {
    const done = new Map(this.db.all('SELECT * FROM papers WHERE student_id = ?', id).map((p) => [p.kind, p])),
      known = new Map(this.db.all('SELECT * FROM paper_state WHERE student_id = ?', id).map((p) => [p.kind, p]))
    return papers.map((kind) => {
      const p = done.get(kind),
        k = known.get(kind),
        state: 'done' | 'review' | 'again' | 'missing' = p
          ? 'done'
          : k?.reason && !(k.sent_at > k.reason_at)
            ? 'again'
            : k?.file_id
              ? 'review'
              : 'missing'
      return {
        kind: kind as string,
        done: Boolean(p),
        state,
        reason: state === 'again' ? (k!.reason as string) : null,
        /** When it was asked for once more, so that a second time with the same words is known as a new one. */
        ...(state === 'again' ? { asked: k!.reason_at as number } : {}),
        photo: (p?.file_id ?? k?.file_id ?? null) as number | null,
        newest: (k?.file_id ?? null) as number | null,
        /** It is in order, and since then another photo has come. The one that was accepted counts until somebody looks. */
        needsReview: Boolean(
          p?.file_id && k?.file_id && k.file_id > p.file_id && !(k.reason && !(k.sent_at > k.reason_at)),
        ),
        by: p?.checked_by as number | undefined,
      }
    })
  }
  /** Every file with this phone, address or chat, except where it turned out to be wrong. */
  private holders(print: string) {
    return this.db.all(
      'SELECT c.*, s.name_enc, s.last_at, s.owner_id FROM contacts c JOIN students s ON s.id = c.student_id WHERE c.print = ? AND c.wrong_at IS NULL AND s.erased_at IS NULL ORDER BY c.id',
      print,
    )
  }
  /** A message from a shared phone belongs to whoever we talked with there last. */
  private whichOf(holders: any[], channel: string) {
    if (holders.length < 2) return holders[0]
    const last = this.db.get(
      `SELECT student_id FROM events WHERE student_id IN (${holders.map((h) => h.student_id).join(',')}) AND channel = ? AND direction IN ('in','out') ORDER BY direction = 'out' AND status <> 'stopped' DESC, at DESC, id DESC LIMIT 1`,
      channel,
    )
    return (
      holders.find((h) => h.student_id === last?.student_id) ?? [...holders].sort((a, b) => b.last_at - a.last_at)[0]
    )
  }
  /** Other students with the same phone or address. Whoever may not open them learns only who looks after them. */
  private family(s: any, v: Visitor) {
    const found = new Map<number, any>()
    for (const c of this.db.all(
      "SELECT print FROM contacts WHERE student_id = ? AND kind <> 'chat' AND wrong_at IS NULL",
      s.id,
    ))
      for (const h of this.holders(c.print)) if (h.student_id !== s.id) found.set(h.student_id, h)
    const scope = this.scope(v.person)
    return [...found.values()].slice(0, 6).map((h) => {
      const mine = Boolean(
        this.db.get(`SELECT 1 FROM students s WHERE s.id = ? AND ${scope.where}`, h.student_id, ...scope.values),
      )
      return {
        id: h.student_id as number,
        mine,
        name: mine ? this.name({ id: h.student_id, name_enc: h.name_enc }) : '',
        with: h.owner_id ? (this.person(h.owner_id)?.name ?? '') : '',
      }
    })
  }
  /** From the first message after our last answer on, they wait. */
  private countWaiting(id: number, after = 0) {
    const out = this.db.get(
        "SELECT max(at) AS at FROM events WHERE student_id = ? AND direction = 'out' AND json_extract(extra, '$.auto') IS NULL AND status NOT IN ('stopped','failed')",
        id,
      )!.at,
      first = this.db.get(
        "SELECT min(at) AS at FROM events WHERE student_id = ? AND direction = 'in' AND at > ? AND json_extract(extra, '$.courtesy') IS NULL AND (kind IN ('message','form') OR json_extract(extra, '$.missed') = 1)",
        id,
        Math.max(out ?? 0, after),
      )!.at
    this.db.run('UPDATE students SET waiting_since = ? WHERE id = ?', first, id)
  }
  /** "This is about my brother": a message from a shared phone goes to the other file, with everything that came with it. */
  moveMessage(v: Visitor, id: number, eventId: number, to: number) {
    const s = this.student(v, id),
      e = this.db.get(
        "SELECT * FROM events WHERE id = ? AND student_id = ? AND direction = 'in' AND json_extract(extra, '$.shared') = 1",
        eventId,
        id,
      )
    if (!e || !this.family(s, v).some((f) => f.id === to))
      throw new Refused(404, 'message', 'This message can’t be moved there.')
    together(this.db, () => {
      this.db.run(
        'UPDATE events SET student_id = ?, body_enc = ? WHERE id = ?',
        to,
        e.body_enc ? this.keys.lock(this.keys.unlock(e.body_enc, `event:${id}`), `event:${to}`) : '',
        eventId,
      )
      for (const f of this.db.all('SELECT id, value_enc FROM found_contacts WHERE event_id = ?', eventId))
        this.db.run(
          'UPDATE found_contacts SET student_id = ?, value_enc = ? WHERE id = ?',
          to,
          this.keys.lock(this.keys.unlock(f.value_enc, `found:${id}`), `found:${to}`),
          f.id,
        )
      for (const f of this.db.all('SELECT id, data_enc FROM files WHERE event_id = ?', eventId))
        this.db.run(
          'UPDATE files SET student_id = ?, data_enc = ? WHERE id = ?',
          to,
          this.keys.lockBytes(this.keys.unlockBytes(f.data_enc, `file:${id}`), `file:${to}`),
          f.id,
        )
      this.db.run('UPDATE students SET last_at = max(last_at, ?), last_channel = ? WHERE id = ?', e.at, e.channel, to)
      this.db.run('UPDATE questions SET student_id = ? WHERE event_id = ?', to, eventId)
      for (const x of [id, to]) {
        this.countWaiting(x)
        this.stillWaits(x)
      }
      this.log.write(this.now(), who(v), 'moved message', 'Same phone, other student', to)
    })
  }
  private contactsOf(from: Envelope['from']) {
    const out: { kind: string; value: string; print: string }[] = []
    const add = (kind: string, value: string | null) => {
      if (value) out.push({ kind, value, print: this.keys.fingerprint(kind, value) })
    }
    if (from.phone) add('phone', cleanPhone(from.phone))
    if (from.email) add('email', cleanEmail(from.email))
    if (from.chat) add('chat', from.chat)
    if (!out.length) throw new Refused(400, 'contact', 'This message has no usable phone number, email or chat.')
    return out
  }
  addContact(
    studentId: number,
    kind: string,
    value: string,
    whose: string,
    at: number,
    checked = true,
    proven = false,
  ) {
    const print = this.keys.fingerprint(kind, value)
    const there = this.db.get('SELECT id, wrong_at FROM contacts WHERE student_id = ? AND print = ?', studentId, print)
    if (there && !there.wrong_at) return false
    if (there) this.db.run('DELETE FROM contacts WHERE id = ?', there.id)
    this.db.run(
      'INSERT INTO contacts (student_id, kind, whose, value_enc, print, added_at, checked, proven) VALUES (?,?,?,?,?,?,?,?)',
      studentId,
      kind,
      whose,
      this.keys.lock(value, `contact:${studentId}`),
      print,
      at,
      checked ? 1 : 0,
      proven ? 1 : 0,
    )
    return true
  }
  private addStudent(e: Envelope, at: number) {
    // The log keeps numbers of files that are gone, so those are never given out again.
    const id =
      (this.db.get(
        'SELECT max(coalesce((SELECT max(id) FROM students), 1000), coalesce((SELECT max(student_id) FROM log), 1000)) AS id',
      )!.id as number) + 1
    this.db.run(
      'INSERT INTO students (id, ref, name_enc, source, created_at, last_at) VALUES (?,?,?,?,?,?)',
      id,
      `S-${id}`,
      this.keys.lock(this.callable(e.about?.name ?? '') || `New student ${id}`, `name:${id}`),
      e.about?.source ?? channelNames[e.channel],
      at,
      at,
    )
    return id
  }
  /** "mba", "btech" and "Bachelor of Computer Applications" are courses of this college. The fee and the counsellor hang on the name. */
  private courseCalled(x: string) {
    const said = shortDegree(x.slice(0, 80)),
      found = this.coursesIn(said)
    return found.length === 1 ? found[0]!.name : hideContacts(said.slice(0, 60)).text
  }
  /** A name that can stand in a greeting. One with a link or a bank account in it would carry that to the student by itself. */
  private callable(x: string) {
    const name = hideContacts(wellCased(x.slice(0, 80))).text
    return this.straysIn(name).some((f) => f.kind === 'link' || f.kind === 'bank') ? '' : name
  }
  private learn(id: number, e: Envelope) {
    const a = e.about ?? {},
      s = this.db.get('SELECT * FROM students WHERE id = ?', id)!
    if (a.name && this.keys.unlock(s.name_enc, `name:${id}`).startsWith('New student '))
      this.db.run(
        'UPDATE students SET name_enc = ? WHERE id = ?',
        this.keys.lock(this.callable(a.name) || `New student ${id}`, `name:${id}`),
        id,
      )
    if (a.course && !s.course)
      this.db.run('UPDATE students SET course = ? WHERE id = ?', this.courseCalled(a.course), id)
    if (a.city && !s.city)
      this.db.run('UPDATE students SET city = ? WHERE id = ?', hideContacts(cityOf(a.city.slice(0, 60))).text, id)
    if (a.language)
      this.db.run(
        'UPDATE students SET language = ? WHERE id = ?',
        hideContacts(languageOf(a.language.slice(0, 30))).text,
        id,
      )
    if (a.under18 !== undefined && !s.age_known)
      this.db.run('UPDATE students SET under18 = ?, age_known = 1 WHERE id = ?', a.under18 ? 1 : 0, id)
  }
  addEvent(e: {
    studentId: number
    at: number
    channel: string
    direction: 'in' | 'out' | 'office'
    kind: string
    personId?: number | null
    body?: string
    extra?: object
    status?: string
    providerId?: string | null
  }) {
    this.db.run(
      "INSERT INTO events (id, student_id, at, channel, direction, kind, person_id, body_enc, extra, status, provider_id) VALUES (1 + max(coalesce((SELECT max(id) FROM events), 0), coalesce((SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'lastEvent'), 0)),?,?,?,?,?,?,?,?,?,?)",
      e.studentId,
      e.at,
      e.channel,
      e.direction,
      e.kind,
      e.personId ?? null,
      e.body ? this.keys.lock(e.body, `event:${e.studentId}`) : '',
      JSON.stringify(e.extra ?? {}),
      e.status ?? '',
      e.providerId ?? null,
    )
    return this.db.get('SELECT max(id) AS id FROM events')!.id as number
  }
  /**
   * What counts is when it was said, not when it arrived. An older yes never undoes a newer no. A no that arrives late still counts
   * against a yes that we only assumed because they wrote to us; only clear words, a tick or a person open the channel again.
   */
  private setConsent(
    id: number,
    channel: string,
    whose: string,
    allowed: 0 | 1 | 2,
    at: number,
    how: string,
    more: { event?: number; anyway?: boolean } = {},
  ) {
    const now = this.db.get(
        'SELECT allowed, at, how FROM consents WHERE student_id = ? AND channel = ? AND whose = ?',
        id,
        channel,
        whose,
      ),
      assumed = /^Wrote to us/.test(now?.how ?? ''),
      counts = more.anyway || !now || at >= now.at || (allowed === 0 && now.allowed !== 0 && assumed)
    this.db.run(
      'INSERT INTO consent_history (student_id, channel, whose, allowed, at, noted_at, how, event_id, counted) VALUES (?,?,?,?,?,?,?,?,?)',
      id,
      channel,
      whose,
      allowed,
      at,
      this.now(),
      how,
      more.event ?? null,
      counts ? 1 : 0,
    )
    if (!counts) return
    this.db.run(
      'INSERT INTO consents (student_id, channel, whose, allowed, at, how) VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET allowed = excluded.allowed, at = excluded.at, how = excluded.how',
      id,
      channel,
      whose,
      allowed,
      at,
      how,
    )
  }
  /** 1 is a yes, 0 a no. 2 is one day for answering somebody who wrote again after STOP. */
  private stands = (c: { allowed: number; at: number } | undefined) =>
    c?.allowed === 1 || (c?.allowed === 2 && c.at > this.now() - day)
  /**
   * What a message says about being reached. A refusal holds for the channel that it names, "Do not call me" for calls.
   * After a STOP, only clear words of theirs open the channel again. Anything else is for a person to read.
   */
  private consentFrom(
    id: number,
    e: Envelope,
    at: number,
    text: string,
    fromParent: boolean,
    eventId: number,
    sure: boolean,
  ) {
    const whose = fromParent ? 'parent' : 'student',
      now = this.db.get(
        'SELECT allowed, how FROM consents WHERE student_id = ? AND channel = ? AND whose = ?',
        id,
        e.channel,
        whose,
      )
    if (e.channel === 'email' && e.about?.verified === false) return
    if (e.about?.allowed && !fromParent)
      for (const c of channels)
        this.setConsent(
          id,
          c,
          'student',
          e.about.allowed.includes(c) ? 1 : 0,
          at,
          e.about.notice ? `Ticked on the form, after notice ${e.about.notice}` : 'Ticked on the form',
          { event: eventId },
        )
    // A message that is nothing but the answer to our question about the age has no wish in it: "No" is no STOP.
    // Anything more, such as "I am 18. STOP ALL", is no such answer, and every wish in it counts.
    const aged = !fromParent && sure && e.kind === 'message' && this.readAge(id, e.channel, text, at, eventId)
    const said: Wishes =
      ['message', 'form'].includes(e.kind) && !aged ? wishes(text, e.channel) : { no: [], yes: [], unsure: false }
    const data = e.about?.asks ?? said.data
    // A chat that nobody has checked yet speaks only for itself.
    if (!sure) {
      if (data || said.no.concat(said.yes).some((c) => c !== e.channel)) said.unsure = true
      said.no = said.no.filter((c) => c === e.channel)
      said.yes = said.yes.filter((c) => c === e.channel)
    }
    const mark = (what: string) =>
      this.db.run(`UPDATE events SET extra = json_set(extra, '$.${what}', 1) WHERE id = ?`, eventId)
    for (const c of said.no) this.saysNo(id, c, whose, at, c === e.channel ? 'Wrote STOP' : 'Wrote not to', eventId)
    if (said.no.length) {
      this.log.write(
        this.now(),
        { address: 'gateway' },
        'consent withdrawn',
        `${said.no.length > 4 ? 'All channels' : said.no.map((c) => channelNames[c]).join(', ')}${fromParent ? ', parent' : ''}`,
        id,
      )
      // Whoever only says "don't call me" on WhatsApp still waits for the answer there.
      if (said.no.includes(e.channel) && !fromParent)
        this.db.run('UPDATE students SET waiting_since = NULL WHERE id = ?', id)
    }
    if (!said.no.includes(e.channel)) {
      if (!now) {
        if (!e.about?.allowed || e.about.allowed.includes(e.channel))
          this.setConsent(id, e.channel, whose, 1, at, 'Wrote to us first', { event: eventId })
      } else if (now.allowed !== 1 && !e.about?.allowed) {
        // Not ticked on a form, but they write there themselves. After a STOP that isn't enough.
        if (!/^Wrote (?:STOP|not to)/.test(now.how) && now.allowed === 0)
          this.setConsent(id, e.channel, whose, 1, at, 'Wrote to us there', { event: eventId })
        else if (!said.yes.includes(e.channel) && now.allowed === 0) mark('afterStop')
      }
    }
    for (const c of said.yes)
      if (!fromParent || ['whatsapp', 'sms'].includes(c))
        this.setConsent(id, c, whose, 1, at, `Asked for it on ${channelNames[e.channel]}`, { event: eventId })
    if (said.unsure) mark('wish')
    if (data && sure && !fromParent) this.askData(id, data, at)
    const s = this.db.get('SELECT under18, parent_ok_at, parent_said_at FROM students WHERE id = ?', id)!
    // A yes counts only as an answer to our question.
    const asked =
      fromParent &&
      this.db.get(
        "SELECT 1 FROM events WHERE student_id = ? AND kind = 'askparent' AND json_extract(extra, '$.parent') = 1 AND at <= ?",
        id,
        at,
      )
    if (s.under18 && !s.parent_ok_at && !s.parent_said_at && asked && yesWords.test(text)) {
      this.db.run('UPDATE students SET parent_said_at = ? WHERE id = ?', at, id)
      this.addEvent({
        studentId: id,
        at: at + 1,
        channel: 'office',
        direction: 'office',
        kind: 'consent',
        body: 'A parent said yes. Check once that this is an adult parent.',
      })
      this.log.write(this.now(), { address: 'gateway' }, 'parent agreed', channelNames[e.channel], id)
    }
  }
  /** The student answered our question about the age. Only a complete, clear answer counts, on the same channel, with nothing else asked in between. */
  private readAge(id: number, channel: Channel, text: string, at: number, eventId: number) {
    const s = this.db.get('SELECT age_known, under18 FROM students WHERE id = ?', id)!,
      asked = s.age_known ? null : this.ageAsked(id)
    if (!asked || asked.channel !== channel || at < asked.at) return false
    // "Yes" answers whatever was asked last.
    if (
      this.db.get(
        "SELECT 1 FROM events WHERE student_id = ? AND direction = 'out' AND kind <> 'askage' AND status <> 'stopped' AND status <> 'held' AND id > ? AND at <= ? AND json_extract(extra, '$.auto') IS NULL",
        id,
        asked.event,
        at,
      )
    )
      return false
    const young = under18In(text)
    if (young === null) return false
    this.db.run('UPDATE students SET under18 = ?, age_known = 1 WHERE id = ?', young ? 1 : 0, id)
    this.db.run("UPDATE events SET extra = json_set(extra, '$.age', 1) WHERE id = ?", eventId)
    this.addEvent({
      studentId: id,
      at: at + 1,
      channel: 'office',
      direction: 'office',
      kind: 'edit',
      body: young ? 'Said to be under 18' : 'Said to be 18 or older',
    })
    this.log.write(this.now(), { address: 'gateway' }, 'age noted', young ? 'under 18' : '18 or older', id)
    return true
  }
  /** The last question about the age that really went out, in the last week. */
  private ageAsked(id: number): { at: number; channel: Channel; event: number } | null {
    return (
      this.db.get<{ at: number; channel: Channel; event: number }>(
        "SELECT at, channel, id AS event FROM events WHERE student_id = ? AND kind = 'askage' AND status IN ('sent','delivered','read') AND at > ? ORDER BY id DESC LIMIT 1",
        id,
        this.now() - 7 * day,
      ) ?? null
    )
  }
  /** Asks the student for the age, in fixed words, on the channel where they write. At most once a day. */
  askAge(v: Visitor, id: number) {
    const s = this.student(v, id),
      now = this.now()
    if (s.age_known) throw new Refused(400, 'age', 'The age is known already.')
    if (s.stage === 'Closed') throw new Refused(400, 'age', 'This file is closed.')
    if (
      this.db.get(
        "SELECT 1 FROM events WHERE student_id = ? AND kind = 'askage' AND status NOT IN ('stopped','failed') AND at > ?",
        id,
        now - day,
      )
    )
      throw new Refused(429, 'once', 'This was asked today already.')
    const said = new Map(
      this.db
        .all("SELECT channel, allowed, at FROM consents WHERE student_id = ? AND whose = 'student'", id)
        .map((c) => [c.channel, this.stands({ allowed: c.allowed, at: c.at }) ? 1 : 0]),
    )
    // Where only registered SMS texts arrive, this question can't go by SMS.
    const channel = [s.last_channel as Channel, ...writable].find(
      (c) =>
        writable.includes(c) &&
        said.get(c) === 1 &&
        !(c === 'sms' && this.settings.smsTexts) &&
        this.contactValue(id, contactFor[c]),
    )
    if (!channel) throw new Refused(403, 'consent', 'There is no channel for asking. The student has to write first.')
    const first = this.name(s).split(' ')[0]!,
      text = askAgeText(first === 'New' ? '' : first, this.settings.college, s.language === 'Hindi'),
      eventId = this.addEvent({
        studentId: id,
        at: now,
        channel,
        direction: 'out',
        kind: 'askage',
        personId: v.person.id,
        body: text,
      })
    this.log.write(now, who(v), 'asked for the age', channelNames[channel], id)
    this.queue(eventId, channel, id, text)
    return { channel }
  }
  /** A no holds for every file that has the same phone, address or chat. */
  private saysNo(id: number, channel: Channel, whose: string, at: number, how: string, event?: number) {
    const ids = new Set([id])
    for (const c of this.db.all(
      'SELECT print FROM contacts WHERE student_id = ? AND kind = ? AND whose = ? AND wrong_at IS NULL',
      id,
      contactFor[channel],
      whose,
    ))
      for (const h of this.holders(c.print)) if (h.whose === whose) ids.add(h.student_id)
    for (const x of ids) this.setConsent(x, channel, whose, 0, at, how, { event })
  }
  /** A new file with a phone that has said no elsewhere begins with that no. */
  private keepRefusals(id: number) {
    for (const c of this.db.all('SELECT print, kind, whose FROM contacts WHERE student_id = ?', id))
      for (const h of this.holders(c.print))
        if (h.student_id !== id && h.whose === c.whose)
          for (const n of this.db.all(
            "SELECT channel, at, how FROM consents WHERE student_id = ? AND whose = ? AND allowed <> 1 AND how LIKE 'Wrote %'",
            h.student_id,
            h.whose,
          ))
            if (contactFor[n.channel as Channel] === c.kind)
              this.setConsent(id, n.channel, c.whose, 0, n.at, n.how, { anyway: true })
  }
  /** They wrote it themselves, so nobody has to pass it on. */
  private askData(id: number, kind: string, at: number) {
    if (this.db.get('SELECT 1 FROM privacy_requests WHERE student_id = ? AND kind = ? AND done_at IS NULL', id, kind))
      return
    this.db.run(
      'INSERT INTO privacy_requests (student_id, kind, asked_at, due_at) VALUES (?,?,?,?)',
      id,
      kind,
      at,
      at + 90 * day,
    )
    this.log.write(this.now(), { address: 'gateway' }, 'privacy request', `${kind}, asked by the student`, id)
  }
  /** What a student said to a person: on the phone, at the desk, or in a message that rules can't judge. Under whose name stands in the timeline. */
  permit(v: Visitor, id: number, channel: Channel, how: 'phone' | 'desk' | 'question') {
    const s = this.student(v, id),
      now = this.now(),
      c = this.db.get<{ allowed: number; at: number; how: string }>(
        "SELECT * FROM consents WHERE student_id = ? AND channel = ? AND whose = 'student'",
        id,
        channel,
      )
    if (!channels.includes(channel) || !['phone', 'desk', 'question'].includes(how))
      throw new Refused(400, 'channel', 'Choose a channel and how they said it.')
    if (s.under18 && !s.parent_ok_at) throw new Refused(403, 'consent', 'A parent has to agree first.')
    const stopped = c?.allowed === 0 && /^Wrote /.test(c.how)
    if (how === 'question') {
      // One day for the answer, and nothing else.
      if (
        !stopped ||
        !this.db.get(
          "SELECT 1 FROM events WHERE student_id = ? AND channel = ? AND direction = 'in' AND at >= ? AND json_extract(extra, '$.afterStop') = 1",
          id,
          channel,
          c!.at,
        )
      )
        throw new Refused(400, 'consent', 'They have not written there since.')
      this.setConsent(id, channel, 'student', 2, now, `Wrote again after STOP. ${v.person.name} answers`)
    } else {
      // After a written no, one person's word is not enough to undo it.
      if (stopped && v.person.role === 'counsellor')
        throw new Refused(403, 'consent', 'They wrote STOP. Only their own words or your team lead can change that.')
      this.setConsent(
        id,
        channel,
        'student',
        1,
        now,
        `Said so ${how === 'phone' ? 'on the phone' : 'at the desk'}, wrote ${v.person.name}`,
      )
    }
    this.addEvent({
      studentId: id,
      at: now,
      channel: 'office',
      direction: 'office',
      kind: 'consent',
      personId: v.person.id,
      body:
        how === 'question'
          ? `Answers on ${channelNames[channel]} for one day, because they wrote again`
          : `Agreed to ${channelNames[channel]} ${how === 'phone' ? 'on the phone' : 'at the desk'}`,
    })
    this.log.write(now, who(v), 'wrote down consent', `${channelNames[channel]}, ${how}`, id)
  }
  /** Rule 10: a "yes" from a phone is not enough. Somebody checks that this is an adult and the parent. Nothing of the ID is kept. */
  checkParent(v: Visitor, id: number, how: string) {
    const s = this.student(v, id)
    if (!s.under18 || s.parent_ok_at) throw new Refused(400, 'parent', 'No parent has to agree here.')
    if (!(parentChecks as readonly string[]).includes(how))
      throw new Refused(400, 'how', 'Choose how you checked who the parent is.')
    if (!s.parent_said_at && how !== parentChecks[0])
      throw new Refused(400, 'parent', 'The parent has to say yes first.')
    const now = this.now()
    this.db.run(
      'UPDATE students SET parent_said_at = coalesce(parent_said_at, ?), parent_ok_at = ?, parent_checked = ? WHERE id = ?',
      now,
      now,
      how,
      id,
    )
    this.addEvent({
      studentId: id,
      at: now,
      channel: 'office',
      direction: 'office',
      kind: 'consent',
      personId: v.person.id,
      body: `The parent agreed and was checked: ${how}. You can write to the student now.`,
    })
    this.log.write(now, who(v), 'checked parent', how, id)
  }
  /** Forms cost nothing to send. When very many arrive at once, they wait for a person instead of filling every counsellor's list. */
  private giveNew(id: number, e: Envelope, at: number) {
    if (
      e.kind === 'form' &&
      this.db.get("SELECT count(*) AS n FROM events WHERE kind = 'form' AND at > ?", at - 10 * minute)!.n > 60
    ) {
      this.db.run("UPDATE students SET given_why = 'Too many forms at once. Please look first' WHERE id = ?", id)
      if (
        !this.db.get(
          "SELECT 1 FROM log WHERE action = 'alarm' AND detail = 'Very many forms at once' AND at > ?",
          at - 10 * minute,
        )
      )
        this.log.write(this.now(), { address: 'gateway' }, 'alarm', 'Very many forms at once')
      return
    }
    this.give(id, at)
  }
  /** Students whom nobody had room for get somebody as soon as there is room. */
  giveWaiting() {
    for (const s of this.db.all(
      "SELECT id FROM students WHERE owner_id IS NULL AND given_why = 'Nobody has room' AND stage NOT IN ('Enrolled','Closed') AND erased_at IS NULL ORDER BY created_at LIMIT 50",
    ))
      if (!this.give(s.id)) return
  }
  /** Who would get this student, and why? Nothing is changed, so a team lead can see it before it happens. */
  /** `slots`: hours that were promised to somebody a moment ago, in a preview that isn't saved yet. */
  pickFor(
    id: number,
    all: ReturnType<typeof loads>,
    moved = new Map<number, number>(),
    slots = new Map<number, number[]>(),
  ) {
    const s = this.db.get('SELECT language, course, next_at, next_kind FROM students WHERE id = ?', id)!,
      at = s.next_kind && s.next_at > this.now() ? (s.next_at as number) : 0,
      // Who has an appointment goes to somebody who has that hour free. If nobody has, the clash stands in the reason.
      free = at
        ? all.filter(
            (p) =>
              !taken(this, p.id, at, id) &&
              !(slots.get(p.id) ?? []).some((x) => Math.abs(x - at) < this.settings.callMinutes * minute),
          )
        : all,
      people = free.some((p) => p.present && p.open < p.capacity) ? free : all,
      busy = at && people !== free,
      // A family gets one counsellor, who then knows who writes from the shared phone.
      kin = this.db.get(
        "SELECT o.owner_id AS id, o.id AS student FROM contacts c JOIN contacts d ON d.print = c.print AND d.student_id <> c.student_id AND d.wrong_at IS NULL JOIN students o ON o.id = d.student_id WHERE c.student_id = ? AND c.kind <> 'chat' AND o.owner_id IS NOT NULL AND o.erased_at IS NULL ORDER BY o.last_at DESC LIMIT 1",
        id,
      ),
      same = kin && people.find((p) => p.id === (moved.get(kin.student) ?? kin.id) && p.present && p.open < p.capacity)
    const pick = same
      ? { person: same, why: 'looks after someone with the same phone' }
      : choose(people, { language: s.language, course: s.course })
    return pick && busy ? { ...pick, why: `${pick.why}, but has another appointment at that time` } : pick
  }
  /** Finds a counsellor for a new student and writes down why. */
  give(id: number, at = this.now(), teamId: number | null = null, how: Given = 'rule') {
    const pick = this.pickFor(id, loads(this.db, teamId, this.now()))
    if (!pick && teamId) return null
    if (!pick) {
      this.db.run("UPDATE students SET owner_id = NULL, team_id = NULL, given_why = 'Nobody has room' WHERE id = ?", id)
      return null
    }
    this.assign(id, pick.person.id, pick.why, at, null, how)
    return pick
  }
  assign(id: number, personId: number, why: string, at: number, by: Visitor | null, how: Given = by ? 'hand' : 'rule') {
    const p = this.person(personId)!
    this.db.run('UPDATE students SET owner_id = ?, team_id = ?, given_why = ? WHERE id = ?', p.id, p.team_id, why, id)
    this.addEvent({
      studentId: id,
      at,
      channel: 'office',
      direction: 'office',
      kind: 'given',
      personId: by?.person.id ?? null,
      body: `Given to ${p.name}: ${why}`,
      extra: { how, to: p.id },
    })
    this.log.write(this.now(), by ? who(by) : { address: 'gateway' }, 'student given', `${p.name}: ${why}`, id)
    this.showStanding(id)
  }

  // ─── What a person does with a student ────────────────────────────────────────────────────────

  /** One damaged entry must not keep a whole file or list from opening. */
  private readable(locked: string, place: string, otherwise = 'This entry is damaged and can’t be read.') {
    try {
      return this.keys.unlock(locked, place)
    } catch {
      return otherwise
    }
  }
  name(row: any): string {
    return this.readable(row.name_enc, `name:${row.id}`, 'Damaged entry')
  }
  brief(row: any) {
    return {
      id: row.id,
      ref: row.ref,
      name: this.name(row),
      course: row.course,
      city: row.city,
      language: row.language,
      source: row.source,
      stage: row.stage,
      ownerId: row.owner_id,
      teamId: row.team_id,
      waitingSince: row.waiting_since,
      lastAt: row.last_at,
      lastChannel: row.last_channel,
      createdAt: row.created_at,
      nextStep: this.readable(row.next_step_enc, `next:${row.id}`),
      nextAt: row.next_at,
      topic: row.topic,
      needsParent: Boolean(row.under18 && !row.parent_ok_at),
    }
  }
  /** So many different files in an hour, and no more. Comparing two files or reading further back counts like opening them. */
  private mayOpen(v: Visitor, ...ids: number[]) {
    const now = this.now(),
      opened = this.db.all(
        "SELECT DISTINCT student_id AS id FROM log WHERE person_id = ? AND action IN ('opened student','compared files','read earlier') AND at > ?",
        v.person.id,
        now - hour,
      ),
      limit = this.settings.opensPerHour[v.person.role]
    const fresh = ids.filter((id) => !opened.some((o) => o.id === id))
    if (fresh.length && opened.length + fresh.length > limit) {
      this.log.write(now, who(v), 'alarm', `Tried to open more than ${limit} students in an hour`, fresh.at(-1))
      throw new Refused(
        429,
        'limit',
        `You have opened ${limit} students in the last hour. Ask your team lead if you need more.`,
      )
    }
  }
  /** `view` names one look at a file. The page refreshes itself while somebody reads, and that is the same look for a quarter of an hour at most. */
  open(v: Visitor, id: number, view = '') {
    const s = this.student(v, id),
      now = this.now()
    this.mayOpen(v, id)
    const look = view && `${v.person.id}.${v.deviceId}.${id}.${view.slice(0, 40)}`
    if (!look || now - (this.looks.get(look) ?? 0) > 15 * minute) {
      this.log.write(now, who(v), 'opened student', `Screen ${this.screenCode(v)}`, id)
      if (look) {
        if (this.looks.size > 5000) for (const [k, at] of this.looks) if (now - at > 15 * minute) this.looks.delete(k)
        this.looks.set(look, now)
      }
    }
    const asked = s.age_known ? null : this.ageAsked(id)
    const contacts = this.db
      .all('SELECT * FROM contacts WHERE student_id = ? ORDER BY whose DESC, id', id)
      .map((c) => ({
        id: c.id,
        kind: c.kind,
        whose: c.whose,
        checked: Boolean(c.checked),
        proven: Boolean(c.proven),
        wrong: Boolean(c.wrong_at),
        shown: mask(c.kind, this.keys.unlock(c.value_enc, `contact:${id}`)),
      }))
    const consents = Object.fromEntries(
      this.db
        .all("SELECT * FROM consents WHERE student_id = ? AND whose = 'student'", id)
        .map((c) => [c.channel, { allowed: this.stands({ allowed: c.allowed, at: c.at }), at: c.at, how: c.how }]),
    )
    const names = new Map(this.db.all('SELECT id, name FROM people').map((p) => [p.id, p.name]))
    const events = this.eventsOf(id, names)
    const questions = openOnes(
        this,
        id,
        (e) => this.readable(e.body_enc, `event:${id}`),
        (text) => this.reader.where(text),
      ),
      family = this.family(s, v),
      twins = this.twins(s, v)
    // Whoever is named beside this file was seen too.
    const beside = [...twins, ...family.filter((f) => f.mine)].map((x) => x.id)
    if (beside.length) this.noteList(v, `Beside ${s.ref}`, beside)
    const found = this.db.all(
      'SELECT id, event_id, kind FROM found_contacts WHERE student_id = ? AND saved_at IS NULL',
      id,
    )
    return {
      ...this.brief(s),
      owner: s.owner_id ? names.get(s.owner_id) : null,
      givenWhy: s.given_why,
      closedReason: s.closed_reason,
      ageKnown: Boolean(s.age_known),
      ageAsked: asked && asked.at > now - day ? { at: asked.at, channel: channelNames[asked.channel] } : null,
      ageAskedBefore: asked ? asked.at : null,
      under18: Boolean(s.under18),
      parentWays: this.parentWays(s),
      parentOkAt: s.parent_ok_at,
      parentSaidAt: s.parent_said_at,
      parentChecked: s.parent_checked,
      contacts,
      consents,
      events,
      more: this.hasMore(id, events[0]),
      found,
      ways: this.ways(s, contacts, consents),
      short: shorten(
        { created_at: s.created_at, stage: s.stage },
        events,
        this.db.all('SELECT kind FROM papers WHERE student_id = ?', id).map((p) => p.kind),
        questions,
        this.db.all('SELECT DISTINCT topic FROM questions WHERE student_id = ?', id).map((q) => q.topic),
      ),
      // Whoever has never written to this student is new to the case.
      newHere: !this.db.get(
        "SELECT 1 FROM events WHERE student_id = ? AND person_id = ? AND direction = 'out'",
        id,
        v.person.id,
      ),
      // Something was promised or asked for a certain time, and nobody has planned it yet.
      offer: this.offer(s, events),
      quiet: isQuiet(s, now) && isAdult(s),
      // The same reason that stands in the list.
      why: whyNow(this, s),
      // null: this office applies nowhere else, and the file shows nothing of it.
      applications: this.settings.universities ? applicationsOf(this, v, id) : null,
      // When somebody usually writes is a study of their habits, so it is made for adults only.
      usual: !isAdult(s)
        ? null
        : usualHours(events.filter((e) => e.direction === 'in' && e.kind !== 'visit').map((e) => e.at)),
      suggestions: this.suggestAll(s, events, questions),
      // Whoever has an answer in the box sees when the office changes it.
      marks: Object.fromEntries(topics.map((t) => [t.key, this.markOf(t.key)])),
      answers: this.answersFor(s, events.filter((e) => e.direction === 'in').at(-1)?.text ?? '', questions),
      smsTexts: this.smsFor(s),
      sheets: this.sheets().map((f) => ({ id: f.id, name: f.name })),
      photos: this.db
        .all('SELECT id, event_id, at, type FROM files WHERE student_id = ? ORDER BY id', id)
        .map((f) => ({ id: f.id, eventId: f.event_id, at: f.at, voice: f.type.startsWith('audio/') })),
      papers: this.paperStates(id).map((p) => ({ ...p, by: p.by ? names.get(p.by) : null })),
      questions,
      // Which messages have had their answer, so that the timeline can say so.
      settled: this.db
        .all(
          'SELECT DISTINCT event_id AS id FROM questions WHERE student_id = ? AND done_at IS NOT NULL AND event_id NOT IN (SELECT event_id FROM questions WHERE student_id = ? AND done_at IS NULL)',
          id,
          id,
        )
        .map((q) => q.id as number),
      fees: this.fees(),
      clash:
        s.next_kind && s.next_at > now && (taken(this, s.owner_id, s.next_at, id) || !fits(this, s.next_at))
          ? {
              at: s.next_at as number,
              free: nearest(this, s.owner_id, s.next_at, id),
              // A holiday that was entered after it was agreed. It stands until the family has another time.
              closed: !fits(this, s.next_at),
              off: isOff(this, s.owner_id, s.next_at),
            }
          : null,
      family,
      twins,
    }
  }
  /** Two hundred entries at once, the newest or those before a certain one. */
  private eventsOf(id: number, names: Map<any, any>, before?: { at: number; id: number }) {
    return this.db
      .all(
        // An office that applies nowhere else reads nothing about it, also when it was switched on before.
        `SELECT * FROM events WHERE student_id = ? ${this.settings.universities ? '' : "AND kind <> 'application'"} ${before ? 'AND (at < ? OR (at = ? AND id < ?))' : ''} ORDER BY at DESC, id DESC LIMIT 200`,
        id,
        ...(before ? [before.at, before.at, before.id] : []),
      )
      .reverse()
      .map((e) => {
        const box =
          ['held', 'stopped', 'failed'].includes(e.status) &&
          this.db.get('SELECT next_try, problem FROM outbox WHERE event_id = ?', e.id)
        return {
          id: e.id,
          at: e.at,
          channel: e.channel,
          direction: e.direction,
          kind: e.kind,
          person: e.person_id ? names.get(e.person_id) : null,
          text: this.readable(e.body_enc, `event:${id}`),
          extra: JSON.parse(e.extra),
          goesAt: e.status === 'held' && box ? (box.next_try as number) : null,
          // Only the office's own words. What a provider said is for the manager.
          problem: box && (e.status === 'stopped' || box.problem === unknownDelivery) ? (box.problem as string) : null,
          ...(box && e.status === 'failed' && box.problem === unknownDelivery ? { unsure: true } : {}),
          status: e.status,
        }
      })
  }
  /** What was said before the part that a file shows. Reading on is a look of its own. */
  earlier(v: Visitor, id: number, before: number) {
    this.student(v, id)
    const e = this.db.get('SELECT at, id FROM events WHERE id = ? AND student_id = ?', before, id)
    if (!e) throw new Refused(404, 'message', 'This message was not found.')
    this.mayOpen(v, id)
    const names = new Map(this.db.all('SELECT id, name FROM people').map((p) => [p.id, p.name])),
      events = this.eventsOf(id, names, { at: e.at, id: e.id })
    this.log.write(this.now(), who(v), 'read earlier', `${events.length} entries`, id)
    return { events, more: this.hasMore(id, events[0]) }
  }
  private hasMore = (id: number, first?: { at: number; id: number }) =>
    Boolean(
      first &&
      this.db.get(
        'SELECT 1 FROM events WHERE student_id = ? AND (at < ? OR (at = ? AND id < ?)) LIMIT 1',
        id,
        first.at,
        first.at,
        first.id,
      ),
    )
  /** The best answer to their last words, without opening the whole file. The practice office is built with it. */
  firstAnswer(v: Visitor, id: number): string | undefined {
    const s = this.student(v, id),
      last = this.db.get(
        "SELECT * FROM events WHERE student_id = ? AND direction <> 'office' AND kind IN ('message','form','askparent') ORDER BY at DESC, id DESC LIMIT 1",
        id,
      )
    this.log.write(this.now(), who(v), 'opened student', `Screen ${this.screenCode(v)}`, id)
    if (!last || last.direction !== 'in') return
    return this.suggest(s, [
      {
        direction: 'in',
        text: this.readable(last.body_enc, `event:${id}`),
        kind: last.kind,
        extra: JSON.parse(last.extra),
        channel: last.channel,
      },
    ])[0]?.text
  }
  private offer(
    s: any,
    events: { id: number; at: number; direction: string; kind: string; text: string; extra: any; status: string }[],
  ) {
    if (['Closed', 'Enrolled'].includes(s.stage)) return null
    const around = (at: number, kind: Plan['what']) => {
      const appointment = kind === 'call' || kind === 'visit'
      return {
        busy: appointment && taken(this, s.owner_id, at, s.id),
        closed: appointment && !fits(this, at),
        free: appointment ? nearest(this, s.owner_id, at, s.id) : [],
      }
    }
    // Another time was proposed. It stays here until somebody settles it, however much is written in between.
    const p = this.db.get('SELECT * FROM proposals WHERE student_id = ?', s.id)
    if (p && p.at > this.now())
      return {
        what: p.kind as Plan['what'],
        at: p.wish as number,
        said: '',
        event: (p.event_id as number) ?? 0,
        ours: false,
        proposed: { at: p.at as number, state: this.offerState(p) },
        ...around(p.at, p.kind),
      }
    // Only the last word of each side counts, and only while it is fresh. A plan that was made after it settles it.
    const planned = events.filter((e) => e.extra.planned).at(-1)?.id ?? 0
    for (const e of events
      .filter((x) => x.direction !== 'office')
      .reverse()
      .slice(0, 3)) {
      if (e.id <= planned || !['message', 'form'].includes(e.kind) || !e.text || e.at < this.now() - 2 * day)
        return null
      if (e.extra.auto !== undefined || e.extra.many || e.extra.parent || e.status === 'stopped') continue
      const ours = e.direction === 'out',
        plan = planIn(e.text, ours, e.at, this.settings.hours)
      if (!plan || plan.at < this.now()) continue
      if (s.next_at && Math.abs(s.next_at - plan.at) < 3 * hour) return null
      return { ...plan, event: e.id, ours, proposed: null, ...around(plan.at, plan.what) }
    }
    return null
  }
  /**
   * How far an offered time is. A yes counts only as an answer to this very offer: it has gone out, and the reply came later, from the same person on the same channel.
   * The last clear word wins, so "Actually I can't" takes a yes back. Whatever isn't clear is for a person to read.
   */
  offerState(p: any): 'draft' | 'going' | 'offered' | 'agreed' | 'declined' | 'check' | 'lapsed' {
    const out = p.out_event && this.db.get('SELECT * FROM events WHERE id = ?', p.out_event)
    if (!out || ['stopped', 'failed'].includes(out.status))
      return !out && p.made_at < this.now() - draftFor ? 'lapsed' : 'draft'
    if (!['sent', 'delivered', 'read'].includes(out.status)) return 'going'
    const toParent = Boolean(JSON.parse(out.extra).parent),
      // Written in the evening and sent in the morning: what the student wrote in between is no answer to it.
      sent = (this.db.get('SELECT sent_at FROM outbox WHERE event_id = ?', out.id)?.sent_at ?? out.at) as number
    /** "Yes" answers whatever was asked last. After another message of ours, only the time itself is clear. */
    const askedSince = (at: number) =>
      this.db
        .all(
          "SELECT extra FROM events WHERE student_id = ? AND direction = 'out' AND kind = 'message' AND id > ? AND at <= ? AND status IN ('sent','delivered','read') AND json_extract(extra, '$.auto') IS NULL",
          p.student_id,
          out.id,
          at,
        )
        .some((x) => Boolean(JSON.parse(x.extra).parent) === toParent)
    let state: 'offered' | 'agreed' | 'declined' | 'check' = 'offered'
    for (const e of this.db.all(
      "SELECT * FROM events WHERE student_id = ? AND id > ? AND direction = 'in' AND kind IN ('message','form') ORDER BY at, id",
      p.student_id,
      out.id,
    )) {
      const extra = JSON.parse(e.extra)
      if (Boolean(extra.parent) !== toParent || extra.claims || e.at < sent) continue
      const whole = this.readable(e.body_enc, `event:${p.student_id}`, ''),
        text = whole.replace(noTrouble, '')
      if (laterWords.test(text)) state = 'check'
      else if (noWords.test(text)) state = 'declined'
      // Nothing but "No problem" is a yes. A photo without any words is none.
      else if (whole.trim() && !text.trim()) state = e.channel === out.channel && !askedSince(e.at) ? 'agreed' : 'check'
      else if (yesWords.test(text) || fineWords.test(text)) {
        const same = sameTime(text, p.at)
        state =
          e.channel === out.channel && same !== false && !otherDay(text, p.at, e.at) && (same || !askedSince(e.at))
            ? 'agreed'
            : 'check'
      }
      // Another time in the reply is another wish.
      else if (whenIn(text, e.at)) state = 'check'
    }
    return state === 'offered' && out.at < this.now() - heldFor ? 'lapsed' : state
  }
  /** Asks the student whether another time suits them. While the question is written, the time is kept free for ten minutes, and for a day once it went out. An appointment it becomes only with their yes. */
  propose(v: Visitor, id: number, eventId: number, at: number) {
    const s = this.student(v, id),
      e = eventId
        ? this.db.get("SELECT * FROM events WHERE id = ? AND student_id = ? AND direction = 'in'", eventId, id)
        : null,
      plan = e && planIn(this.readable(e.body_enc, `event:${id}`, ''), false, e.at, this.settings.hours),
      old = this.db.get('SELECT * FROM proposals WHERE student_id = ?', id),
      wish = plan
        ? { kind: plan.what as string, at: plan.at }
        : old
          ? { kind: old.kind, at: old.wish }
          : { kind: s.next_kind, at: s.next_at }
    if (!['call', 'visit'].includes(wish.kind) || !wish.at)
      throw new Refused(404, 'plan', 'There is nothing to plan any more.')
    return together(this.db, () => {
      this.mustBeFree(s, at)
      this.dropOffer(id, 'Another time was chosen before it went out')
      this.db.run(
        'INSERT INTO proposals (student_id, event_id, kind, wish, at, made_at) VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET event_id = excluded.event_id, kind = excluded.kind, wish = excluded.wish, at = excluded.at, made_at = excluded.made_at, out_event = NULL, freed = 0',
        id,
        eventId || old?.event_id || null,
        wish.kind,
        wish.at,
        at,
        this.now(),
      )
      this.log.write(this.now(), who(v), 'proposed time', clockIn(at, false), id)
      const first = this.name(s).split(' ')[0]!,
        hindi = s.language === 'Hindi'
      return { text: askForTime(first === 'New' ? '' : first, at, hindi) }
    })
  }
  /** An offer that still waits for its hour goes nowhere once it is settled or replaced. */
  private dropOffer(id: number, why: string) {
    for (const r of this.waitingToGo(id))
      if (JSON.parse(this.db.get('SELECT extra FROM events WHERE id = ?', r.event_id)!.extra).offer) this.stop(r, why)
  }
  /** Looked at once more at the moment it is saved. Two people can press the same button. */
  private mustBeFree(s: any, at: number) {
    if (!(at > this.now())) throw new Refused(400, 'past', 'This time has passed.')
    if (isOff(this, s.owner_id, at))
      throw new Refused(409, 'off', `${this.person(s.owner_id)!.name} has a day off then. Please choose another time.`)
    if (taken(this, s.owner_id, at, s.id))
      throw new Refused(409, 'busy', 'This time was just taken by somebody else. Please choose another.')
    if (!fits(this, at)) throw new Refused(409, 'closed', 'The office is closed then. Please choose another time.')
  }
  /**
   * Takes the offer into the plan, or puts it aside for good. The time is read again here; the screen only says yes or no.
   * `agreed`: the student said yes to the time that was proposed, in a reply that the office can read, or on the phone. `at`: the time that stood on the screen.
   */
  settlePlan(v: Visitor, id: number, eventId: number, take: boolean, agreed?: { how: 'reply' | 'call'; at?: number }) {
    const s = this.student(v, id),
      p = this.db.get('SELECT * FROM proposals WHERE student_id = ?', id),
      e = eventId
        ? this.db.get(
            "SELECT * FROM events WHERE id = ? AND student_id = ? AND kind IN ('message','form')",
            eventId,
            id,
          )
        : null,
      read =
        e && planIn(this.readable(e.body_enc, `event:${id}`, ''), e.direction === 'out', e.at, this.settings.hours),
      plan = agreed && p ? { what: p.kind as Plan['what'], at: p.at as number } : read
    if (agreed && !p) throw new Refused(404, 'plan', 'There is nothing to plan any more.')
    if (!plan && !p) throw new Refused(404, 'plan', 'There is nothing to plan any more.')
    if (agreed && p) {
      if (agreed.at !== undefined && agreed.at !== p.at)
        throw new Refused(409, 'newer', 'Another time has been offered meanwhile. Please look again.')
      if (agreed.how === 'reply' && this.offerState(p) !== 'agreed')
        throw new Refused(409, 'check', 'There is no clear yes to this time. Please read the latest reply.')
    }
    // An old window puts aside only what it shows, not what was offered since.
    if (!take && p && eventId && p.event_id && p.event_id !== eventId)
      throw new Refused(409, 'newer', 'Another time has been offered meanwhile. Please look again.')
    together(this.db, () => {
      if (take && plan) {
        const appointment = plan.what === 'call' || plan.what === 'visit'
        if (appointment) this.mustBeFree(s, plan.at)
        // A yes on the phone leaves no message, so who heard it is written down.
        if (agreed?.how === 'call')
          this.addEvent({
            studentId: id,
            at: this.now(),
            channel: 'office',
            direction: 'office',
            kind: 'plan',
            personId: v.person.id,
            body: `Agreed on the phone: ${clockIn(plan.at, false)}`,
          })
        const first = this.name(s).split(' ')[0]!,
          name = first === 'New' ? 'the student' : first
        this.next(
          v,
          id,
          {
            call: `Call ${name}`,
            visit: `${name} comes to the campus`,
            send: `Send ${name} what you promised`,
            find: `Find it out for ${name}`,
            write: `Write to ${name}`,
          }[plan.what],
          plan.at,
          appointment ? (plan.what as 'call' | 'visit') : null,
        )
      }
      if (e)
        this.db.run(
          "UPDATE events SET extra = json_set(extra, '$.planned', ?) WHERE id = ?",
          take ? 'yes' : 'no',
          eventId,
        )
      this.dropOffer(id, 'It was settled before it went out')
      this.db.run('DELETE FROM proposals WHERE student_id = ?', id)
    })
  }
  private waysNow(s: any) {
    const contacts = this.db.all(
      'SELECT kind, whose, checked, wrong_at AS wrong FROM contacts WHERE student_id = ?',
      s.id,
    ) as {
      kind: string
      whose: string
      checked: number
      wrong: number | null
    }[]
    const consents = Object.fromEntries(
      this.db
        .all("SELECT channel, allowed, at FROM consents WHERE student_id = ? AND whose = 'student'", s.id)
        .map((c) => [c.channel, { allowed: this.stands({ allowed: c.allowed, at: c.at }) }]),
    )
    return this.ways(s, contacts, consents)
  }
  /** Only what can be done, and nothing about the person. The practice office is built with it. */
  facts(id: number) {
    const s = this.db.get('SELECT * FROM students WHERE id = ?', id)!
    return {
      ways: this.waysNow(s),
      ageKnown: Boolean(s.age_known),
      needsParent: Boolean(s.under18 && !s.parent_ok_at),
      hasParent: Boolean(this.db.get("SELECT 1 FROM contacts WHERE student_id = ? AND whose = 'parent'", id)),
    }
  }
  /** Which channels can be used now, and if not, why. */
  private ways(
    s: any,
    contacts: { kind: string; whose: string; checked: boolean | number; wrong?: unknown }[],
    consents: Record<string, { allowed: boolean }>,
  ) {
    return channels
      .filter((c) => c !== 'walkin')
      .map((channel) => {
        const had = contacts.filter((c) => c.kind === contactFor[channel] && c.whose === 'student'),
          own = had.filter((c) => !c.wrong),
          reach = own.length > 0,
          // A call is how a number gets checked, so it is always possible.
          checked = channel === 'call' || own.some((c) => c.checked)
        const why = s.erased_at
          ? 'The student asked to be deleted'
          : s.under18 && !s.parent_ok_at
            ? 'A parent has to agree first'
            : !reach && channel !== 'video'
              ? had.length
                ? 'The number was wrong'
                : `No ${contactFor[channel] === 'phone' ? 'phone number' : contactFor[channel] === 'email' ? 'email address' : 'open web chat'}`
              : reach && !checked
                ? 'Check first that it is them'
                : consents[channel]?.allowed === false
                  ? `Said no to ${channelNames[channel]}`
                  : !consents[channel] && !['call', 'video'].includes(channel)
                    ? `Hasn't agreed to ${channelNames[channel]}`
                    : ''
        return { channel, name: channelNames[channel], ok: !why, why, price: this.settings.prices[channel] }
      })
  }
  /** A parent can be answered where they wrote to us, also before they agree to anything else. */
  private parentWays(s: any) {
    if (
      s.erased_at ||
      !this.db.get(
        "SELECT 1 FROM contacts WHERE student_id = ? AND whose = 'parent' AND kind = 'phone' AND wrong_at IS NULL",
        s.id,
      )
    )
      return []
    const said = new Map(
      this.db
        .all("SELECT channel, allowed, at FROM consents WHERE student_id = ? AND whose = 'parent'", s.id)
        .map((c) => [c.channel, this.stands({ allowed: c.allowed, at: c.at }) ? 1 : 0]),
    )
    return (['whatsapp', 'sms'] as Channel[]).map((channel) => ({
      channel,
      name: channelNames[channel],
      ok: said.get(channel) === 1,
      why:
        said.get(channel) === 0
          ? 'The parent wrote STOP'
          : said.has(channel)
            ? ''
            : "The parent hasn't written here yet",
      price: this.settings.prices[channel],
    }))
  }
  private twins(s: any, v: Visitor) {
    const scope = this.scope(v.person)
    const name = this.name(s).toLowerCase()
    if (name.startsWith('new student')) return []
    return (
      this.db
        .all(
          `SELECT * FROM students s WHERE ${scope.where} AND s.id <> ? AND s.erased_at IS NULL AND s.course = ? AND s.city = ? LIMIT 50`,
          ...scope.values,
          s.id,
          s.course,
          s.city,
        )
        .filter((o) => this.name(o).toLowerCase() === name)
        // Only what the question needs: who it could be.
        .map((o) => ({ id: o.id as number, ref: o.ref as string, name: this.name(o) }))
    )
  }
  /** An answer for each open question, the oldest first, and then for whatever else the last message says. */
  private suggestAll(s: any, events: Parameters<Office['suggest']>[1], questions: Question[]) {
    const now = this.suggest(s, events)
    const topicsOpen = new Set(questions.map((q) => q.topic))
    // One question, and the last words are about it: then what they say counts. A photo or "ok" after it hides no answer.
    if (
      s.stage === 'Closed' ||
      !topicsOpen.size ||
      (topicsOpen.size === 1 && !byCourse.has(questions[0]!.topic) && now.some((x) => topicsOpen.has(x.topic)))
    )
      return now
    const out: typeof now = []
    for (const topic of topicsOpen) {
      const of = questions.filter((q) => q.topic === topic),
        a = this.approved(s, of.at(-1)!.text, byCourse.has(topic) ? of.map((q) => q.subject) : undefined).find(
          (x) => x.topic === topic,
        )
      if (a) out.push({ ...a, sure: 100 })
    }
    const seen = new Set(out.map((x) => x.topic))
    // A second guess about the last message is worth less than a question that was really asked.
    return [...out, ...now.filter((x) => x.topic === 'callme' && !seen.has(x.topic))]
  }
  /** The approved figures that a cost is worked out from. */
  fees(): Prices {
    const { feeYear, feesUntil, room, courses } = this.settings
    return { year: feeYear, until: feesUntil, room, courses: courses.map(({ name, fee }) => ({ name, fee })) }
  }
  private suggest(s: any, events: { direction: string; text: string; kind: string; extra: any; channel: string }[]) {
    if (s.stage === 'Closed') return []
    // The last thing they wrote, unless somebody has written back since. A call in between changes nothing.
    // Went quiet: pick up the thread where it was left, instead of "just checking in".
    if (isQuiet(s, this.now()) && isAdult(s)) {
      const first = this.name(s).split(' ')[0]!
      return [
        {
          topic: 'again',
          name: 'Pick up the thread',
          text: threadAgain(first === 'New' ? '' : first, s.topic, s.language === 'Hindi'),
          other: threadAgain(first === 'New' ? '' : first, s.topic, s.language !== 'Hindi'),
          hindi: s.language === 'Hindi',
          courses: [] as string[],
          mark: '',
          sure: 100,
        },
      ]
    }
    const written = events.filter(
        (e) =>
          ['message', 'form', 'askparent'].includes(e.kind) &&
          e.direction !== 'office' &&
          e.extra.auto === undefined &&
          // An answer to our question about the age asks nothing.
          !e.extra.age,
      ),
      last = written.at(-1),
      // What the reply by itself has answered already isn't suggested once more.
      told = events.at(-1)?.extra.auto
    if (!last || last.direction !== 'in' || !last.text) return []
    const all = this.approved(s, last.text)
    const guesses = this.about(last.text, last.channel as Channel),
      // The wish for a call goes into the plan. The answer is for whatever else they asked.
      planned = guesses.length > 1 && planIn(last.text, false, this.now(), this.settings.hours)?.what === 'call'
    return guesses
      .filter((g) => !(planned && g.topic === 'callme'))
      .filter(({ topic }) => !(last.extra.parent && topic === 'no') && topic !== told)
      .flatMap(({ topic, sure }) => {
        const answer = all.find((a) => a.topic === topic)
        return answer ? [{ ...answer, sure: Math.round(sure * 100) }] : []
      })
  }
  /** The reader's guesses, without any that goes against what they just said: "Don't call me before six" is no wish for a call. */
  private about(text: string, channel: Channel) {
    const said = wishes(text, channel)
    return (
      this.reader
        .read(text)
        .filter((t) => t.topic !== 'callme' || (!said.unsure && !said.no.some((c) => c === 'call' || c === 'video')))
        // A question can be answered now. The wish for a call comes after it.
        .sort((a, b) => Number(a.topic === 'callme') - Number(b.topic === 'callme'))
    )
  }
  /** Was this one of the approved answers, sent as it is? Then it can be counted which of them bring a reply. */
  private usedAnswer(id: number, text: string): { used?: string; rates?: string } {
    const s = this.db.get('SELECT * FROM students WHERE id = ?', id)!,
      last = this.db.get(
        "SELECT body_enc FROM events WHERE student_id = ? AND direction = 'in' ORDER BY at DESC, id DESC LIMIT 1",
        id,
      ),
      first = this.name(s).split(' ')[0]!,
      open = openIds(this, id),
      used = [
        ...this.approved(s, last ? this.readable(last.body_enc, `event:${id}`, '') : ''),
        ...[...byCourse].flatMap((topic) => {
          const asked = open.filter((q) => q.topic === topic).map((q) => q.subject)
          return asked.length ? this.approved(s, '', asked).filter((a) => a.topic === topic) : []
        }),
      ].find((a) => !a.holding && (a.text === text || a.other === text))?.topic
    // Fees, rooms and dates in it can change before it goes out.
    if (used)
      return { used, ...(['fees', 'hostel', 'deadline', 'eligibility'].includes(used) ? { rates: this.rates() } : {}) }
    const again = [true, false].map((h) => threadAgain(first === 'New' ? '' : first, s.topic, h))
    return isQuiet(s, this.now()) && again.includes(text) ? { used: 'again' } : {}
  }
  /** One registered text for one of many students. Remembers it, so that it is filled in only once. */
  private smsOne(s: any, raw: string, kept: Map<number, string>) {
    const at = this.settings.smsTexts!.filter((t) => t.text === raw)[0]
    if (!at) return true
    const parts = (this.smsFor(s) ?? []).find((t) => readSms([at], t.text))
    if (parts) kept.set(s.id, parts.text)
    return Boolean(parts)
  }
  /** The registered SMS texts, filled in for this student. null: any text may go out. */
  smsFor(s: any): { topic: string; name: string; text: string }[] | null {
    if (!this.settings.smsTexts) return null
    const course = this.settings.courses.find((c) => c.name === s.course),
      first = this.name(s).split(' ')[0]!,
      proposal = this.db.get('SELECT at FROM proposals WHERE student_id = ? AND freed = 0', s.id) as
        { at: number } | undefined,
      base = {
        '{name}': first.startsWith('New') ? 'student' : first,
        '{course}': s.course,
        '{fee}': /\d/.test(course?.fee ?? '') && inForce(this.fees(), this.now()) ? course!.fee : '',
      }
    return this.settings.smsTexts.flatMap((t) => {
      const slot = t.topic === 'callme' ? (proposal ? shortSlot(proposal.at) : '') : this.settings.lastDate
      const text = fillSms(t, { ...base, '{date}': slot })
      return text
        ? [
            {
              topic: t.topic,
              name:
                t.topic === 'callme' && proposal
                  ? `Call slot (${shortSlot(proposal.at)})`
                  : (topics.find((x) => x.key === t.topic)?.name ?? `${text.slice(0, 34)}…`),
              text,
            },
          ]
        : []
    })
  }
  /** The courses that a message names: "btech", "B. Com", "bca ki fees" and "बीसीए" count. */
  private coursesIn(text: string) {
    const at = this.coursesAt(text)
    return this.settings.courses.filter((c) => at.said.some((x) => x.name === c.name))
  }
  /** Where each course stands, in a plain form of the text. "1.6 lakh" keeps its point. */
  private coursesAt(text: string) {
    const plain = (x: string) =>
        inLatin(x)
          .toLowerCase()
          .replace(/\b([bm])[. ]+(?=(tech|com|sc|ed|des|arch|pharm|a|b|c)\b)/g, '$1')
          .replace(/\.(?!\d)/g, ''),
      all = this.settings.courses.map((c) => ({ ...c, words: plain(c.name).split(/\s+/) })),
      flat = plain(text),
      said: { name: string; at: number; to: number }[] = []
    for (const c of all) {
      const short = c.words[0]!.length > 2 && all.filter((x) => x.words[0] === c.words[0]).length === 1,
        key = (short ? c.words[0]! : c.words.join(' ')).replace(/[^\p{L}\p{N} ]/gu, '.')
      for (const m of flat.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${key}(?![\\p{L}\\p{N}])`, 'gu')))
        said.push({ name: c.name, at: m.index, to: m.index + m[0].length })
    }
    return { flat, said: said.sort((a, b) => a.at - b.at) }
  }
  /** Which sum belongs to which course: "BCA is 1,60,000 and MBA 3,90,000", or "1,60,000 for BCA". */
  private sumsOf(text: string, course: string): number[] {
    const { flat, said } = this.coursesAt(text)
    if (!said.length) return amounts(flat)
    // "2027-28" in front of the list is a year and no sum.
    const behind = !amounts(flat.slice(0, said[0]!.at)).some((n) => n >= 3000)
    return said.flatMap((x, i) =>
      x.name !== course
        ? []
        : amounts(behind ? flat.slice(x.to, said[i + 1]?.at ?? flat.length) : flat.slice(said[i - 1]?.to ?? 0, x.at)),
    )
  }
  /** All approved answers for the list. Those about a course speak of the one that was asked about last, also when something else was written since. */
  private answersFor(s: any, last: string, questions: Question[]) {
    const asked = questions.filter((q) => byCourse.has(q.topic) && q.subject).map((q) => q.subject)
    return this.approved(s, last, this.coursesIn(last).length || !asked.length ? undefined : asked)
  }
  /** Every approved answer, filled in for this student. Those that need a course are left out until there is one. */
  private approved(s: any, lastText = '', asked?: string[]) {
    if (!this.settings.answersChecked) return []
    // Whoever asks about another course than the one in the file gets the answer for that one. `asked`: the courses of the open questions, "" is the one in the file.
    const wanted = asked && [...new Set(asked.map((x) => x || s.course))],
      named = wanted ? this.settings.courses.filter((c) => wanted.includes(c.name)) : this.coursesIn(lastText),
      course = named.length === 1 ? named[0] : this.settings.courses.find((c) => c.name === s.course),
      hindi = s.language === 'Hindi' || /\p{Script=Devanagari}/u.test(lastText),
      first = this.name(s).split(' ')[0]!,
      // One rule for every place where a fee is said.
      holds = inForce(this.fees(), this.now())
    const fill = (x: string, hindi: boolean) =>
      x
        .replaceAll('{name}', first.startsWith('New') ? '' : first)
        .replaceAll('{course}', course?.name || s.course || (hindi ? 'कोर्स' : 'the course'))
        .replaceAll('{fee}', course?.fee ?? '')
        .replaceAll('{needs}', course?.needs ?? '')
        .replaceAll('{date}', this.settings.lastDate)
        .replaceAll('{room}', this.settings.room)
        .replace('Hi ,', 'Hi,')
        .replace('नमस्ते ,', 'नमस्ते,')
    // A gap that can't be filled, such as a course without a fee, leaves the whole answer out.
    const known = {
      '{fee}': /\d/.test(course?.fee ?? '') && holds,
      '{needs}': course?.needs,
      '{date}': this.settings.lastDate,
      '{room}': /\d/.test(this.settings.room) && holds,
    }
    return topics
      .filter((t) => course || !['fees', 'eligibility', 'deadline'].includes(t.key))
      .map((t) => {
        const say = (h: boolean) => this.settings.answers[t.key]?.[h ? 'hindi' : 'english'] ?? (h ? t.hindi : t.answer)
        const a = {
          topic: t.key,
          name: t.name,
          text: say(hindi),
          other: say(!hindi),
          hindi,
          holding: false,
          mark: this.markOf(t.key),
        }
        // Fees that no longer hold are not said. What can be said is that somebody will find out, and that answers nothing yet.
        return !holds && /\{fee\}|\{room\}/.test(a.text)
          ? { ...a, text: confirmFee(hindi), other: confirmFee(!hindi), holding: true }
          : a
      })
      .flatMap((a) => {
        const of = {
          courses: byCourse.has(a.topic) ? (named.length ? named : course ? [course] : []).map((c) => c.name) : [],
        }
        // Two courses in one question: each with its own figure, or no answer at all. Never the course in the file instead.
        if (byCourse.has(a.topic) && named.length > 1 && !a.holding) {
          const both = (h: boolean) =>
            this.forEach(a.topic, named.slice(0, 4), h === hindi ? a.text : a.other, first, h, holds)
          const text = both(hindi),
            other = both(!hindi)
          return text && other ? [{ ...a, ...of, text, other }] : []
        }
        return Object.entries(known).every(([gap, value]) => value || !a.text.includes(gap))
          ? [{ ...a, ...of, text: fill(a.text, hindi), other: fill(a.other, !hindi) }]
          : []
      })
  }
  /** The approved answer for several courses: one line for each, and around them whatever the office says in any case. */
  private forEach(
    topic: string,
    courses: { name: string; fee: string; needs?: string }[],
    template: string,
    first: string,
    hindi: boolean,
    holds: boolean,
  ): string | null {
    const gap = topic === 'fees' ? '{fee}' : '{needs}',
      value = (c: (typeof courses)[number]) =>
        topic === 'fees' ? (/\d/.test(c.fee) && holds ? c.fee : '') : (c.needs ?? '')
    if (!template.includes(gap) || courses.some((c) => !value(c))) return null
    const name = first.startsWith('New') ? '' : first,
      begin = hindi ? `नमस्ते${name ? ` ${name}` : ''}, ` : `Hi${name ? ` ${name}` : ''}, `,
      says =
        topic === 'fees'
          ? hindi
            ? `${this.settings.feeYear} में एक साल की फ़ीस:`
            : `the fee for one year in ${this.settings.feeYear}:`
          : hindi
            ? 'इनके लिए यह चाहिए:'
            : 'this is what you need:',
      rest = template.split(/(?<=[.!?।])\s+/).filter((x) => !/\{(?:name|course|fee|needs)\}/.test(x))
    return [
      begin + says,
      ...courses.map((c) => `${c.name}: ${value(c)}`),
      ...(rest.length
        ? [rest.join(' ').replaceAll('{date}', this.settings.lastDate).replaceAll('{room}', this.settings.room)]
        : []),
    ].join('\n')
  }
  private contactRow(studentId: number, kind: string, whose = 'student', toCheck = false, print?: string | null) {
    return this.db.get(
      `SELECT * FROM contacts WHERE student_id = ? AND kind = ? AND whose = ? AND wrong_at IS NULL ${toCheck ? '' : 'AND checked = 1'} ${print ? 'AND print = ?' : ''} ORDER BY checked DESC, proven DESC, id DESC LIMIT 1`,
      studentId,
      kind,
      whose,
      ...(print ? [print] : []),
    )
  }
  private contactValue(studentId: number, kind: string, whose = 'student', toCheck = false, print?: string | null) {
    const c = this.contactRow(studentId, kind, whose, toCheck, print)
    return c ? this.keys.unlock(c.value_enc, `contact:${studentId}`) : null
  }
  practiceContact(studentId: number, kind: string, whose: string) {
    return this.settings.practice ? this.contactValue(studentId, kind, whose) : null
  }
  /** Which contact a message goes to is decided once, when it is written. Later it goes there or nowhere. */
  private box(eventId: number, channel: Channel, studentId: number, whose: string, next: number) {
    if (this.paused)
      throw new Refused(
        409,
        'paused',
        'A backup was brought back, so nothing goes out yet. A manager has to check it on the page Security.',
      )
    this.db.run(
      'INSERT INTO outbox (event_id, channel, whose, next_try, to_print) VALUES (?,?,?,?,?)',
      eventId,
      channel,
      whose,
      next,
      this.contactRow(studentId, contactFor[channel], whose, channel === 'call')?.print ?? null,
    )
  }
  /** Gives a message to the outside world, and to nobody in the office. */
  private queue(
    eventId: number,
    channel: Channel,
    studentId: number,
    text: string,
    more: Partial<Outgoing> = {},
    whose = 'student',
  ) {
    // If the provider doesn't answer within two minutes, nobody knows whether it went out. `retry` then says so instead of sending it twice.
    this.box(eventId, channel, studentId, whose, this.now() + 2 * minute)
    this.pass(eventId, channel, studentId, text, more, whose)
  }
  isLate(studentId: number, whose: string) {
    return !this.db.get(
      "SELECT 1 FROM events WHERE student_id = ? AND channel = 'whatsapp' AND direction = 'in' AND at > ? AND coalesce(json_extract(extra, '$.parent'), 0) = ?",
      studentId,
      this.now() - day,
      whose === 'parent' ? 1 : 0,
    )
  }
  private pass(
    eventId: number,
    channel: Channel,
    studentId: number,
    text: string,
    more: Partial<Outgoing>,
    whose: string,
  ) {
    const fixed = this.db.get('SELECT to_print FROM outbox WHERE event_id = ?', eventId)?.to_print as string | null,
      to = this.contactValue(studentId, contactFor[channel], whose, channel === 'call', fixed)
    if (!to) return this.notSent(eventId, 'No contact')
    // WhatsApp lets an office write freely only for a day after the last message from there. Later it has to be an approved template.
    const late = channel === 'whatsapp' && this.isLate(studentId, whose)
    if (late && more.file) return this.notSent(eventId, 'WhatsApp no longer takes a file here')
    if (channel === 'sms' && this.settings.smsTexts) {
      const registered = readSms(this.settings.smsTexts, text)
      if (!registered) return this.notSent(eventId, 'This SMS text is no longer registered')
      more = { ...more, registered }
    }
    // Written down before it leaves: whoever finds this mark without an answer knows that it may have arrived.
    this.db.run('UPDATE outbox SET attempt_at = ? WHERE event_id = ?', this.now(), eventId)
    this.deliver(
      { channel, to, text, late, ref: this.db.get('SELECT ref FROM students WHERE id = ?', studentId)!.ref, ...more },
      eventId,
    )
  }
  /** Is there a checked contact for this channel? */
  canReach(id: number, channel: Channel, whose = 'student', wroteFromThere = false) {
    return Boolean(
      this.db.get(
        'SELECT 1 FROM contacts WHERE student_id = ? AND kind = ? AND whose = ? AND checked = 1 AND wrong_at IS NULL AND proven >= ?',
        id,
        contactFor[channel],
        whose,
        wroteFromThere ? 1 : 0,
      ),
    )
  }
  /** Numbers and addresses of the office itself. Everything else that somebody writes to a student is private. */
  isOwn = (value: string) =>
    this.settings.ownNumbers.includes(value) || findContacts(this.settings.privacy, true).some((f) => f.value === value)
  /** What in these words would lead a student away from the office. */
  straysIn = (text: string) => strays(text, this.isOwn, this.settings.ownNumbers)
  /** What the law makes the office send: news of a breach, or a student's own data. */
  tell(
    v: Visitor,
    id: number,
    kind: 'notice' | 'copy',
    channel: Channel,
    whose: 'student' | 'parent',
    text: string,
    extra: object = {},
    after = 0,
  ) {
    const at = this.now(),
      eventId = this.addEvent({
        studentId: id,
        at,
        channel,
        direction: 'out',
        kind,
        personId: v.person.id,
        body: text,
        extra: { ...extra, ...(whose === 'parent' ? { parent: true } : {}) },
        status: 'queued',
      })
    this.box(eventId, channel, id, whose, at + after)
    this.log.write(at, who(v), kind === 'copy' ? 'sent copy' : 'told of breach', channelNames[channel], id)
    this.wake(after)
    return eventId
  }
  /** Counts what changed for each person without a new message: something was delivered, read, or failed. */
  private changes = new Map<number, number>()
  private changed(eventId: number) {
    const e = this.db.get(
      'SELECT e.person_id, s.owner_id FROM events e JOIN students s ON s.id = e.student_id WHERE e.id = ?',
      eventId,
    )
    for (const id of new Set([e?.person_id, e?.owner_id])) if (id) this.changes.set(id, (this.changes.get(id) ?? 0) + 1)
  }
  changesFor = (personId: number) => this.changes.get(personId) ?? 0
  sent(eventId: number, providerId?: string) {
    this.changed(eventId)
    this.db.run('UPDATE outbox SET sent_at = ?, problem = NULL WHERE event_id = ?', this.now(), eventId)
    this.db.run(
      "UPDATE events SET status = CASE WHEN status IN ('','held','queued','retry','failed') THEN 'sent' ELSE status END, provider_id = coalesce(?, provider_id) WHERE id = ?",
      providerId ?? null,
      eventId,
    )
    this.reachedThem(eventId)
  }
  /** The provider has taken it. Only now is it a first answer, only now is the student contacted, and only now is a copy of their data on its way. */
  private reachedThem(eventId: number) {
    const now = this.now()
    accepted(this, eventId)
    this.db.run('UPDATE privacy_requests SET done_at = ? WHERE event_id = ? AND done_at IS NULL', now, eventId)
    const e = this.db.get(
      `SELECT e.student_id, s.stage FROM events e JOIN students s ON s.id = e.student_id WHERE e.id = ? AND ${realAnswer}`,
      eventId,
    )
    if (!e) return
    this.db.run('UPDATE students SET first_reply_at = coalesce(first_reply_at, ?) WHERE id = ?', now, e.student_id)
    if (e.stage === 'New') this.reached(e.student_id, 'Contacted', true)
  }
  /** How far a student ever got is kept by itself. Closing a file or going back a stage doesn't change the past. */
  private reached(id: number, stage: string, move = false) {
    this.db.run('INSERT OR IGNORE INTO reached (student_id, stage, at) VALUES (?,?,?)', id, stage, this.now())
    if (move) this.db.run('UPDATE students SET stage = ? WHERE id = ?', stage, id)
  }
  /** Tried again after 1, 5, 15, 60 and 240 minutes. Then the student is waiting again, and the counsellor sees why. */
  /** `unsure`: the provider may have taken it, so it isn't tried again by itself. */
  notSent(eventId: number, said: string, unsure = false) {
    // A provider can repeat the number in its complaint.
    const problem = hideContacts(said).text
    const e = this.db.get('SELECT id, student_id, kind, at FROM events WHERE id = ?', eventId),
      o = this.db.get('SELECT tries FROM outbox WHERE event_id = ?', eventId)
    if (!e || !o) return
    const pause =
      !unsure && ['message', 'askparent', 'askage', 'notice', 'copy'].includes(e.kind)
        ? [1, 5, 15, 60, 240][o.tries]
        : undefined
    this.db.run(
      'UPDATE outbox SET tries = tries + 1, problem = ?, next_try = ?, attempt_at = NULL WHERE event_id = ?',
      problem.slice(0, 200),
      pause ? this.now() + pause * minute : 0,
      eventId,
    )
    this.db.run('UPDATE events SET status = ? WHERE id = ?', pause ? 'retry' : 'failed', eventId)
    this.changed(eventId)
    if (!pause) {
      this.waitsAgain(e.student_id, e.at, eventId)
      this.log.write(this.now(), { address: 'gateway' }, 'not delivered', problem.slice(0, 80), e.student_id)
    }
  }
  /**
   * A message can wait for minutes or days. Everything that was asked when it was written is asked again at the moment it goes:
   * age, permission, contact, stage. Whose message it was doesn't matter: a promise of the office stands when the student moves to somebody else.
   */
  private mayGo(r: any): string {
    const s = this.db.get('SELECT * FROM students WHERE id = ?', r.student_id)
    if (!s || s.erased_at) return 'The file is gone'
    const extra = JSON.parse(r.extra)
    if (!this.stillApproved(extra)) return 'The approved fee has changed since it was written'
    if (extra.offer) {
      const p = this.db.get('SELECT at FROM proposals WHERE student_id = ? AND out_event = ?', r.student_id, r.event_id)
      if (p?.at !== extra.offer) return 'The offered time was changed before it went out'
      if (!(extra.offer > this.now())) return 'The offered time has passed'
      if (!fits(this, extra.offer)) return 'The office is closed at the offered time'
      if (taken(this, s.owner_id, extra.offer, s.id)) return 'The offered time is not free any more'
    }
    if (r.kind === 'askparent') {
      if (s.parent_ok_at) return 'A parent has agreed already'
      const said = this.db.get(
        'SELECT allowed, at FROM consents WHERE student_id = ? AND channel = ? AND whose = ?',
        r.student_id,
        r.channel,
        r.whose,
      )
      if (said && !this.stands(said as { allowed: number; at: number }))
        return `Said no to ${channelNames[r.channel as Channel]}`
    } else if (r.kind === 'notice' || r.kind === 'copy') {
      if (!this.canReach(s.id, r.channel, r.whose, r.kind === 'copy'))
        return 'There is no checked contact for it any more'
    } else {
      const ways = r.whose === 'parent' ? this.parentWays(s) : this.waysNow(s),
        way = ways.find((w) => w.channel === r.channel)
      if (!way?.ok) return way?.why ?? 'This way is closed'
      if (extra.many) {
        const why = this.notForMany(s, r.channel)
        if (why) return why
      }
    }
    if (s.stage === 'Closed' && !['notice', 'copy'].includes(r.kind)) return 'The file was closed before it went out'
    if (r.to_print && !this.contactRow(r.student_id, contactFor[r.channel as Channel], r.whose, false, r.to_print))
      return 'The number or address has changed since it was written'
    // While it waited, the free day of WhatsApp can have ended. A template takes 900 characters.
    if (r.channel === 'whatsapp' && r.length > 900 && this.isLate(r.student_id, r.whose))
      return 'Too long for WhatsApp after a day of silence'
    if (extra.sheet && !this.db.get('SELECT 1 FROM sheets WHERE id = ? AND gone_at IS NULL', extra.sheet.id))
      return 'The file with it was removed'
    return ''
  }
  /** Who may get an answer may not always get a message that goes to many. */
  private notForMany(s: any, channel: string): string {
    // Section 9(3) of the Act: no advertising directed at children, also with a parent's yes.
    if (s.under18) return 'Under 18: nothing that goes to many'
    if (!s.age_known) return 'Age not known: nothing that goes to many'
    const c = this.db.get(
      "SELECT allowed FROM consents WHERE student_id = ? AND channel = ? AND whose = 'student'",
      s.id,
      channel,
    )
    return c?.allowed === 2 ? 'Wrote STOP. Only the answer may go there' : ''
  }
  /** It will not go out. The reason stays with it, and unless they asked for silence, the student waits for an answer again. */
  private stop(r: Record<string, any>, why: string) {
    this.db.run('UPDATE outbox SET next_try = 0, problem = ? WHERE event_id = ?', why, r.event_id)
    this.db.run("UPDATE events SET status = 'stopped' WHERE id = ?", r.event_id)
    this.changed(r.event_id)
    if (!/^(?:Said no|The parent wrote STOP|Wrote STOP|Under 18: nothing|Age not known)/.test(why))
      this.waitsAgain(r.student_id, r.at, r.event_id)
    this.log.write(this.now(), { address: 'gateway' }, 'not sent', why, r.student_id)
  }
  /** Everything of this student that still waits here, except what the law makes the office send. */
  private waitingToGo(id: number) {
    return this.db.all<{ event_id: number; student_id: number; at: number }>(
      "SELECT o.event_id, e.student_id, e.at FROM outbox o JOIN events e ON e.id = o.event_id WHERE e.student_id = ? AND o.sent_at IS NULL AND o.next_try > 0 AND e.kind IN ('message','askparent','askage') AND e.status IN ('held','queued','retry','')",
      id,
    )
  }
  retry() {
    if (this.paused) return
    for (const r of this.db.all(
      "SELECT o.id, o.event_id, o.channel, o.whose, o.tries, o.next_try, o.to_print, o.attempt_at, e.kind, e.status, e.at, e.student_id, e.body_enc, e.extra FROM outbox o JOIN events e ON e.id = o.event_id WHERE o.sent_at IS NULL AND o.next_try > 0 AND o.next_try <= ? AND e.kind IN ('message','askparent','askage','notice','copy') ORDER BY o.next_try LIMIT 60",
      this.now(),
    )) {
      r.later = r.status === 'held' && r.next_try - r.at > minute
      r.length = this.readable(r.body_enc, `event:${r.student_id}`, '').length
      if (r.attempt_at) {
        this.notSent(r.event_id, unknownDelivery, true)
        continue
      }
      const no = this.mayGo(r)
      if (no) {
        this.stop(r, no)
        continue
      }
      this.db.run('UPDATE outbox SET next_try = ? WHERE id = ?', this.now() + 2 * minute, r.id)
      this.db.run("UPDATE events SET status = 'queued' WHERE id = ? AND status = 'held'", r.event_id)
      // In the timeline it stands where it went out, not where it was written.
      if (r.later) this.db.run('UPDATE events SET at = ? WHERE id = ?', this.now(), r.event_id)
      // One damaged record must not hold up the messages behind it.
      try {
        const text = this.keys.unlock(r.body_enc, `event:${r.student_id}`)
        this.pass(r.event_id, r.channel, r.student_id, text, this.sheetFor(r.extra, r.student_id), r.whose)
      } catch {
        this.notSent(r.event_id, 'This message could not be read')
      }
    }
  }

  /** Somebody has taken care of it: the student leaves the list of those who wait. If it doesn't go out after all, they come back. */
  private answered(id: number, at: number) {
    this.db.run('UPDATE students SET waiting_since = NULL, last_at = ? WHERE id = ?', at, id)
    // Whatever this didn't cover is still open, and so they still wait.
    this.stillWaits(id)
  }
  /** The approved figures can change while somebody writes, or while a message waits. What goes out is worked out here once more, item by item, and kept with the message. */
  private checkedQuote(
    e: { course: string; room: boolean; total: number; other?: string },
    text: string,
  ): Quote | null {
    const names = (course: string) =>
        new RegExp(`(?<![\\p{L}\\p{N}])${course.replace(/[^\p{L}\p{N} ]/gu, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(
          text,
        ),
      // Whoever took the comparison out of the text promises nothing about the other course.
      other = e.other && e.other !== e.course && names(e.other) ? e.other : '',
      now = quote(this.fees(), e.course, e.room, other, this.now()),
      says = (q: Quote) => comparison(text, { ...q, otherTotal: q.otherLines.reduce((n, l) => n + l.amount, 0) })
    if ('why' in now) throw new Refused(409, 'price', now.why)
    if (now.total !== e.total)
      throw new Refused(
        409,
        'price',
        'The approved fee has changed since you worked this out. Please look at it again.',
      )
    if (other) {
      const said = says(now)
      if (said === 'none')
        throw new Refused(409, 'price', `The comparison with ${other} is no longer right. Please work it out again.`)
      if (said === 'wrong')
        throw new Refused(
          409,
          'price',
          `The comparison with ${other} is the wrong way round, so it was not sent. Please work it out again, or take it out.`,
        )
      if (said === 'unclear' && now.total !== now.otherLines.reduce((n, l) => n + l.amount, 0)) return null
    }
    // Without being told, the comparison is found in the words themselves.
    if (!other)
      for (const c of this.settings.courses)
        if (c.name !== e.course && names(c.name)) {
          const both = quote(this.fees(), e.course, e.room, c.name, this.now())
          if (!('why' in both) && says(both) === 'right') return stillSays(text, both) ? both : null
        }
    // Whoever changes a figure by hand sends their own words, and no longer the office's figure.
    return stillSays(text, now) ? now : null
  }
  /** Is what this message promises still what the office approves? */
  private stillApproved(extra: any): boolean {
    if (extra.estimate) {
      const q = extra.estimate as Quote,
        now = quote(this.fees(), q.course, q.room, q.other ?? '', this.now())
      if ('why' in now || !q.lines || !sameQuote(q, now)) return false
    }
    return (!extra.rates || extra.rates === this.rates()) && !this.outOfDate(extra.took)
  }
  /** What one approved answer rests on: its words, and only those figures that stand in them. A message carries the mark of each answer that was put into it. */
  markOf(topic: string): string {
    if (topic.startsWith('offer:')) return markOfOffer(this, Number(topic.slice(6)))
    const t = topics.find((x) => x.key === topic)
    if (!t) return ''
    const says = [
        this.settings.answers[topic]?.english ?? t.answer,
        this.settings.answers[topic]?.hindi ?? t.hindi,
      ].join('\n'),
      { courses, room, lastDate } = this.settings,
      has = (gap: string) => says.includes(gap)
    return this.keys
      .fingerprint(
        'answer',
        JSON.stringify([
          says,
          has('{fee}') || has('{room}') ? inForce(this.fees(), this.now()) : 0,
          has('{fee}') ? courses.map((c) => [c.name, c.fee]) : 0,
          has('{needs}') ? courses.map((c) => [c.name, c.needs ?? '']) : 0,
          has('{room}') ? room : 0,
          has('{date}') ? lastDate : 0,
        ]),
      )
      .slice(0, 16)
  }
  /** The first of these answers that the office words differently by now. */
  private outOfDate = (took?: Took[]) => took?.find((t) => this.markOf(t.topic) !== t.mark)
  /** One mark for everything that the approved answers are filled in with. If anything in it changes, an answer that waits is looked at again. */
  private rates() {
    // The answers as they are used, so that saving them unchanged changes nothing.
    const { feeYear, feesUntil, room, lastDate, courses } = this.settings,
      answers = this.answers()
    return this.keys
      .fingerprint(
        'rates',
        JSON.stringify([inForce(this.fees(), this.now()), feeYear, feesUntil, room, lastDate, courses, answers]),
      )
      .slice(0, 16)
  }
  private way(v: Visitor, id: number, channel: Channel) {
    const s = this.student(v, id)
    const way = this.waysNow(s).find((w) => w.channel === channel)
    if (!way?.ok) {
      this.log.write(this.now(), who(v), 'refused', `${channelNames[channel]}: ${way?.why ?? 'not possible'}`, id)
      throw new Refused(403, 'consent', `${way?.why ?? 'This channel is not possible'}.`)
    }
    return s
  }
  // ─── The office's own files ──────────────────────────────────────────────────────────────────

  /** Files that a manager put here. Counsellors choose from them and can't send any other, so no private picture or list goes out. */
  sheets() {
    return this.db
      .all('SELECT id, name, type, size, at FROM sheets WHERE gone_at IS NULL ORDER BY name')
      .map((f) => ({ id: f.id as number, name: f.name as string, size: f.size as number, at: f.at as number }))
  }
  addSheet(v: Visitor | null, name: string, data: Uint8Array) {
    name = name.trim().slice(0, 80)
    const starts = (...b: number[]) => b.every((x, i) => data[i] === x)
    const type = starts(0x25, 0x50, 0x44, 0x46)
      ? 'application/pdf'
      : starts(0xff, 0xd8, 0xff)
        ? 'image/jpeg'
        : starts(0x89, 0x50, 0x4e, 0x47)
          ? 'image/png'
          : null
    if (!name) throw new Refused(400, 'name', 'Give the file a name.')
    if (!type) throw new Refused(400, 'type', 'Only PDF, JPEG and PNG files can be sent.')
    if (data.length > 5_000_000) throw new Refused(400, 'size', 'This file is larger than 5 MB.')
    this.db.run(
      'INSERT INTO sheets (name, type, size, data_enc, added_by, at) VALUES (?,?,?,?,?,?)',
      name,
      type,
      data.length,
      this.keys.lockBytes(data, 'sheet'),
      v?.person.id ?? null,
      this.now(),
    )
    if (v) this.log.write(this.now(), who(v), 'added file', name)
  }
  removeSheet(v: Visitor, id: number) {
    const f = this.db.get('SELECT name FROM sheets WHERE id = ? AND gone_at IS NULL', id)
    if (!f) throw new Refused(404, 'file', 'This file was not found.')
    this.db.run("UPDATE sheets SET gone_at = ?, data_enc = '' WHERE id = ?", this.now(), id)
    this.log.write(this.now(), who(v), 'removed file', f.name)
  }
  private sheetFor(eventExtra: string, studentId: number): Partial<Outgoing> {
    const extra = JSON.parse(eventExtra),
      id = extra.sheet?.id,
      f = id && this.db.get('SELECT * FROM sheets WHERE id = ? AND gone_at IS NULL', id)
    // The student's own copy is made now, for them, and kept nowhere.
    if (extra.copy) return { file: { name: 'Your data', type: 'text/plain', data: copyOf(this, studentId) } }
    return f ? { file: { name: f.name, type: f.type, data: this.keys.unlockBytes(f.data_enc, 'sheet') } } : {}
  }

  /** `more.hold`: the message waits so many milliseconds before it goes out, and can be taken back until then. */
  send(
    v: Visitor,
    id: number,
    channel: Channel,
    text: string,
    whose: 'student' | 'parent' = 'student',
    more: {
      sheet?: number
      hold?: number
      /** The questions that this answers. Left out, the office works it out from the words. */
      covers?: number[]
      /** Ticks that the counsellor changed by hand. Everything else is read from the words as they are sent, not as they were a moment ago. */
      choice?: { yes: number[]; no: number[] }
      /** A cost in this message, as it stood on the screen. */
      estimate?: { course: string; room: boolean; total: number; other?: string }
      /** The approved answers that were put into this message, also when words were added to them. */
      took?: Took[]
    } = {},
  ) {
    text = text.trim()
    if (this.student(v, id).stage === 'Closed')
      throw new Refused(409, 'closedfile', 'This file is closed. Open it again before you write.')
    const sheet = more.sheet
      ? this.db.get('SELECT id, name FROM sheets WHERE id = ? AND gone_at IS NULL', more.sheet)
      : undefined
    if (more.sheet && !sheet) throw new Refused(404, 'file', 'This file was not found.')
    if (sheet && !['whatsapp', 'email'].includes(channel))
      throw new Refused(400, 'channel', 'Files go by WhatsApp or email.')
    if (sheet && channel === 'whatsapp' && this.isLate(id, whose))
      throw new Refused(
        400,
        'late',
        'WhatsApp takes files only within a day of the last message from there. Please send it by email.',
      )
    if (!writable.includes(channel)) throw new Refused(400, 'channel', 'Choose WhatsApp, SMS, email or web chat.')
    if ((!text && !sheet) || text.length > 4000) throw new Refused(400, 'text', 'Write a message first.')
    // It travels inside a template then, and WhatsApp allows 1,024 characters for the whole.
    if (channel === 'whatsapp' && text.length > 900 && this.isLate(id, whose))
      throw new Refused(
        400,
        'late',
        'The last message from there is older than a day. WhatsApp then takes 900 characters at most.',
      )
    if (whose === 'student') this.way(v, id, channel)
    else {
      const way = this.parentWays(this.student(v, id)).find((w) => w.channel === channel)
      if (!way?.ok) {
        this.log.write(
          this.now(),
          who(v),
          'refused',
          `${channelNames[channel]}, parent: ${way?.why ?? 'no number'}`,
          id,
        )
        throw new Refused(403, 'consent', `${way?.why ?? 'There is no number of a parent'}.`)
      }
    }
    const texts = channel === 'sms' ? this.smsFor(this.db.get('SELECT * FROM students WHERE id = ?', id)) : null
    if (texts && !texts.some((t) => t.text === text))
      throw new Refused(
        400,
        'sms',
        'Phone companies in India only deliver registered SMS texts. Choose one from the list, or write another way.',
      )
    const mine = this.straysIn(text)
    if (mine.length || this.splitNumber(id, 'out', text, this.now(), true)) {
      this.log.write(this.now(), who(v), 'alarm', 'Tried to send a private number or address to a student', id)
      throw new Refused(
        403,
        'private',
        mine.length
          ? `“${mine[0]!.shown}” looks like ${strayName[mine[0]!.kind]}, so it was not sent. ${
              mine[0]!.kind === 'link' || mine[0]!.kind === 'bank'
                ? 'If it belongs to the college, a manager can enter it in Settings.'
                : 'Students reach you here. If it is a form or roll number, write only its letters or last digits.'
            }`
          : 'Together with your last messages, this makes a private phone number, so it was not sent. Students reach you here.',
      )
    }
    const old = this.outOfDate(more.took)
    if (old)
      throw new Refused(
        409,
        'answer',
        old.topic.startsWith('offer:')
          ? 'The figures of a university in this message have changed since you put them in, so this was not sent.'
          : `The approved answer about ${nameOf(old.topic).toLowerCase()} has changed since you put it in, so this was not sent.`,
      )
    const promise = more.estimate ? this.checkedQuote(more.estimate, text) : null,
      s = this.db.get('SELECT waiting_since FROM students WHERE id = ?', id)!,
      // A message to a parent answers a question of the student only if somebody says so.
      read = whose === 'student' ? this.covers(id, sheet ? `${text}\n${sheet.name}` : text) : [],
      covers = more.covers ?? [...read.filter((q) => !more.choice?.no.includes(q)), ...(more.choice?.yes ?? [])],
      draft = this.db.get('SELECT * FROM proposals WHERE student_id = ? AND out_event IS NULL', id),
      offer = draft && offers(text, draft.at, this.now()) ? draft : null,
      unlinked = Boolean(draft && !offer && /\d[:.]\d\d|\d ?[ap]m/i.test(text))
    // The time was only kept for ten minutes. Somebody else may have been offered it since.
    if (offer) this.mustBeFree(this.db.get('SELECT * FROM students WHERE id = ?', id), offer.at)
    return together(this.db, () => {
      const at = this.now()
      const eventId = this.addEvent({
        studentId: id,
        at,
        channel,
        direction: 'out',
        kind: 'message',
        personId: v.person.id,
        body: text,
        extra: {
          ...(whose === 'parent' ? { parent: true } : {}),
          ...(sheet ? { sheet: { id: sheet.id, name: sheet.name } } : {}),
          ...(more.hold ? { before: [s.waiting_since] } : {}),
          ...(promise ? { estimate: promise } : {}),
          ...(more.took?.length ? { took: more.took } : {}),
          ...(whose === 'student' ? this.usedAnswer(id, text) : {}),
          // A registered text is filled in with a fee or a date, and both can change before it goes out.
          ...(texts && this.settings.smsTexts?.some((t) => t.topic !== 'callme' && /\{(?:fee|date)\}/.test(t.text))
            ? { rates: this.rates() }
            : {}),
        },
        status: more.hold ? 'held' : '',
      })
      settle(this, id, covers, eventId, v.person.id, true)
      // The offered time stands in these words, so this is the message that offers it.
      if (offer) {
        this.db.run('UPDATE proposals SET out_event = ?, freed = 0 WHERE student_id = ?', eventId, id)
        this.db.run("UPDATE events SET extra = json_set(extra, '$.offer', ?) WHERE id = ?", offer.at, eventId)
      }
      // They name another time, so the one that was kept free is free again, and nothing waits for an answer to it.
      else if (draft && unlinked) this.db.run('DELETE FROM proposals WHERE student_id = ?', id)
      this.answered(id, at)
      const later = (more.hold ?? 0) > minute,
        about = [
          channelNames[channel],
          whose === 'parent' && 'parent',
          sheet && `file ${sheet.name}`,
          later && 'kept for later',
        ]
      this.log.write(at, who(v), 'sent message', about.filter(Boolean).join(', '), id)
      if (more.hold) {
        this.box(eventId, channel, id, whose, at + more.hold)
        this.wake(more.hold)
      } else this.queue(eventId, channel, id, text, this.sheetFor(JSON.stringify({ sheet }), id), whose)
      // `unlinked`: a time was kept free, and these words name another one.
      return { eventId, covers, unlinked }
    })
  }
  /** Whoever wrote a message can take it back while it still waits here. One kept for later, everybody who works on this file can. */
  takeBack(v: Visitor, id: number, eventId: number) {
    this.student(v, id)
    const e = this.db.get(
      "SELECT e.*, o.id AS box FROM events e JOIN outbox o ON o.event_id = e.id WHERE e.id = ? AND e.student_id = ? AND (e.person_id = ? OR o.next_try > ?) AND e.status = 'held' AND o.tries = 0 AND o.sent_at IS NULL",
      eventId,
      id,
      v.person.id,
      this.now() + minute,
    )
    if (!e) throw new Refused(409, 'gone', 'It is too late: this message is on its way.')
    const extra = JSON.parse(e.extra),
      [waiting] = extra.before
    const text = this.keys.unlock(e.body_enc, `event:${id}`)
    together(this.db, () => {
      this.db.run('DELETE FROM outbox WHERE id = ?', e.box)
      reopen(this, eventId)
      // Its number is never given out again: a yes to the next message would otherwise be read as a yes to this one.
      this.db.run(
        "INSERT INTO settings (key, value) VALUES ('lastEvent', ?) ON CONFLICT DO UPDATE SET value = CASE WHEN CAST(value AS INTEGER) > CAST(excluded.value AS INTEGER) THEN value ELSE excluded.value END",
        String(eventId),
      )
      // The offer is a draft again, and its time stays free for ten minutes more.
      this.db.run('UPDATE proposals SET out_event = NULL, made_at = ? WHERE out_event = ?', this.now(), eventId)
      this.db.run('DELETE FROM events WHERE id = ?', eventId)
      // Only what this message changed goes back. Whatever was done to the file since then stays.
      this.db.run(
        "UPDATE students SET waiting_since = coalesce(waiting_since, ?) WHERE id = ? AND stage <> 'Closed'",
        waiting,
        id,
      )
      this.stillWaits(id)
      this.log.write(this.now(), who(v), 'took back message', channelNames[e.channel as Channel], id)
    })
    return {
      text,
      channel: e.channel as Channel,
      to: (extra.parent ? 'parent' : 'student') as 'parent' | 'student',
      sheet: (extra.sheet?.id as number | undefined) ?? 0,
      ...(extra.estimate ? { estimate: extra.estimate as { course: string; room: boolean; total: number } } : {}),
    }
  }
  /** Asks for `retry` in so many milliseconds. The server and the demo have clocks, the office itself has none. */
  wake: (ms: number) => void = () => {}
  /**
   * One message to many students. Nobody gets it who didn't agree, whose parent hasn't agreed, or who waits for a real answer.
   * With `trial`, nothing is sent: it only says who would get it, who is left out and why, and what it costs.
   */
  writeToMany(
    v: Visitor,
    b: { stage: string; course?: string; missing?: boolean; channel: Channel; text: string; approved?: string },
    trial: boolean,
  ) {
    const scope = this.scope(v.person),
      now = this.now(),
      text = b.text.trim(),
      left = new Map<string, number>()
    let go: any[] = []
    if (!writable.includes(b.channel)) throw new Refused(400, 'channel', 'Choose WhatsApp, SMS, email or web chat.')
    if (!(stages as readonly string[]).includes(b.stage) || ['Closed', 'Enrolled'].includes(b.stage))
      throw new Refused(400, 'stage', 'Choose a stage.')
    const chosen = b.channel === 'sms' ? this.settings.smsTexts?.findIndex((t) => t.text === text) : undefined,
      bySms = new Map<number, string>()
    if (chosen === -1 && !trial) throw new Refused(400, 'sms', 'Choose one of the registered SMS texts.')
    let cost = 0
    for (const s of this.db.all(
      `SELECT * FROM students s WHERE ${scope.where} AND s.stage = ? AND s.erased_at IS NULL ${b.course ? 'AND s.course = ?' : ''} ORDER BY s.id`,
      ...scope.values,
      b.stage,
      ...(b.course ? [b.course] : []),
    )) {
      if (b.missing && this.db.get('SELECT count(*) AS n FROM papers WHERE student_id = ?', s.id)!.n >= papers.length)
        continue
      const way = this.waysNow(s).find((w) => w.channel === b.channel)!
      const why = !way.ok
        ? way.why
        : this.notForMany(s, b.channel)
          ? this.notForMany(s, b.channel)
          : s.waiting_since
            ? 'Waits for an answer from a person'
            : this.db.get(
                  "SELECT 1 FROM events WHERE student_id = ? AND kind = 'message' AND direction = 'out' AND json_extract(extra, '$.many') = 1 AND at > ?",
                  s.id,
                  now - day,
                )
              ? 'Got such a message today'
              : chosen !== undefined && !this.smsOne(s, text, bySms)
                ? 'The SMS text has a gap that is empty for them'
                : ''
      if (why) {
        left.set(why, (left.get(why) ?? 0) + 1)
        continue
      }
      go.push(s)
      // After a day of silence, WhatsApp counts such a message as advertising, at a higher price.
      cost +=
        b.channel === 'whatsapp' &&
        !this.db.get(
          "SELECT 1 FROM events WHERE student_id = ? AND channel = 'whatsapp' AND direction = 'in' AND at > ?",
          s.id,
          now - day,
        )
          ? this.settings.lateWhatsApp
          : this.settings.prices[b.channel]
    }
    const answer = {
      to: go.length,
      left: [...left].map(([why, n]) => ({ why, n })).sort((x, y) => y.n - x.n),
      cost: Math.round(cost * 100) / 100,
    }
    const key = `${v.person.id}.${b.stage}.${b.course ?? ''}.${Boolean(b.missing)}.${b.channel}`
    if (trial) {
      const token = toB64(random(9))
      for (const [k, a] of this.approvals) if (now - a.at > hour) this.approvals.delete(k)
      this.approvals.set(token, { key, at: now, ids: new Set(go.map((s) => s.id as number)) })
      return { ...answer, approved: token }
    }
    // Only those who stood in the preview get it. Who came since then is not in it, who may no longer get it has fallen out above.
    if (b.approved !== undefined) {
      const a = this.approvals.get(b.approved)
      if (!a || a.key !== key || now - a.at > hour)
        throw new Refused(409, 'preview', 'Please look again at who gets it, then send.')
      go = go.filter((s) => a.ids.has(s.id))
      answer.to = go.length
      this.approvals.delete(b.approved)
      if (!go.length) throw new Refused(409, 'preview', 'Please look again at who gets it, then send.')
    }
    if (!text || text.length > 1000) throw new Refused(400, 'text', 'Write a message first.')
    if (go.length > 500) throw new Refused(400, 'many', 'This is more than 500 students. Choose a course.')
    if (this.straysIn(text).length) {
      this.log.write(now, who(v), 'alarm', 'Tried to send a private number or address to many students')
      throw new Refused(
        403,
        'private',
        'This message has a private number, an account or a foreign link in it, so it was not sent.',
      )
    }
    together(this.db, () => {
      go.forEach((s, i) => {
        const first = this.name(s).split(' ')[0]!,
          words =
            bySms.get(s.id) ??
            text
              .replaceAll('{name}', first === 'New' ? '' : first)
              .replaceAll('{course}', s.course || 'the course')
              .replace('Hi ,', 'Hi,')
        const eventId = this.addEvent({
          studentId: s.id,
          at: now,
          channel: b.channel,
          direction: 'out',
          kind: 'message',
          personId: v.person.id,
          body: words,
          extra: { many: 1 },
          status: 'queued',
        })
        this.db.run('UPDATE students SET last_at = ? WHERE id = ?', now, s.id)
        // Five a second, so that no provider is flooded.
        this.box(eventId, b.channel, s.id, 'student', now + i * 200)
      })
      this.log.write(
        now,
        who(v),
        'wrote to many',
        `${go.length} students in ${b.stage}${b.course ? `, ${b.course}` : ''}, ${channelNames[b.channel]}`,
      )
    })
    return answer
  }
  call(v: Visitor, id: number, video = false) {
    if (this.student(v, id).stage === 'Closed')
      throw new Refused(409, 'closedfile', 'This file is closed. Open it again before you call.')
    const s = this.way(v, id, video ? 'video' : 'call')
    // The link to a video call is a message, so it needs a channel that the student agreed to.
    const open = video
        ? this.waysNow(s)
            // A link is not one of the registered SMS texts, so it would never arrive.
            .filter((w) => w.ok && writable.includes(w.channel) && !(w.channel === 'sms' && this.settings.smsTexts))
            .map((w) => w.channel)
        : [],
      via = open.includes(s.last_channel) ? s.last_channel : open[0]
    if (video && !via)
      throw new Refused(
        403,
        'consent',
        'The link needs WhatsApp, email or web chat, and none of them is open for this student.',
      )
    return together(this.db, () => {
      const at = this.now(),
        room = video ? toB64(random(16)) : undefined
      const eventId = this.addEvent({
        studentId: id,
        at,
        channel: video ? 'video' : 'call',
        direction: 'out',
        kind: video ? 'video' : 'call',
        personId: v.person.id,
        extra: { open: true, ...(room ? { room, via } : {}) },
      })
      this.log.write(
        at,
        who(v),
        video ? 'started video' : 'started call',
        video ? `Link by ${channelNames[via as Channel]}` : '',
        id,
      )
      this.queue(
        eventId,
        video ? via : 'call',
        id,
        video ? 'Your counsellor is waiting for you in a video call.' : '',
        { desk: `desk-${v.deviceId}`, link: room, video },
      )
      return { eventId, room }
    })
  }
  room(v: Visitor, id: number, eventId: number) {
    this.student(v, id)
    const e = this.db.get("SELECT extra FROM events WHERE id = ? AND student_id = ? AND kind = 'video'", eventId, id)
    const name = e && JSON.parse(e.extra).room
    if (!name || !JSON.parse(e.extra).open) throw new Refused(404, 'room', 'This video call is over.')
    for (const [k, r] of this.rooms) if (this.now() - r.at > 3 * hour) this.rooms.delete(k)
    let r = this.rooms.get(name)
    if (!r) {
      r = { at: this.now(), notes: [] }
      this.rooms.set(name, r)
    }
    return r
  }
  pickup(v: Visitor, id: number, eventId: number) {
    this.student(v, id)
    const e = this.db.get("SELECT * FROM events WHERE id = ? AND student_id = ? AND kind = 'call'", eventId, id)
    if (!e) throw new Refused(404, 'call', 'This call was not found.')
    const { ringing, missed, ...rest } = JSON.parse(e.extra)
    if (!ringing && !missed) return { ok: true, eventId, ...(rest.open ? {} : { already: true }) }
    this.db.run(
      'UPDATE events SET extra = ? WHERE id = ?',
      JSON.stringify({ ...rest, open: true, answeredAt: this.now(), answeredBy: v.person.id }),
      eventId,
    )
    this.log.write(this.now(), who(v), 'picked up call', '', id)
    this.changed(eventId)
    return { ok: true, eventId }
  }
  /** Stores an encrypted call recording inside the office DB. Only audio bytes are accepted, and known minors need parental consent first. */
  attachRecording(v: Visitor, id: number, eventId: number, dataB64: string, seconds = 0) {
    const s = this.student(v, id)
    if (s.under18 && !s.parent_ok_at)
      throw new Refused(403, 'minor', 'Parental consent is required before recording a minor’s call.')
    const e = this.db.get("SELECT * FROM events WHERE id = ? AND student_id = ? AND kind = 'call'", eventId, id)
    if (!e) throw new Refused(404, 'call', 'This call was not found.')
    if (!dataB64 || dataB64.length > 6_200_000) throw new Refused(400, 'audio', 'This recording is empty or too large.')
    let data: Uint8Array
    try {
      data = fromB64(dataB64)
    } catch {
      throw new Refused(400, 'audio', 'This recording could not be read.')
    }
    const type = this.sniffFile(data)
    if (!data.length || data.length > 4_500_000 || !type?.startsWith('audio/'))
      throw new Refused(400, 'audio', 'Only audio recordings up to 4.5 MB are accepted.')
    const fileId = this.addPhoto(id, eventId, data, this.now())
    if (!fileId) throw new Refused(400, 'audio', 'This recording could not be saved.')
    const secs = Math.max(0, Math.min(14400, Math.round(seconds)))
    this.db.run(
      'UPDATE events SET extra = ? WHERE id = ?',
      JSON.stringify({ ...JSON.parse(e.extra), recorded: true, recordingConsent: 'announced', recordingSeconds: secs }),
      eventId,
    )
    this.log.write(this.now(), who(v), 'saved call recording', `${Math.max(1, secs)} s`, id)
    this.changed(eventId)
    return { ok: true, fileId }
  }
  endCall(
    v: Visitor,
    id: number,
    eventId: number,
    outcome: string,
    note: string,
    seconds: number,
    covers?: number[],
    recordingConsent?: string,
  ) {
    this.student(v, id)
    const e = this.db.get(
      "SELECT * FROM events WHERE id = ? AND student_id = ? AND kind IN ('call','video')",
      eventId,
      id,
    )
    if (!e) throw new Refused(404, 'call', 'This call was not found.')
    const outcomes = ['Talked', 'No answer', 'Call back later', 'Wrong number']
    if (!outcomes.includes(outcome)) throw new Refused(400, 'outcome', 'Choose how the call went.')
    const prev = JSON.parse(e.extra)
    const consent =
      recordingConsent && ['announced', 'opt-out', 'minor'].includes(recordingConsent)
        ? recordingConsent
        : prev.recordingConsent
    this.db.run(
      'UPDATE events SET extra = ?, body_enc = ? WHERE id = ?',
      JSON.stringify({
        ...prev,
        open: false,
        outcome,
        seconds: Math.max(0, Math.min(14400, Math.round(seconds))),
        ...(consent ? { recordingConsent: consent } : {}),
        ...(consent === 'opt-out' || consent === 'minor' ? { recorded: Boolean(prev.recorded) } : {}),
      }),
      note ? this.keys.lock(hideContacts(note).text, `event:${id}`) : '',
      eventId,
    )
    if (outcome === 'Talked') {
      // "We talked" alone doesn't say about what. The note does, or the person who talked.
      settle(this, id, covers ?? this.covers(id, note, true), eventId, v.person.id)
      this.answered(id, this.now())
      this.reachedThem(eventId)
    }
    // Nothing may go to a stranger any more. A number that the student has written from is theirs, whoever picked up.
    if (outcome === 'Wrong number' && e.kind === 'call') {
      const c = this.db.get(
        "SELECT id, proven FROM contacts WHERE student_id = ? AND kind = 'phone' AND whose = 'student' AND wrong_at IS NULL ORDER BY checked DESC, proven DESC, id DESC LIMIT 1",
        id,
      )
      if (c && !c.proven) this.db.run('UPDATE contacts SET wrong_at = ?, checked = 0 WHERE id = ?', this.now(), c.id)
    }
    this.log.write(this.now(), who(v), 'ended call', outcome, id)
  }
  /** The visitor was spoken to, or has left. */
  met(v: Visitor, id: number) {
    this.student(v, id)
    const visit = whoIsHere(this, id)
    if (!visit) return
    this.db.run("UPDATE events SET extra = json_set(extra, '$.met', ?) WHERE id = ?", v.person.id, visit.id)
    this.log.write(this.now(), who(v), 'met visitor', '', id)
  }
  note(v: Visitor, id: number, text: string) {
    this.student(v, id)
    if (!text.trim()) throw new Refused(400, 'text', 'Write a note first.')
    // Notes are read by others in the office, so numbers are hidden there too.
    this.addEvent({
      studentId: id,
      at: this.now(),
      channel: 'office',
      direction: 'office',
      kind: 'note',
      personId: v.person.id,
      body: hideContacts(text.slice(0, 4000)).text,
    })
    this.log.write(this.now(), who(v), 'wrote note', '', id)
  }
  move(v: Visitor, id: number, stage: string, reason?: string) {
    const s = this.student(v, id)
    if (!(stages as readonly string[]).includes(stage)) throw new Refused(400, 'stage', 'This stage does not exist.')
    reason = reason ? hideContacts(String(reason).trim().slice(0, 80)).text : ''
    if (stage === 'Closed' && !reason) throw new Refused(400, 'reason', 'Choose why this file is closed.')
    if (s.stage === stage) return { missing: 0 }
    this.db.run(
      "UPDATE students SET stage = ?, closed_reason = ?, closed_at = ?, waiting_since = CASE WHEN ? = 'Closed' THEN NULL ELSE waiting_since END WHERE id = ?",
      stage,
      stage === 'Closed' ? reason : null,
      stage === 'Closed' ? this.now() : null,
      stage,
      id,
    )
    if (stage === 'Closed') for (const r of this.waitingToGo(id)) this.stop(r, 'The file was closed before it went out')
    else this.reached(id, stage)
    // Whoever comes back needs somebody who still works here, and what was open is open again. Nothing is sent by this.
    if (s.stage === 'Closed') {
      const own =
        s.owner_id &&
        this.db.get("SELECT 1 FROM people WHERE id = ? AND left_at IS NULL AND role = 'counsellor'", s.owner_id)
      if (!own && s.owner_id) this.give(id)
      this.countWaiting(id)
      this.stillWaits(id)
    }
    this.addEvent({
      studentId: id,
      at: this.now(),
      channel: 'office',
      direction: 'office',
      kind: 'stage',
      personId: v.person.id,
      body: stage === 'Closed' ? `Closed: ${reason}` : `${s.stage} → ${stage}`,
    })
    this.log.write(this.now(), who(v), 'moved stage', `${s.stage} → ${stage}`, id)
    this.showStanding(id)
    // The college decides whether somebody may start without all documents. Here it is only said.
    return { missing: stage === 'Enrolled' ? this.paperStates(id).filter((p) => !p.done).length : 0 }
  }
  /** Corrects what is written about a student. Each change is in the timeline, without the old value. */
  edit(
    v: Visitor,
    id: number,
    b: { name?: string; course?: string; city?: string; language?: string; under18?: boolean; parentPhone?: string },
  ) {
    const s = this.student(v, id),
      changed: string[] = [],
      clean = (x: string, n: number) => hideContacts(x.trim().slice(0, n)).text
    // The name stands in greetings that go out by themselves. Numbers in it are hidden as everywhere; a link or an account is refused.
    if ([b.name, b.city, b.course].some((x) => x && this.straysIn(clean(x, 80)).length)) {
      this.log.write(
        this.now(),
        who(v),
        'alarm',
        'Tried to write a private number or address into a student’s name',
        id,
      )
      throw new Refused(403, 'private', 'A number, an account or a link doesn’t belong into these details.')
    }
    if (b.name !== undefined && b.name.trim() && clean(b.name, 80) !== this.name(s)) {
      this.db.run('UPDATE students SET name_enc = ? WHERE id = ?', this.keys.lock(clean(b.name, 80), `name:${id}`), id)
      changed.push('name')
    }
    for (const k of ['course', 'city', 'language'] as const)
      if (b[k] !== undefined && clean(b[k], 60) !== s[k]) {
        this.db.run(
          `UPDATE students SET ${k} = ? WHERE id = ?`,
          clean(b[k], 60) || (k === 'language' ? 'English' : ''),
          id,
        )
        changed.push(k)
      }
    if (b.under18 !== undefined && (!s.age_known || Boolean(s.under18) !== b.under18)) {
      // Taking back "under 18" opens the student to messages, so it needs somebody other than the counsellor.
      if (s.under18 && !b.under18) this.needs(v, 'lead', 'manager')
      this.db.run('UPDATE students SET under18 = ?, age_known = 1 WHERE id = ?', b.under18 ? 1 : 0, id)
      changed.push(b.under18 ? 'age, under 18' : 'age, 18 or older')
    }
    if (b.parentPhone) {
      const p = cleanPhone(b.parentPhone)
      if (!p) throw new Refused(400, 'phone', 'This phone number is not complete.')
      this.countGuess(v, id)
      if (!this.addContact(id, 'phone', p, 'parent', this.now())) {
        this.log.write(this.now(), who(v), 'typed a known contact', 'phone', id)
        throw new Refused(409, 'phone', 'This number is in this file already.')
      }
      changed.push('a parent’s number')
    }
    if (!changed.length) return
    this.addEvent({
      studentId: id,
      at: this.now(),
      channel: 'office',
      direction: 'office',
      kind: 'edit',
      personId: v.person.id,
      body: `Corrected: ${changed.join(', ')}`,
    })
    this.log.write(this.now(), who(v), 'corrected file', changed.join(', '), id)
  }
  next(v: Visitor, id: number, step: string, at: number | null, kind: 'call' | 'visit' | null = null) {
    const s = this.student(v, id)
    if (step.trim() && at && kind) this.mustBeFree(s, at)
    this.db.run(
      'UPDATE students SET next_step_enc = ?, next_at = ?, next_kind = ?, remind_at = NULL WHERE id = ?',
      step.trim() ? this.keys.lock(hideContacts(step.slice(0, 200)).text, `next:${id}`) : '',
      step.trim() ? at : null,
      step.trim() ? kind : null,
      id,
    )
    this.log.write(this.now(), who(v), 'set next step', '', id)
    this.showStanding(id)
  }
  /** A name that comes up by itself is a view too. Once for each is enough. */
  private sawName(v: Visitor, id: number, why: 'Caller' | 'Reminder') {
    // The same screen that asks every few seconds is one look. Another computer, or a new sign-in, is another.
    const began =
      (this.db.get('SELECT started_at FROM sessions WHERE print = ?', v.sessionPrint)?.started_at as number) ?? 0
    if (
      !this.db.get(
        "SELECT 1 FROM log WHERE person_id = ? AND device_id = ? AND student_id = ? AND action = 'saw name' AND detail = ? AND at > ? AND at >= ?",
        v.person.id,
        v.deviceId,
        id,
        why,
        this.now() - 20 * minute,
        began,
      )
    )
      this.log.write(this.now(), who(v), 'saw name', why, id)
  }
  /** What this person planned for just now. After twenty minutes it is only in the list. */
  dueNow(v: Visitor) {
    const now = this.now(),
      all = this.db.all(
        "SELECT *, coalesce(remind_at, next_at) AS due FROM students WHERE owner_id = ? AND next_at IS NOT NULL AND coalesce(remind_at, next_at) > ? AND coalesce(remind_at, next_at) <= ? AND stage <> 'Closed' AND erased_at IS NULL ORDER BY due DESC LIMIT 20",
        v.person.id,
        now - 20 * minute,
        now,
      ),
      s = all[0]
    if (s) this.sawName(v, s.id, 'Reminder')
    return s
      ? {
          id: s.id as number,
          at: s.next_at as number,
          /** When the reminder rings. An appointment stays where both sides expect it. */
          due: s.due as number,
          appointment: Boolean(s.next_kind),
          name: this.name(s),
          step: this.readable(s.next_step_enc, `next:${s.id}`),
          more: all.length - 1,
        }
      : null
  }
  /** The reminder comes again in a quarter of an hour. The time that was agreed with the student doesn't move. */
  notYet(v: Visitor, id: number) {
    const s = this.student(v, id)
    if (!s.next_at) throw new Refused(409, 'next', 'Nothing is planned for this student any more.')
    this.db.run('UPDATE students SET remind_at = ? WHERE id = ?', this.now() + 15 * minute, id)
    this.log.write(this.now(), who(v), 'set next step', 'in 15 minutes', id)
  }
  saveFound(v: Visitor, id: number, foundId: number, whose: 'student' | 'parent') {
    this.student(v, id)
    const f = this.db.get(
      'SELECT * FROM found_contacts WHERE id = ? AND student_id = ? AND saved_at IS NULL',
      foundId,
      id,
    )
    if (!f) throw new Refused(404, 'found', 'This contact was already saved.')
    const added = this.addContact(id, f.kind, this.keys.unlock(f.value_enc, `found:${id}`), whose, this.now())
    this.db.run('UPDATE found_contacts SET saved_at = ? WHERE id = ?', this.now(), foundId)
    this.log.write(this.now(), who(v), 'saved contact', `${f.kind}, unseen`, id)
    return { added }
  }
  /** The counsellor called the known number and the student confirmed that the new chat or address is theirs. Or not. */
  checkContact(v: Visitor, id: number, contactId: number, theirs: boolean) {
    this.student(v, id)
    const c = this.db.get('SELECT kind FROM contacts WHERE id = ? AND student_id = ? AND checked = 0', contactId, id)
    if (!c) throw new Refused(404, 'contact', 'This was already checked.')
    if (theirs) {
      this.db.run('UPDATE contacts SET checked = 1 WHERE id = ?', contactId)
      const channel = c.kind === 'chat' ? 'webchat' : c.kind === 'email' ? 'email' : null
      if (
        channel &&
        !this.db.get("SELECT 1 FROM consents WHERE student_id = ? AND channel = ? AND whose = 'student'", id, channel)
      )
        this.setConsent(id, channel, 'student', 1, this.now(), 'Confirmed on the phone')
    } else this.db.run('DELETE FROM contacts WHERE id = ?', contactId)
    this.log.write(
      this.now(),
      who(v),
      theirs ? 'checked contact' : 'removed contact',
      theirs ? 'It is them' : 'It is not them',
      id,
    )
    this.showStanding(id)
  }
  /** One picture for the screen. Every look is in the log. */
  photo(v: Visitor, id: number, fileId: number) {
    this.student(v, id)
    const f = this.db.get('SELECT * FROM files WHERE id = ? AND student_id = ?', fileId, id)
    if (!f) throw new Refused(404, 'photo', 'This photo was not found.')
    const code = this.screenCode(v)
    const isCall =
      f.type.startsWith('audio/') &&
      f.event_id &&
      this.db.get('SELECT kind FROM events WHERE id = ?', f.event_id)?.kind === 'call'
    this.log.write(
      this.now(),
      who(v),
      isCall ? 'played call recording' : f.type.startsWith('audio/') ? 'played voice message' : 'opened photo',
      `Screen ${code}`,
      id,
    )
    return { type: f.type as string, data: toB64(this.keys.unlockBytes(f.data_enc, `file:${id}`)), code }
  }
  /** `seen`: the newest photo that this person had on the screen. */
  paper(v: Visitor, id: number, kind: string, fileId: number | null, done: boolean, seen?: number | null) {
    this.student(v, id)
    // Also a tick that is taken away belongs to the photo that was on the screen.
    this.newest(id, kind, fileId ?? seen)
    if (!(papers as readonly string[]).includes(kind))
      throw new Refused(400, 'paper', 'This document is not on the list.')
    if (
      fileId &&
      !this.db.get("SELECT 1 FROM files WHERE id = ? AND student_id = ? AND type LIKE 'image/%'", fileId, id)
    )
      throw new Refused(404, 'photo', 'This photo was not found.')
    if (done)
      this.db.run(
        'INSERT INTO papers (student_id, kind, file_id, checked_by, at) VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET file_id = coalesce(excluded.file_id, file_id), checked_by = excluded.checked_by, at = excluded.at',
        id,
        kind,
        fileId,
        v.person.id,
        this.now(),
      )
    else this.db.run('DELETE FROM papers WHERE student_id = ? AND kind = ?', id, kind)
    this.addEvent({
      studentId: id,
      at: this.now(),
      channel: 'office',
      direction: 'office',
      kind: 'paper',
      personId: v.person.id,
      body: done ? `${kind} is in order` : `${kind} is missing again`,
    })
    this.log.write(this.now(), who(v), done ? 'accepted document' : 'took back document', kind, id)
    this.showStanding(id)
  }
  askParent(v: Visitor, id: number) {
    const s = this.student(v, id)
    if (!s.under18 || s.parent_ok_at) throw new Refused(400, 'parent', 'No parent has to agree here.')
    if (s.parent_said_at) throw new Refused(400, 'parent', 'The parent has said yes already. Check who it is.')
    if (this.parentWays(s).find((w) => w.channel === 'whatsapp')?.why === 'The parent wrote STOP')
      throw new Refused(403, 'consent', 'The parent wrote STOP.')
    if (!this.contactValue(id, 'phone', 'parent')) throw new Refused(400, 'parent', "Add a parent's number first.")
    const text = `Hello, this is ${this.settings.college}. ${this.name(s).split(' ')[0]} asked us about ${s.course || 'a course'} and is under 18. May we guide them about admission? Reply YES to agree. Reply STOP and we will not write again.`
    const eventId = this.addEvent({
      studentId: id,
      at: this.now(),
      channel: 'whatsapp',
      direction: 'out',
      kind: 'askparent',
      personId: v.person.id,
      body: text,
      extra: { parent: true },
    })
    this.log.write(this.now(), who(v), 'asked parent', '', id)
    this.queue(eventId, 'whatsapp', id, text, {}, 'parent')
  }
  /** The one thing that may go to someone under 18 before a parent agrees: the question for a parent's number. Once a day, in fixed words. */
  askForParent(v: Visitor, id: number) {
    const s = this.student(v, id),
      now = this.now()
    if (!s.under18 || s.parent_ok_at) throw new Refused(400, 'parent', 'No parent has to agree here.')
    if (this.db.get("SELECT 1 FROM events WHERE student_id = ? AND kind = 'askparent' AND at > ?", id, now - day))
      throw new Refused(429, 'once', 'This was asked today already.')
    const said = new Map(
      this.db
        .all("SELECT channel, allowed, at FROM consents WHERE student_id = ? AND whose = 'student'", id)
        .map((c) => [c.channel, this.stands({ allowed: c.allowed, at: c.at }) ? 1 : 0]),
    )
    const channel = [s.last_channel as Channel, ...writable].find(
      (c) => writable.includes(c) && said.get(c) === 1 && this.contactValue(id, contactFor[c]),
    )
    if (!channel) throw new Refused(403, 'consent', 'There is no channel for asking. The student has to write first.')
    const text = `Hello from ${this.settings.college}. You are under 18, so we have to ask a parent before we can guide you. Please send us a parent's phone number.`
    const eventId = this.addEvent({
      studentId: id,
      at: now,
      channel,
      direction: 'out',
      kind: 'askparent',
      personId: v.person.id,
      body: text,
    })
    this.log.write(now, who(v), 'asked for a parent’s number', channelNames[channel], id)
    this.queue(eventId, channel, id, text)
  }
  /** What joining two files would settle, in words, before anybody presses the button. Nothing in it is a full contact. */
  /** What the last preview of two files was based on, for each person. */
  private previews = new Map<string, string>()
  private bothAsTheyAre = (keep: number, drop: number) =>
    JSON.stringify(
      [keep, drop].map((id) => [
        this.db.get(
          'SELECT stage, next_at, next_kind, under18, age_known, parent_ok_at, course FROM students WHERE id = ?',
          id,
        ),
        this.paperStates(id).map((p) => [p.state, p.photo, p.newest]),
        this.waitingToGo(id).length,
        this.db.all('SELECT channel, whose, allowed FROM consents WHERE student_id = ? ORDER BY channel, whose', id),
        this.db.get('SELECT at FROM proposals WHERE student_id = ?', id),
      ]),
    )
  joinPreview(v: Visitor, keep: number, drop: number) {
    if (keep === drop) throw new Refused(400, 'same', 'These are the same file.')
    // It shows plan, age, consent and stage of both. That is a look into two files, and counts as two.
    for (const id of [keep, drop]) this.student(v, id)
    this.mayOpen(v, keep, drop)
    together(this.db, () => {
      for (const [id, other] of [
        [keep, drop],
        [drop, keep],
      ] as const)
        this.log.write(
          this.now(),
          who(v),
          'compared files',
          `With ${this.db.get('SELECT ref FROM students WHERE id = ?', other)!.ref}`,
          id,
        )
    })
    const a = this.student(v, keep),
      b = this.student(v, drop),
      say: string[] = [],
      step = (s: any) => (s.next_step_enc ? this.readable(s.next_step_enc, `next:${s.id}`, 'A plan') : ''),
      age = (s: any) => (!s.age_known ? 'not known' : s.under18 ? 'under 18' : '18 or older'),
      far = this.further(a.stage, b.stage),
      waiting = this.waitingToGo(drop).length,
      double = this.db
        .all(
          'SELECT kind FROM papers WHERE student_id = ? AND kind IN (SELECT kind FROM papers WHERE student_id = ?)',
          keep,
          drop,
        )
        .map((p) => p.kind as string),
      noes = this.db
        .all('SELECT DISTINCT channel FROM consents WHERE student_id IN (?,?) AND allowed <> 1', keep, drop)
        .map((c) => channelNames[c.channel as Channel])
    if (a.stage !== b.stage) say.push(`Stage: ${a.stage} and ${b.stage}. It becomes ${far}.`)
    if (step(b))
      say.push(
        step(a)
          ? `Both have a plan. “${step(a)}” stays, “${step(b)}” goes into the timeline.`
          : `The plan “${step(b)}” comes along.`,
      )
    if (age(a) !== age(b))
      say.push(
        `Age: ${age(a)} and ${age(b)}. ${a.under18 || b.under18 ? 'Under 18 counts, until somebody has checked.' : 'What is known counts.'}`,
      )
    if (waiting)
      say.push(
        `${waiting === 1 ? 'One message' : `${waiting} messages`} to ${b.ref} still wait. They stop, and somebody looks at them again.`,
      )
    if (double.length)
      say.push(`In order in both files: ${double.join(', ')}. The one in ${a.ref} counts, the photos of both stay.`)
    const theirs = new Map(this.paperStates(drop).map((p) => [p.kind, p])),
      words = { done: 'in order', review: 'not looked at yet', again: 'asked for again', missing: 'missing' }
    for (const p of this.paperStates(keep)) {
      const q = theirs.get(p.kind)!
      if (p.state !== 'missing' && q.state !== 'missing' && !(p.done && q.done))
        say.push(
          `${p.kind}: ${words[p.state]} in ${a.ref}, ${words[q.state]} in ${b.ref}. All photos stay, and the newest has to be looked at.`,
        )
    }
    if (a.course && b.course && a.course !== b.course)
      say.push(`Course: ${a.course} and ${b.course}. ${a.course} stays.`)
    this.previews.set(`${v.person.id}.${keep}.${drop}`, this.bothAsTheyAre(keep, drop))
    if (noes.length) say.push(`A no stays a no: ${noes.join(', ')}.`)
    say.push(`The contacts of ${b.ref} have to be checked before anything goes there.`)
    return { say, needsLead: this.ageDiffers(a, b) && v.person.role === 'counsellor', ref: b.ref as string }
  }
  private ageDiffers = (a: any, b: any) => Boolean(a.age_known && b.age_known && a.under18 !== b.under18)
  private further(a: string, b: string) {
    const at = (x: string) => (x === 'Closed' ? -1 : (stages as readonly string[]).indexOf(x))
    return at(b) > at(a) ? b : a
  }
  merge(v: Visitor, keep: number, drop: number) {
    if (keep === drop) throw new Refused(400, 'same', 'These are the same file.')
    const a = this.student(v, keep),
      b = this.student(v, drop)
    // One says adult and the other says child: that decides whom we may write to, so somebody else looks at it too.
    if (this.ageDiffers(a, b)) this.needs(v, 'lead', 'manager')
    const key = `${v.person.id}.${keep}.${drop}`,
      seen = this.previews.get(key)
    this.previews.delete(key)
    if (seen !== undefined && seen !== this.bothAsTheyAre(keep, drop))
      throw new Refused(
        409,
        'newer',
        'One of the two files has changed since you compared them. Please compare them again.',
      )
    together(this.db, () => {
      // What still waits for the other file was written to its own number. It never goes to a different one: it stops, and a person looks at it.
      for (const r of this.waitingToGo(drop)) this.stop(r, 'Two files were joined. Please look at it and send it again')
      // Text is locked to its own student, so it has to be unlocked and locked again for the other file.
      // An application is for a person, and it turned out to be the same one.
      for (const table of ['applications', 'disclosures'])
        this.db.run(`UPDATE ${table} SET student_id = ? WHERE student_id = ?`, keep, drop)
      for (const e of this.db.all('SELECT id, body_enc FROM events WHERE student_id = ?', drop))
        this.db.run(
          'UPDATE events SET student_id = ?, body_enc = ? WHERE id = ?',
          keep,
          e.body_enc ? this.keys.lock(this.keys.unlock(e.body_enc, `event:${drop}`), `event:${keep}`) : '',
          e.id,
        )
      // Same name, course and city are easy to copy. So the contacts of the other file have to be checked before anyone answers there.
      this.db.run(
        'DELETE FROM contacts WHERE student_id = ? AND print IN (SELECT print FROM contacts WHERE student_id = ?)',
        drop,
        keep,
      )
      for (const c of this.db.all('SELECT id, value_enc FROM contacts WHERE student_id = ?', drop))
        this.db.run(
          "UPDATE contacts SET student_id = ?, value_enc = ?, checked = CASE WHEN whose = 'student' THEN 0 ELSE checked END WHERE id = ?",
          keep,
          this.keys.lock(this.keys.unlock(c.value_enc, `contact:${drop}`), `contact:${keep}`),
          c.id,
        )
      for (const f of this.db.all('SELECT id, value_enc FROM found_contacts WHERE student_id = ?', drop))
        this.db.run(
          'UPDATE found_contacts SET student_id = ?, value_enc = ? WHERE id = ?',
          keep,
          this.keys.lock(this.keys.unlock(f.value_enc, `found:${drop}`), `found:${keep}`),
          f.id,
        )
      for (const f of this.db.all('SELECT id, data_enc FROM files WHERE student_id = ?', drop))
        this.db.run(
          'UPDATE files SET student_id = ?, data_enc = ? WHERE id = ?',
          keep,
          this.keys.lockBytes(this.keys.unlockBytes(f.data_enc, `file:${drop}`), `file:${keep}`),
          f.id,
        )
      this.db.run('UPDATE OR IGNORE papers SET student_id = ? WHERE student_id = ?', keep, drop)
      // What was in order in both files is in order once. No record stays behind without a student.
      this.db.run('DELETE FROM papers WHERE student_id = ?', drop)
      this.db.run('UPDATE OR IGNORE reached SET student_id = ? WHERE student_id = ?', keep, drop)
      this.db.run('DELETE FROM reached WHERE student_id = ?', drop)
      this.db.run('UPDATE questions SET student_id = ? WHERE student_id = ?', keep, drop)
      // Of each document, the newer photo and what was said about it count. An older one never hides it.
      this.db.run(
        'DELETE FROM paper_state WHERE student_id = ? AND EXISTS (SELECT 1 FROM paper_state d WHERE d.student_id = ? AND d.kind = paper_state.kind AND coalesce(d.file_id, 0) > coalesce(paper_state.file_id, 0))',
        keep,
        drop,
      )
      this.db.run('UPDATE OR IGNORE paper_state SET student_id = ? WHERE student_id = ?', keep, drop)
      this.db.run('DELETE FROM paper_state WHERE student_id = ?', drop)
      this.db.run('UPDATE OR IGNORE proposals SET student_id = ? WHERE student_id = ?', keep, drop)
      this.db.run('DELETE FROM proposals WHERE student_id = ?', drop)
      this.db.run('UPDATE consent_history SET student_id = ? WHERE student_id = ?', keep, drop)
      // A "no" on either file stays a "no". The one day for an answer after STOP is an exception to a no, never a yes.
      const weight = (x: number) => (x === 1 ? 2 : x === 2 ? 1 : 0)
      for (const c of this.db.all('SELECT * FROM consents WHERE student_id = ?', drop)) {
        const mine = this.db.get(
          'SELECT allowed FROM consents WHERE student_id = ? AND channel = ? AND whose = ?',
          keep,
          c.channel,
          c.whose,
        )
        if (!mine || weight(c.allowed) < weight(mine.allowed))
          this.setConsent(keep, c.channel, c.whose, c.allowed, c.at, c.how, { anyway: true })
      }
      this.db.run('UPDATE privacy_requests SET student_id = ? WHERE student_id = ?', keep, drop)
      this.db.run('DELETE FROM consents WHERE student_id = ?', drop)
      const now = this.db.get('SELECT waiting_since FROM students WHERE id = ?', drop)!,
        stage = this.further(a.stage, b.stage),
        young = Boolean(a.under18 || b.under18),
        // A parent's yes counts only if every file that says "under 18" has one.
        ok =
          young && [a, b].filter((x) => x.under18).every((x) => x.parent_ok_at)
            ? (a.parent_ok_at ?? b.parent_ok_at)
            : null,
        plan = (x: any) => (x.next_step_enc ? this.keys.unlock(x.next_step_enc, `next:${x.id}`) : ''),
        comes = !plan(a) && plan(b)
      this.db.run(
        'UPDATE students SET waiting_since = coalesce(min(waiting_since, ?), waiting_since, ?), created_at = min(created_at, ?), last_at = max(last_at, ?), first_reply_at = coalesce(min(first_reply_at, ?), first_reply_at, ?), age_known = max(age_known, ?), under18 = ?, parent_ok_at = ?, parent_said_at = coalesce(parent_said_at, ?), parent_checked = coalesce(parent_checked, ?), stage = ?, course = CASE WHEN course = ? THEN ? ELSE course END, city = CASE WHEN city = ? THEN ? ELSE city END WHERE id = ?',
        now.waiting_since,
        now.waiting_since,
        b.created_at,
        b.last_at,
        b.first_reply_at,
        b.first_reply_at,
        b.age_known,
        young ? 1 : 0,
        ok,
        young ? b.parent_said_at : null,
        young ? b.parent_checked : null,
        stage,
        '',
        b.course,
        '',
        b.city,
        keep,
      )
      if (stage !== 'Closed') this.reached(keep, stage)
      if (a.stage === 'Closed' && stage !== 'Closed')
        this.db.run('UPDATE students SET closed_reason = NULL, closed_at = NULL WHERE id = ?', keep)
      if (comes)
        this.db.run(
          'UPDATE students SET next_step_enc = ?, next_at = ?, next_kind = ? WHERE id = ?',
          this.keys.lock(comes, `next:${keep}`),
          b.next_at,
          b.next_kind,
          keep,
        )
      else if (plan(b))
        this.addEvent({
          studentId: keep,
          at: this.now(),
          channel: 'office',
          direction: 'office',
          kind: 'note',
          personId: v.person.id,
          body: `${b.ref} had another plan: ${plan(b)}${b.next_at ? `, ${inWords(b.next_at, this.now(), false)}` : ''}`,
        })
      this.db.run(
        "UPDATE students SET stage = 'Closed', closed_reason = ?, waiting_since = NULL, next_step_enc = '', next_at = NULL, name_enc = ?, erased_at = ? WHERE id = ?",
        `Joined with ${a.ref}`,
        this.keys.lock('Joined file', `name:${drop}`),
        this.now(),
        drop,
      )
      this.addEvent({
        studentId: keep,
        at: this.now(),
        channel: 'office',
        direction: 'office',
        kind: 'joined',
        personId: v.person.id,
        body: `Joined with ${b.ref}`,
      })
      this.log.write(this.now(), who(v), 'joined files', `${b.ref} into ${a.ref}`, keep)
    })
  }

  // ─── Looking after a contact without ever seeing it ───────────────────────────────────────────

  /**
   * Nobody sees a full number, whatever their role. What people used to need it for works without:
   * calls go through the office number, and whoever hears a number on the phone types it here and learns whether it is the one we have.
   */
  private countGuess(v: Visitor, id: number) {
    // Three digits are on the screen. Ten tries an hour find nobody the other seven.
    const now = this.now()
    if (
      this.db.get(
        "SELECT count(*) AS n FROM log WHERE person_id = ? AND action IN ('compared contact','added contact','replaced contact','typed a known contact') AND at > ?",
        v.person.id,
        now - hour,
      )!.n < 10
    )
      return
    this.log.write(now, who(v), 'alarm', 'Compared more than ten numbers in an hour', id)
    throw new Refused(429, 'limit', 'You have typed ten numbers in the last hour. Please try again later.')
  }
  compareContact(v: Visitor, id: number, contactId: number, value: string) {
    this.student(v, id)
    const now = this.now(),
      c = this.db.get("SELECT * FROM contacts WHERE id = ? AND student_id = ? AND kind <> 'chat'", contactId, id),
      typed = c && (c.kind === 'phone' ? cleanPhone(value) : cleanEmail(value))
    if (!c) throw new Refused(404, 'contact', 'This contact was not found.')
    if (!typed)
      throw new Refused(
        400,
        'contact',
        `This ${c.kind === 'phone' ? 'phone number' : 'email address'} is not complete.`,
      )
    this.countGuess(v, id)
    const same = this.keys.fingerprint(c.kind, typed) === c.print
    this.log.write(now, who(v), 'compared contact', same ? 'The same' : 'A different one', id)
    return { same }
  }
  /** A new number or address that the student named. It replaces the old one or stands beside it, and is checked by a call before anything goes there. */
  newContact(
    v: Visitor,
    id: number,
    b: { kind: 'phone' | 'email'; value: string; whose: 'student' | 'parent'; instead?: number },
  ) {
    this.student(v, id)
    const value = b.kind === 'phone' ? cleanPhone(b.value) : cleanEmail(b.value)
    if (!value)
      throw new Refused(
        400,
        'contact',
        `This ${b.kind === 'phone' ? 'phone number' : 'email address'} is not complete.`,
      )
    if (this.settings.ownNumbers.includes(value)) throw new Refused(400, 'contact', 'This is the office’s own.')
    this.countGuess(v, id)
    const old =
      b.instead &&
      this.db.get(
        'SELECT id FROM contacts WHERE id = ? AND student_id = ? AND kind = ? AND whose = ?',
        b.instead,
        id,
        b.kind,
        b.whose,
      )
    if (b.instead && !old) throw new Refused(404, 'contact', 'This contact was not found.')
    if (
      this.db.get(
        'SELECT 1 FROM contacts WHERE student_id = ? AND print = ? AND wrong_at IS NULL',
        id,
        this.keys.fingerprint(b.kind, value),
      )
    ) {
      // To know that a number is right is worth as much as to see it, so this counts as a guess too.
      this.log.write(this.now(), who(v), 'typed a known contact', b.kind, id)
      throw new Refused(409, 'contact', 'This is in the file already.')
    }
    together(this.db, () => {
      this.addContact(id, b.kind, value, b.whose, this.now(), b.whose === 'parent')
      if (old) this.db.run('DELETE FROM contacts WHERE id = ?', old.id)
      this.keepRefusals(id)
      const what = `${b.whose === 'parent' ? 'a parent’s ' : ''}${b.kind === 'phone' ? 'phone number' : 'email address'}`
      this.addEvent({
        studentId: id,
        at: this.now(),
        channel: 'office',
        direction: 'office',
        kind: 'edit',
        personId: v.person.id,
        body: old ? `Replaced: ${what}` : `Added: ${what}`,
      })
      this.log.write(this.now(), who(v), old ? 'replaced contact' : 'added contact', what, id)
    })
  }
}

/** The same person, as far as a name can tell: "Riya Sharma", "riya", "Sharma Riya" and "R. Sharma". Riya and Priya are two. */
export function sameName(known: string, typed: string): boolean {
  const parts = (x: string) =>
      x
        .toLowerCase()
        .replace(/\b(?:mr|mrs|ms|miss|km|kumari|shri|smt|dr)\b\.?/g, ' ')
        .split(/[^\p{L}\p{M}]+/u)
        .filter(Boolean),
    a = parts(known),
    b = parts(typed)
  if (!a.length || !b.length || known.startsWith('New student ') || known === 'Damaged entry') return true
  if (a[0] === b[0]) return true
  if ([...a].sort().join(' ') === [...b].sort().join(' ')) return true
  // One of them gives only the first letter: "R. Sharma".
  const [short, long] = a[0]!.length === 1 ? [a, b] : [b, a]
  return short[0]!.length === 1 && long[0]!.startsWith(short[0]!) && short.at(-1) === long.at(-1)
}

/** Which of the contacts in a message are certain, because the message came from there. */
function provenBy(e: Envelope): string[] {
  if (e.kind === 'form') return ['chat']
  if (e.channel === 'email') return e.about?.verified === false ? [] : ['email']
  if (e.channel === 'webchat') return ['chat']
  return e.channel === 'walkin' ? [] : ['phone']
}

// ─── Addresses ──────────────────────────────────────────────────────────────────────────────────

function toBits(address: string): string | null {
  const plain = address.replace(/^::ffff:(?=\d+\.)/i, '').replace(/%.*$/, '')
  if (/^\d+\.\d+\.\d+\.\d+$/.test(plain)) {
    const parts = plain.split('.').map(Number)
    return parts.every((n) => n < 256) ? '4' + parts.map((n) => n.toString(2).padStart(8, '0')).join('') : null
  }
  if (!plain.includes(':')) return null
  const [head = '', tail] = plain.split('::') as [string, string | undefined]
  const a = head ? head.split(':') : [],
    b = tail ? tail.split(':') : []
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b]
  return full.length === 8 && full.every((x) => /^[0-9a-f]{1,4}$/i.test(x))
    ? '6' + full.map((x) => parseInt(x, 16).toString(2).padStart(16, '0')).join('')
    : null
}
export const validRange = (range: string) => {
  const [base = '', size] = range.split('/'),
    b = toBits(base)
  return Boolean(b && size !== undefined && /^\d+$/.test(size) && Number(size) <= b.length - 1)
}
const widthOf = (range: string) => {
  const [base = '', size] = range.split('/')
  return base.includes(':') ? Number(size) - 32 : Number(size)
}
export function inRange(address: string, range: string): boolean {
  const [base, size] = range.split('/') as [string, string | undefined]
  const a = toBits(address),
    b = toBits(base)
  if (!a || !b || a[0] !== b[0]) return false
  const length = 1 + (size === undefined ? a.length - 1 : Number(size))
  return a.slice(0, length) === b.slice(0, length)
}
