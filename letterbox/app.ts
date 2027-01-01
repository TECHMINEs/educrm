import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { signatureFits, random, toB64 } from '../core/crypto.ts'
import { seal, type Sealed } from '../core/seal.ts'

/**
 * The letterbox. It is the only part of EduCRM on the internet, and it can't read what it keeps.
 * Whatever arrives is locked with the office's public key at once. The office calls out to collect; nothing ever calls in to the office.
 */
export interface Box {
  put(id: string, value: string): Promise<void>
  list(prefix: string, limit: number, after?: string): Promise<{ id: string; value: string }[]>
  remove(ids: string[]): Promise<void>
}
export type Bindings = {
  box: Box
  officeKey: string
  officeSign: string
  verifyToken: string
  college?: string
  courses?: string[]
  contact?: string
}
/** Nothing is kept or handed out for longer than this. */
export const threeDays = 3 * 24 * 3600 * 1000
type Letter = { sealed: Sealed }
const maximum = 64 * 1024,
  /** A photo of a marksheet, made small and locked in the student's browser. */
  largest = 1_400_000,
  /** How many letters the office takes at once. With photos in them, more would be a heavy load for one answer. */
  handful = 12
/** Letters that arrive in the same millisecond keep their order. */
let turn = 0
const stamp = () =>
  `${Date.now().toString().padStart(14, '0')}-${String((turn = (turn + 1) % 1e6)).padStart(6, '0')}-${toB64(random(6))}`

export const letterbox = new Hono<{ Bindings: Bindings }>()
letterbox.use('*', cors({ origin: '*', allowMethods: ['GET', 'POST'], exposeHeaders: ['Retry-After'] }))
letterbox.get('/', (c) => c.text('EduCRM letterbox. Nothing can be read here.'))
letterbox.get('/key', async (c) => {
  // The office tells its name, courses and privacy contact when it collects. Until then, what was set up by hand counts.
  const said = (await c.env.box.list('about', 1))[0]
  return c.json({
    key: c.env.officeKey,
    college: c.env.college ?? '',
    courses: c.env.courses ?? [],
    contact: c.env.contact ?? '',
    ...(said ? JSON.parse(said.value) : {}),
  })
})

