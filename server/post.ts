import { createTransport } from 'nodemailer'
import { fetchPhoto, idFrom, readers, writers, type Config, type Incoming } from '../core/channels/index.ts'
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
  constructor(office: Office, config: Config, url: string, keys: ReturnType<typeof letterKeys>, practice: boolean) {
    this.office = office; this.config = config; this.url = url.replace(/\/$/, ''); this.keys = keys; this.practice = practice
    office.deliver = (out, eventId) => { void this.send(out, eventId) }
  }
  private async ask(path: string, body: object) {
    const text = JSON.stringify(body), time = String(Date.now())
    const res = await fetch(this.url + path, { method: 'POST', body: text, headers: { 'x-time': time, 'x-signature': signFor(this.keys.sign, `${path}\n${time}\n${text}`) }, signal: AbortSignal.timeout(15_000) })
    if (!res.ok) throw new Error(`Letterbox: ${res.status} ${await res.text()}`)
    return res.json() as Promise<any>
  }
  async collect(): Promise<number> {
    const { letters } = await this.ask('/collect', { done: this.done })
    this.done = []
    for (const letter of letters as { id: string; sealed: Sealed }[]) {
      try { this.take(unseal(this.keys.open, letter.sealed)) } catch (error) {
        // A forged or broken letter is logged and thrown away, so that it can't block the ones behind it.
        this.office.log.write(this.office.now(), { address: 'letterbox' }, 'refused', error instanceof Refused ? error.message : 'A letter could not be read')
      }
      this.done.push(letter.id)
    }
    return letters.length
  }
  take(m: Incoming & { chat?: string }) {
    if (m.provider === 'greet') {
      const { room, key, note } = JSON.parse(m.raw), r = this.office.rooms.get(room)
      if (!r || typeof key !== 'string' || r.notes.length > 200) return
      r.notes.push(note)
      r.say = (answer) => { void this.ask('/answer', { chat: room, sealed: seal(key, answer) }).catch(() => {}) }
      return
    }
    const read = readers[m.provider]
    if (!read) throw new Refused(400, 'provider', 'Unknown provider.')
    const { envelopes, statuses } = read(m, this.config)
    for (const e of envelopes) {
      const r = this.office.receive({ ...e, at: Math.min(e.at ?? this.office.now(), this.office.now()) })
      if (!r.repeated) for (const id of e.media ?? []) void fetchPhoto(id, this.config).then((data) => { if (data) this.office.addPhoto(r.studentId, r.eventId, data) }, (error) => console.error('Photo:', (error as Error).message))
    }
    for (const s of statuses) this.office.status(s)
  }
  async send(out: Outgoing, eventId: number) {
    try {
      if (out.channel === 'video') {
        if (this.practice && !this.url) return this.office.sent(eventId, `practice-${eventId}`)
        // The invitation goes out as a WhatsApp message. Its link opens the student's page with this one room.
        out = { ...out, channel: 'whatsapp', text: `${out.text} ${this.url}/#video=${out.link}` }
      }
      if (out.channel === 'webchat' && this.url) {
        // The chat's contact is its own address and key: "<id>.<public key>". Only that browser can open the answer.
        const [chat, key] = out.to.split('.')
        if (chat && key) { await this.ask('/answer', { chat, sealed: seal(key, { text: out.text, at: this.office.now() }) }); return this.office.sent(eventId) }
      }
      if (out.channel === 'email' && this.config.email) {
        const c = this.config.email
        const info = await createTransport({ host: c.host, port: c.port, secure: c.port === 465, requireTLS: c.port !== 465, auth: { user: c.user, pass: c.password } }).sendMail({ from: c.from, to: out.to, subject: `${this.office.settings.college}: your question (${out.ref})`, text: out.text })
        return this.office.sent(eventId, info.messageId)
      }
      const request = writers[out.channel]?.(out, this.config)
      if (request) {
        const { url, ...rest } = request
        const res = await fetch(url, { ...rest, signal: AbortSignal.timeout(20_000) }), answer = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(`${out.channel}: ${res.status}`)
        return this.office.sent(eventId, idFrom(out.channel, answer))
      }
      if (this.practice) return this.office.sent(eventId, `practice-${eventId}`)
      throw new Error(`${out.channel} is not connected yet`)
    } catch (error) { this.office.notSent(eventId, (error as Error).message) }
  }
}
