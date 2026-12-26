import { fromB64, hmacHex, same } from '../crypto.ts'
import { Refused } from '../office.ts'
import type { Envelope, Outgoing, Status } from '../types.ts'

/**
 * One small reader and writer per provider. A reader turns what the provider sends into envelopes; a writer turns a message
 * into the request that the provider expects. To change a provider, change its entry here and nothing else.
 */
export type Config = {
  whatsapp?: { token: string; phoneId: string; appSecret: string; template: string; language: string }
  exotel?: {
    sid: string
    key: string
    token: string
    host: string
    callerId: string
    secret: string
    desks: Record<string, string>
    callback: string
  }
  sms?: { authKey: string; template: string; secret: string }
  /** Portals and advertising forms that can call an address with a lead. */
  leads?: { secret: string }
  email?: { host: string; port: number; user: string; password: string; from: string; secret: string }
}
export type Incoming = { provider: string; headers: Record<string, string>; raw: string }
export type Read = { envelopes: Envelope[]; statuses: Status[] }
type WebRequest = { url: string; method: 'POST'; headers: Record<string, string>; body: string }

const forged = () => new Refused(403, 'forged', 'This message did not come from the provider.')
const secretFits = (given: string | undefined, expected: string | undefined) => {
  if (!expected || !given || !same(given, expected)) throw forged()
}

