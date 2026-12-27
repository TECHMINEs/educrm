import { createTransport } from 'nodemailer'
import {
  errorIn,
  fetchPhoto,
  fileName,
  idFrom,
  readers,
  sendFile,
  writers,
  type Config,
  type Incoming,
} from '../core/channels/index.ts'
import { Refused, unknownDelivery, type Office } from '../core/office.ts'
import { seal, signFor, unseal, type Sealed } from '../core/seal.ts'
import type { Outgoing } from '../core/types.ts'
import type { letterKeys } from './keys.ts'

/** Collects what the letterbox holds, and sends out what counsellors write. All connections start here, inside the office. */
export class Post {
  private office: Office
  private config: Config
  private url: string
  private keys: ReturnType<typeof letterKeys>
  private done: string[] = []
  private practice: boolean
  private newest = new Map<string, number>()
  /** What the student's page shows of this college. Told again when it changes, and once a day, because the letterbox forgets after three. */
  private told = { text: '', at: 0 }
  constructor(office: Office, config: Config, url: string, keys: ReturnType<typeof letterKeys>, practice: boolean) {
    this.office = office
    this.config = config
    this.url = url.replace(/\/$/, '')
    this.keys = keys
    this.practice = practice
    const has = (x: unknown) => (x ? 'on' : 'off') as 'on' | 'off'
    office.connected = {
      whatsapp: has(config.whatsapp?.token),
      call: has(config.exotel?.sid),
      sms: has(config.sms?.authKey),
      email: has(config.email?.host),
      webchat: has(url),
    }
    office.show = (to, standing, id) => {
      const [chat, key] = to.split('.')
      if (!this.url || !chat || !key) return
      // By number and not by clock: two changes can fall into one millisecond.
      const at = office.now(),
        version = (this.newest.get(chat) ?? 0) + 1,
        push = (tries: number) => {
          // Only the newest state is worth sending again, and only while they may still see it.
          if (this.newest.get(chat) !== version || office.paused) return
          if (tries && !standing.ended) {
            const now = office.standingNow(id, to)
            if (!now) return
            standing = now
          }
          let sealed: Sealed
          try {
            sealed = seal(key, { standing, at })
          } catch {
            // Not a real key: somebody made this chat up. Nobody could read the answer, and nothing else is stopped by it.
            return
          }
          this.ask('/answer', { chat, sealed }).catch(() => {
            if (tries < 6) setTimeout(() => push(tries + 1), 20_000 * 3 ** tries).unref()
          })
        }
      this.newest.set(chat, version)
      push(0)
    }
    office.deliver = (out, eventId) => {
      void this.send(out, eventId)
    }
  }
  private async ask(path: string, body: object) {
    const text = JSON.stringify(body),
      time = String(Date.now())
    const res = await fetch(this.url + path, {
      method: 'POST',
      body: text,
      headers: { 'x-time': time, 'x-signature': signFor(this.keys.sign, `${path}\n${time}\n${text}`) },
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) throw new Error(`Letterbox: ${res.status} ${await res.text()}`)
    return res.json() as Promise<any>
  }
  async collect(): Promise<number> {
    const { college, courses, privacy } = this.office.settings,
      about = { college, courses: courses.map((c) => c.name), contact: privacy },
      text = JSON.stringify(about),
      news = text !== this.told.text || Date.now() - this.told.at > 24 * 36e5
    const { letters } = await this.ask('/collect', { done: this.done, ...(news ? { about } : {}) })
    if (news) this.told = { text, at: Date.now() }
    this.office.collected = { at: this.office.now(), problem: '' }
    this.done = []
    for (const letter of letters as { id: string; sealed: Sealed }[]) if (this.keep(letter)) this.done.push(letter.id)
    return letters.length
  }
  /**
   * True: this letter is dealt with for good, and the letterbox may throw it away. What was taken is written down here first, so a restart takes nothing twice.
   * A forged or broken letter is logged and dropped. If the office itself failed, the letter stays where it is and is tried again; after five times it is kept here, still locked, for a person to look at.
   */
  private keep(letter: { id: string; sealed: Sealed }): boolean {
    const o = this.office,
      seen = o.db.get('SELECT tries, state FROM letters WHERE id = ?', letter.id)
    if (seen && seen.state !== 'again') return true
    const note = (state: string, sealed: string | null = null) =>
        o.db.run(
          'INSERT INTO letters (id, at, tries, state, sealed) VALUES (?,?,1,?,?) ON CONFLICT DO UPDATE SET tries = tries + 1, state = excluded.state, sealed = excluded.sealed',
          letter.id,
          o.now(),
          state,
          sealed,
        ),
      refuse = (why: string) => {
        o.log.write(o.now(), { address: 'letterbox' }, 'refused', why)
        note('refused')
        return true
      }
    let m: Incoming
    try {
      m = unseal(this.keys.open, letter.sealed)
    } catch {
      return refuse('A letter could not be read')
    }
    try {
      this.take(m, letter.id)
      note('taken')
      return true
    } catch (error) {
      if (error instanceof Refused) return refuse(error.message)
      console.error('Letter:', (error as Error).message)
      try {
        const last = ((seen?.tries as number) ?? 0) >= 4
        note(last ? 'kept' : 'again', last ? JSON.stringify(letter.sealed) : null)
        if (last)
          o.log.write(
            o.now(),
            { address: 'letterbox' },
            'alarm',
            'A message could not be saved five times. It is kept, locked',
          )
        return last
      } catch {
        // Not even this could be written: the disk is full or gone. The letterbox keeps the letter.
        return false
      }
    }
  }
  /** Which letter it came in makes a message without a number of its own recognisable, too. */
  take(m: Incoming & { chat?: string }, letter = '') {
    if (m.provider === 'greet') {
      const { room, key, note } = JSON.parse(m.raw),
        r = this.office.rooms.get(room)
      if (!r || typeof key !== 'string' || r.notes.length > 200) return
      r.notes.push(note)
      r.say = (answer) => {
        void this.ask('/answer', { chat: room, sealed: seal(key, answer) }).catch(() => {})
      }
      return
    }
    const read = readers[m.provider]
    if (!read) throw new Refused(400, 'provider', 'Unknown provider.')
    let found: ReturnType<typeof read>
    try {
      found = read(m, this.config)
    } catch (error) {
      // What can't be read today can't be read tomorrow.
      throw error instanceof Refused
        ? error
        : new Refused(400, 'unreadable', `${m.provider}: a message could not be read`)
    }
    const { envelopes, statuses } = found
    let failed: unknown
    // One message that can't be used must not take the others in the same delivery with it.
    envelopes.forEach((e, i) => {
      try {
        const r = this.office.receive({
          ...e,
          providerId: e.providerId ?? (letter ? `${letter}.${i}` : undefined),
          at: Math.min(e.at ?? this.office.now(), this.office.now()),
        })
        if (!r.repeated) for (const id of e.media ?? []) void this.photo(id, r.eventId, 0)
      } catch (error) {
        if (!(error instanceof Refused)) failed ??= error
        else
          this.office.log.write(
            this.office.now(),
            { address: 'letterbox' },
            'refused',
            `${m.provider}: ${error.message}`,
          )
      }
    })
    for (const s of statuses) this.office.status(s)
    if (failed) throw failed
  }
  /** A photo is fetched again a few times. It goes to whoever the message belongs to by then. */
  private async photo(id: string, eventId: number, tries: number) {
    try {
      const data = await fetchPhoto(id, this.config),
        e = this.office.db.get('SELECT student_id FROM events WHERE id = ?', eventId)
      if (data && e) {
        this.office.addPhoto(e.student_id, eventId, data)
        return
      }
    } catch (error) {
      console.error('Photo:', (error as Error).message)
    }
    if (tries < 4) setTimeout(() => void this.photo(id, eventId, tries + 1), 30_000 * 4 ** tries).unref()
  }
  async send(out: Outgoing, eventId: number) {
    try {
      if (out.video && this.url) out = { ...out, text: `${out.text} ${this.url}/#video=${out.link}` }
      if (out.channel === 'webchat' && this.url) {
        // The chat's contact is its own address and key: "<id>.<public key>". Only that browser can open the answer.
        const [chat, key] = out.to.split('.')
        if (chat && key) {
          await this.ask('/answer', { chat, sealed: seal(key, { text: out.text, at: this.office.now() }) })
          return this.office.sent(eventId)
        }
      }
      if (out.channel === 'email' && this.config.email) {
        const c = this.config.email
        const info = await createTransport({
          host: c.host,
          port: c.port,
          secure: c.port === 465,
          requireTLS: c.port !== 465,
          auth: { user: c.user, pass: c.password },
          // It is tried again after two minutes, so by then this try has to be over.
          connectionTimeout: 20_000,
          greetingTimeout: 20_000,
          socketTimeout: 30_000,
        }).sendMail({
          from: c.from,
          to: out.to,
          subject: `${this.office.settings.college}: your question (${out.ref})`,
          text: out.text,
          ...(out.file
            ? {
                attachments: [
                  { filename: fileName(out.file), content: Buffer.from(out.file.data), contentType: out.file.type },
                ],
              }
            : {}),
        })
        return this.office.sent(eventId, info.messageId)
      }
      if (out.file && out.channel === 'whatsapp' && this.config.whatsapp) {
        const answer = await sendFile(out, out.file, this.config.whatsapp)
        return this.taken(out, eventId, answer)
      }
      const request = writers[out.channel]?.(out, this.config)
      if (request) {
        const { url, ...rest } = request
        const res = await fetch(url, { ...rest, signal: AbortSignal.timeout(20_000) }),
          answer = await res.json().catch(() => ({}))
        const wrong = errorIn(answer)
        // A gateway in between that gives up says nothing about the message.
        if (!res.ok && !wrong && [500, 502, 504].includes(res.status))
          return this.office.notSent(eventId, unknownDelivery, true)
        if (!res.ok || wrong) throw new Error(`${out.channel}: ${res.status} ${wrong}`.trim())
        return this.taken(out, eventId, answer)
      }
      if (this.practice) return this.office.sent(eventId, `practice-${eventId}`)
      throw new Error(`${out.channel} is not connected yet`)
    } catch (error) {
      const e = error as Error & { code?: string; command?: string; cause?: { code?: string } }
      // No answer in time doesn't mean that it wasn't sent. It isn't sent twice by itself: a person decides.
      if (!neverLeft(e)) this.office.notSent(eventId, unknownDelivery, true)
      else this.office.notSent(eventId, e.message)
    }
  }
  /** Only a receipt with the provider's own number says that the message was taken. */
  private taken(out: Outgoing, eventId: number, answer: unknown) {
    const id = idFrom(out.channel, answer)
    return id ? this.office.sent(eventId, String(id)) : this.office.notSent(eventId, unknownDelivery, true)
  }
}
/**
 * Did it certainly not go out? Then it may be tried again. An error of our own, a refusal, or a connection that never stood: yes.
 * A line that broke after the message was handed over: nobody knows.
 */
export function neverLeft(e: Error & { code?: string; command?: string; cause?: { code?: string } }) {
  if (e.name === 'TimeoutError' || e.name === 'AbortError') return false
  const code = e.cause?.code ?? e.code ?? ''
  if (
    /^(?:ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT|EDNS|EAUTH|EENVELOPE|CERT_|ERR_TLS|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO)/.test(
      code,
    )
  )
    return true
  // The mail server speaks in steps. Before DATA, nothing was handed over.
  if (e.command) return /^(?:CONN|EHLO|HELO|STARTTLS|AUTH|MAIL|RCPT)/i.test(e.command)
  return !(e instanceof TypeError || /^(?:ECONNRESET|EPIPE|ESOCKET|ETIMEDOUT|ECONNECTION|UND_ERR)/.test(code))
}
