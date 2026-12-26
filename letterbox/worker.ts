import { letterbox, type Box } from './app.ts'

/** Cloudflare Workers, free plan. Letters are removed as soon as the office has them, or after three days. */
interface Store { put(k: string, v: string, o: { expirationTtl: number }): Promise<void>; get(k: string): Promise<string | null>; delete(k: string): Promise<void>; list(o: { prefix: string; limit: number }): Promise<{ keys: { name: string }[] }> }
type Env = { LETTERS: Store; OFFICE_KEY: string; OFFICE_SIGN: string; WHATSAPP_VERIFY: string }
const box = (kv: Store): Box => ({
  put: (id, value) => kv.put(id, value, { expirationTtl: 3 * 24 * 3600 }),
  list: async (prefix, limit) => (await Promise.all((await kv.list({ prefix, limit })).keys.map(async (k) => ({ id: k.name, value: await kv.get(k.name) })))).filter((l): l is { id: string; value: string } => l.value !== null),
  remove: async (ids) => { await Promise.all(ids.map((id) => kv.delete(id))) },
})
export default { fetch: (request: Request, env: Env) => letterbox.fetch(request, { box: box(env.LETTERS), officeKey: env.OFFICE_KEY, officeSign: env.OFFICE_SIGN, verifyToken: env.WHATSAPP_VERIFY }) }