export const readers: Record<string, (m: Incoming, c: Config) => Read> = {
  /** WhatsApp Business Platform, Cloud API. Meta signs the body with the app secret. */
  whatsapp(m, c) {
    if (!c.whatsapp) throw forged()
    secretFits(m.headers['x-hub-signature-256'], `sha256=${hmacHex(c.whatsapp.appSecret, m.raw)}`)
    const out: Read = { envelopes: [], statuses: [] }
    for (const entry of JSON.parse(m.raw).entry ?? [])
      for (const { value } of entry.changes ?? []) {
        for (const x of value?.messages ?? []) {
          const photo =
            x.type === 'image'
              ? x.image
              : x.type === 'document' && /^image\//.test(x.document?.mime_type ?? '')
                ? x.document
                : null
          const voice = x.type === 'audio' ? x.audio : null
          const text =
            x.text?.body ??
            x.button?.text ??
            x.interactive?.button_reply?.title ??
            x.interactive?.list_reply?.title ??
            x[x.type]?.caption ??
            `Sent ${photo ? 'a photo' : voice ? 'a voice message' : `a ${x.type}`}`
          out.envelopes.push({
            channel: 'whatsapp',
            kind: 'message',
            from: { phone: `+${String(x.from).replace(/\D/g, '')}` },
            providerId: x.id,
            at: Number(x.timestamp) * 1000 || undefined,
            text,
            media: (photo ?? voice)?.id ? [String((photo ?? voice).id)] : undefined,
            about: {
              name: value.contacts?.find((p: any) => p.wa_id === x.from)?.profile?.name,
              source: x.referral ? 'WhatsApp ad' : undefined,
            },
          })
        }
        for (const s of value?.statuses ?? [])
          if (['sent', 'delivered', 'read', 'failed'].includes(s.status))
            out.statuses.push({ channel: 'whatsapp', providerId: s.id, status: s.status })
      }
    return out
  },
  /** Exotel. It doesn't sign its calls to us, so the address carries a secret. */
  exotel(m, c) {
    secretFits(m.headers['x-path-secret'], c.exotel?.secret)
    const f = new URLSearchParams(m.raw),
      id = f.get('CallSid') ?? undefined,
      seconds = Number(f.get('DialCallDuration') ?? f.get('ConversationDuration') ?? 0),
      over =
        ['DialCallStatus', 'DialCallDuration', 'ConversationDuration', 'EndTime'].some((k) => f.get(k)) ||
        /completed|no-answer|busy|failed|cancell?ed/.test(f.get('Status') ?? f.get('CallStatus') ?? '')
    if (!(f.get('Direction') ?? 'incoming').startsWith('incoming'))
      return {
        envelopes: [],
        statuses: id
          ? [
              {
                channel: 'call',
                providerId: id,
                status: f.get('Status') === 'completed' ? 'delivered' : 'failed',
                seconds,
              },
            ]
          : [],
      }
    return {
      statuses: [],
      envelopes: [
        {
          channel: 'call',
          kind: 'call',
          from: { phone: f.get('CallFrom') ?? f.get('From') ?? '' },
          providerId: id,
          about: over ? { seconds, missed: seconds === 0 } : { ringing: true },
        },
      ],
    }
  },
  sms(m, c) {
    secretFits(m.headers['x-path-secret'], c.sms?.secret)
    const f = m.raw.trim().startsWith('{') ? JSON.parse(m.raw) : Object.fromEntries(new URLSearchParams(m.raw))
    return {
      statuses: [],
      envelopes: [
        {
          channel: 'sms',
          kind: 'message',
          from: { phone: String(f.mobile ?? f.sender ?? f.from ?? '') },
          providerId: f.requestId ?? f.id,
          text: String(f.message ?? f.content ?? f.text ?? ''),
        },
      ],
    }
  },
  /** The forwarder says in `verified` whether SPF or DKIM fits. Without that, a sender's address proves nothing. */
  email(m, c) {
    secretFits(m.headers['x-path-secret'], c.email?.secret)
    const f = JSON.parse(m.raw),
      address = /<([^>]+)>/.exec(f.from)?.[1] ?? f.from
    const text = String(f.text ?? '')
      .split(/\n(?:On .+ wrote:|-{2,}\s*Original|>)/)[0]!
      .trim()
    return {
      statuses: [],
      envelopes: [
        {
          channel: 'email',
          kind: 'message',
          from: { email: address },
          providerId: f.id,
          text: [f.subject && !/^re:/i.test(f.subject) ? f.subject : '', text].filter(Boolean).join('\n'),
          about: { name: /^"?([^"<]+?)"?\s*</.exec(f.from)?.[1], verified: f.verified === true },
        },
      ],
    }
  },
  /** A lead from a portal or an advertising form, in the usual spellings. Without a clear yes to being contacted, nobody writes. */
  leads(m, c) {
    secretFits(m.headers['x-path-secret'], c.leads?.secret)
    const raw = m.raw.trim().startsWith('{') ? JSON.parse(m.raw) : Object.fromEntries(new URLSearchParams(m.raw))
    // Google and Meta send a list of questions with their answers.
    for (const q of raw.user_column_data ?? raw.field_data ?? [])
      raw[String(q.column_id ?? q.name).toLowerCase()] = q.string_value ?? q.values?.[0]
    const f = (...names: string[]) => {
      for (const n of names)
        if (raw[n] !== undefined && raw[n] !== null && String(raw[n]).trim()) return String(raw[n]).trim().slice(0, 500)
    }
    const agreed = raw.consent === true || /^(?:yes|true|1|agreed)$/i.test(f('consent', 'agreed') ?? '')
    return {
      statuses: [],
      envelopes: [
        {
          channel: 'webchat',
          kind: 'form',
          from: { phone: f('phone', 'mobile', 'phone_number', 'contact'), email: f('email', 'email_id') },
          providerId: f('id', 'lead_id', 'leadgen_id'),
          text: f('message', 'query', 'comments') ?? '',
          about: {
            name: f('name', 'full_name', 'student_name'),
            course: f('course', 'program'),
            city: f('city'),
            language: f('language'),
            allowed: agreed ? ['whatsapp', 'call', 'sms', 'email'] : [],
            source: f('source', 'portal', 'campaign_name') ?? 'Portal',
          },
        },
      ],
    }
  },
  /** Our own form and chat. The student's browser locked it for us, so there is nothing else to check, and nothing else to trust: limits are applied here. */
  web(m) {
    const f = JSON.parse(m.raw),
      s = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined)
    const chat = s(f.chat, 200)
    return {
      statuses: [],
      envelopes: [
        {
          channel: 'webchat',
          kind: f.form ? 'form' : 'message',
          from: { chat, phone: f.form ? s(f.phone, 20) : undefined, email: f.form ? s(f.email, 120) : undefined },
          providerId: s(f.id, 60),
          text: s(f.text, 2000) ?? '',
          photos:
            typeof f.photo === 'string' && f.photo.length < 2_000_000 ? [{ type: '', data: fromB64(f.photo) }] : [],
          about: f.form
            ? {
                name: s(f.name, 80),
                course: s(f.course, 60),
                city: s(f.city, 60),
                language: s(f.language, 30),
                under18: f.under18 === true,
                parentPhone: s(f.parentPhone, 20),
                allowed: Array.isArray(f.allowed) ? f.allowed : [],
                source: 'Website form',
                notice: Number.isInteger(f.notice) ? f.notice : undefined,
              }
            : {
                source: 'Web chat',
                ...(['copy', 'correct', 'delete', 'nominate', 'complaint'].includes(f.asks) ? { asks: f.asks } : {}),
              },
        },
      ],
    }
  },
}

