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
import { Refused, type Office } from '../core/office.ts'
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
    office.show = (to, standing) => {
      const [chat, key] = to.split('.')
      // If it doesn't arrive, the next change brings the newest state anyway.
      if (this.url && chat && key)
        void this.ask('/answer', { chat, sealed: seal(key, { standing, at: office.now() }) }).catch(() => {})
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
    for (const letter of letters as { id: string; sealed: Sealed }[]) {
      try {
        this.take(unseal(this.keys.open, letter.sealed))
      } catch (error) {
        // A forged or broken letter is logged and thrown away, so that it can't block the ones behind it.
        this.office.log.write(
          this.office.now(),
          { address: 'letterbox' },
          'refused',
          error instanceof Refused ? error.message : 'A letter could not be read',
        )
      }
      this.done.push(letter.id)
    }
    return letters.length
  }
  take(m: Incoming & { chat?: string }) {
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
    const { envelopes, statuses } = read(m, this.config)
    // One message that can't be used must not take the others in the same delivery with it.
    for (const e of envelopes) {
      try {
        const r = this.office.receive({ ...e, at: Math.min(e.at ?? this.office.now(), this.office.now()) })
        if (!r.repeated) for (const id of e.media ?? []) void this.photo(id, r.eventId, 0)
      } catch (error) {
        this.office.log.write(
          this.office.now(),
          { address: 'letterbox' },
          'refused',
          `${m.provider}: ${error instanceof Refused ? error.message : 'a message could not be read'}`,
        )
      }
    }
    for (const s of statuses) this.office.status(s)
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
        return this.office.sent(eventId, idFrom('whatsapp', answer))
      }
      const request = writers[out.channel]?.(out, this.config)
      if (request) {
        const { url, ...rest } = request
        const res = await fetch(url, { ...rest, signal: AbortSignal.timeout(20_000) }),
          answer = await res.json().catch(() => ({}))
        const wrong = errorIn(answer)
        if (!res.ok || wrong) throw new Error(`${out.channel}: ${res.status} ${wrong}`.trim())
        return this.office.sent(eventId, idFrom(out.channel, answer))
      }
      if (this.practice) return this.office.sent(eventId, `practice-${eventId}`)
      throw new Error(`${out.channel} is not connected yet`)
    } catch (error) {
      this.office.notSent(eventId, (error as Error).message)
    }
  }
}