/** Meta asks once whether this address is ours. */
letterbox.get('/in/whatsapp', (c) =>
  c.req.query('hub.verify_token') === c.env.verifyToken && c.env.verifyToken
    ? c.text(c.req.query('hub.challenge') ?? '')
    : c.text('No', 403),
)
letterbox.on(['GET', 'POST'], '/in/:provider/:secret?', async (c) => {
  const provider = c.req.param('provider')
  if (!['whatsapp', 'exotel', 'sms', 'email', 'leads'].includes(provider)) return c.text('Unknown', 404)
  const raw = c.req.method === 'GET' ? new URL(c.req.url).search.slice(1) : await c.req.text()
  if (raw.length > maximum) return c.text('Too long', 413)
  // The office checks who sent it. The letterbox has no provider secrets that could be stolen here.
  const headers: Record<string, string> = {}
  const signature = c.req.header('x-hub-signature-256'),
    secret = c.req.param('secret')
  if (signature) headers['x-hub-signature-256'] = signature
  if (secret) headers['x-path-secret'] = secret
  // Without a signature or a secret the office would refuse it anyway, so it isn't kept.
  if (provider === 'whatsapp' ? !signature : !secret) return c.text('No', 403)
  await c.env.box.put(
    `in/${stamp()}`,
    JSON.stringify({ sealed: seal(c.env.officeKey, { provider, headers, raw }) } satisfies Letter),
  )
  return c.text('ok')
})
/** Thirty letters in ten minutes are plenty for one student. The address is only counted, in memory, and never kept. Returns the seconds to wait. */
const lately = new Map<string, { n: number; until: number }>()
function tooMany(from: string | undefined, weight = 1) {
  if (!from) return 0
  // One home or phone has a whole range of the long addresses, so its first half counts.
  const address = from.includes(':') ? from.split(':').slice(0, 4).join(':') : from
  const now = Date.now(),
    seen = lately.get(address)
  if (lately.size > 5000) for (const [a, x] of lately) if (x.until < now) lately.delete(a)
  if (!seen || seen.until < now) {
    lately.set(address, { n: weight, until: now + 600_000 })
    return 0
  }
  return (seen.n += weight) > 30 ? Math.max(1, Math.ceil((seen.until - now) / 1000)) : 0
}
/** From the form and the chat: already locked in the student's browser. */
letterbox.post('/web', async (c) => {
  const text = await c.req.text()
  if (text.length > largest) return c.text('Too long', 413)
  // A photo counts as three letters.
  const wait = tooMany(c.req.header('cf-connecting-ip'), text.length > maximum ? 3 : 1)
  if (wait) return c.text('Please wait a few minutes', 429, { 'Retry-After': String(wait) })
  let s: Partial<Sealed> | null = null
  try {
    s = JSON.parse(text)
  } catch {
    /* answered below */
  }
  if (!s || ![s.key, s.nonce, s.data].every((x) => typeof x === 'string')) return c.text('Not locked', 400)
  await c.env.box.put(`in/${stamp()}`, JSON.stringify({ sealed: { key: s.key, nonce: s.nonce, data: s.data } }))
  return c.text('ok')
})
/** Answers for one web chat, locked for that student's browser. */
letterbox.get('/chat/:id', async (c) =>
  c.json({
    letters: (await c.env.box.list(`chat/${c.req.param('id').replace(/[^\w-]/g, '')}/`, 50, c.req.query('after'))).map(
      (l) => ({ id: l.id, ...JSON.parse(l.value) }),
    ),
  }),
)

const office = async (c: any, next: () => Promise<void>) => {
  const body = await c.req.text(),
    time = c.req.header('x-time') ?? ''
  const fits =
    Math.abs(Date.now() - Number(time)) < 60_000 &&
    signatureFits(
      `${new URL(c.req.url).pathname}\n${time}\n${body}`,
      c.req.header('x-signature') ?? '',
      c.env.officeSign,
    )
  if (!fits) return c.text('Only the office may ask this', 403)
  c.set('body', body ? JSON.parse(body) : {})
  await next()
}
letterbox.post('/collect', office, async (c: any) => {
  const { done = [], about } = c.get('body') as { done?: string[]; about?: object }
  if (done.length) await c.env.box.remove(done.filter((id) => id.startsWith('in/')))
  if (about) await c.env.box.put('about', JSON.stringify(about).slice(0, 8000))
  return c.json({
    letters: (await c.env.box.list('in/', handful)).map((l: { id: string; value: string }) => ({
      id: l.id,
      ...JSON.parse(l.value),
    })),
  })
})
letterbox.post('/answer', office, async (c: any) => {
  const { chat, sealed } = c.get('body')
  await c.env.box.put(`chat/${String(chat).replace(/[^\w-]/g, '')}/${stamp()}`, JSON.stringify({ sealed }))
  return c.json({ ok: true })
})

/** For trying it out on one computer. */
export class MemoryBox implements Box {
  readonly kept = new Map<string, string>()
  private at = new Map<string, number>()
  private now: () => number
  constructor(now: () => number = Date.now) {
    this.now = now
  }
  async put(id: string, value: string) {
    this.kept.set(id, value)
    this.at.set(id, this.now())
  }
  async list(prefix: string, limit: number, after = '') {
    for (const [id, at] of this.at) if (at <= this.now() - threeDays) await this.remove([id])
    return [...this.kept]
      .filter(([id]) => id.startsWith(prefix) && id > after)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .slice(0, limit)
      .map(([id, value]) => ({ id, value }))
  }
  async remove(ids: string[]) {
    for (const id of ids) {
      this.kept.delete(id)
      this.at.delete(id)
    }
  }
}