/** WhatsApp gives a photo in two steps: first where it lies, then the photo itself. Both are fetched by the office. */
export async function fetchPhoto(id: string, c: Config): Promise<Uint8Array | null> {
  if (!c.whatsapp || !/^\d+$/.test(id)) return null
  const ask = (url: string) =>
    fetch(url, { headers: { authorization: `Bearer ${c.whatsapp!.token}` }, signal: AbortSignal.timeout(20_000) })
  const where = await ask(`https://graph.facebook.com/v23.0/${id}`),
    { url } = (await where.json()) as { url?: string }
  // The address comes from Meta. Anything else would hand our token to a stranger.
  if (!where.ok || !url || !/^https:\/\/[\w.-]+\.(?:fbsbx|facebook|whatsapp)\.(?:com|net)\//.test(url)) return null
  const res = await ask(url)
  return res.ok && Number(res.headers.get('content-length') ?? 0) <= 6_000_000
    ? new Uint8Array(await res.arrayBuffer())
    : null
}
type File = NonNullable<Outgoing['file']>
export const fileName = (f: File) =>
  `${f.name}.${{ 'application/pdf': 'pdf', 'image/png': 'png', 'text/plain': 'txt' }[f.type] ?? 'jpg'}`
/** WhatsApp takes a file in two steps: first the file, then a message that names it. */
export async function sendFile(o: Outgoing, file: File, c: NonNullable<Config['whatsapp']>): Promise<unknown> {
  const base = `https://graph.facebook.com/v23.0/${c.phoneId}`,
    headers = { authorization: `Bearer ${c.token}` },
    form = new FormData()
  form.append('messaging_product', 'whatsapp')
  form.append('type', file.type)
  form.append('file', new Blob([file.data as BlobPart], { type: file.type }), fileName(file))
  const up = await fetch(`${base}/media`, { method: 'POST', headers, body: form, signal: AbortSignal.timeout(60_000) }),
    { id } = (await up.json()) as { id?: string }
  if (!up.ok || !id) throw new Error(`whatsapp file: ${up.status}`)
  const res = await fetch(`${base}/messages`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: o.to.replace('+', ''),
      type: 'document',
      document: { id, filename: fileName(file), ...(o.text ? { caption: o.text } : {}) },
    }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`whatsapp: ${res.status}`)
  return res.json()
}
export const writers: Partial<Record<Outgoing['channel'], (o: Outgoing, c: Config) => WebRequest | null>> = {
  whatsapp(o, c) {
    if (!c.whatsapp) return null
    const message = o.late
      ? {
          type: 'template',
          template: {
            name: c.whatsapp.template,
            language: { code: c.whatsapp.language },
            components: [{ type: 'body', parameters: [{ type: 'text', text: o.text.replace(/\s+/g, ' ') }] }],
          },
        }
      : { type: 'text', text: { body: o.text } }
    return {
      url: `https://graph.facebook.com/v23.0/${c.whatsapp.phoneId}/messages`,
      method: 'POST',
      headers: { authorization: `Bearer ${c.whatsapp.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: o.to.replace('+', ''), ...message }),
    }
  },
  /** Exotel rings the counsellor's desk first, then the student, and joins the two. Each sees only the office number. */
  call(o, c) {
    if (!c.exotel) return null
    const desk = c.exotel.desks[o.desk ?? '']
    if (!desk) throw new Error(`No phone is set for ${o.desk}`)
    return {
      url: `https://${c.exotel.host}/v1/Accounts/${c.exotel.sid}/Calls/connect.json`,
      method: 'POST',
      headers: {
        authorization: `Basic ${btoa(`${c.exotel.key}:${c.exotel.token}`)}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        From: desk,
        To: o.to,
        CallerId: c.exotel.callerId,
        StatusCallback: c.exotel.callback,
        CustomField: o.ref,
      }).toString(),
    }
  },
  sms(o, c) {
    if (!c.sms) return null
    return {
      url: 'https://control.msg91.com/api/v5/flow',
      method: 'POST',
      headers: { authkey: c.sms.authKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        template_id: o.registered?.id ?? c.sms.template,
        recipients: [
          {
            mobiles: o.to.replace('+', ''),
            ...(o.registered
              ? Object.fromEntries(o.registered.values.map((v, i) => [`var${i + 1}`, v]))
              : { message: o.text }),
          },
        ],
      }),
    }
  },
}
/** Some providers answer "200 OK" and put the error inside. MSG91 does so for a wrong key or template. */
export function errorIn(answer: any): string {
  const e = answer?.error ?? answer?.RestException
  if (!e && answer?.type !== 'error') return ''
  return String(e?.message ?? e?.Message ?? answer.message ?? 'refused').slice(0, 120)
}
/** The provider's own number for what we sent, so that "delivered" and "read" find their way back. */
export function idFrom(channel: string, answer: any): string | undefined {
  return channel === 'whatsapp'
    ? answer?.messages?.[0]?.id
    : channel === 'call'
      ? answer?.Call?.Sid
      : (answer?.request_id ?? answer?.message)
}
