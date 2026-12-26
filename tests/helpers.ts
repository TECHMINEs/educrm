import { p256 } from '@noble/curves/nist.js'
import { bytes, random, toB64, toSign } from '../core/crypto.ts'
import { Office, type Settings } from '../core/office.ts'
import { makeApp, type Env } from '../core/app.ts'
import { openDb } from '../server/sqlite.ts'

export function makeOffice(settings: Partial<Settings> = {}) {
  const clock = { at: Date.UTC(2026, 11, 26, 6, 30) }
  const db = openDb(':memory:')
  const office = new Office({
    db,
    key: random(32),
    now: () => clock.at,
    settings: { network: ['192.168.1.0/24'], ...settings },
  })
  return { office, clock, db, app: makeApp(office) }
}
/** A computer with its own key, as a browser would have. */
export class Computer {
  key = p256.utils.randomSecretKey()
  id = 0
  session?: string
  address: string
  private world: ReturnType<typeof makeOffice>
  constructor(world: ReturnType<typeof makeOffice>, address = '192.168.1.20') {
    this.world = world
    this.address = address
  }
  register(name = 'Counter 1') {
    const code = this.world.office.makeDeviceCode(name, null)
    const r = this.world.office.register(
      this.address,
      code,
      toB64(p256.getPublicKey(this.key, false)),
      toB64(p256.sign(bytes(`register\n${code}`), this.key, { prehash: true })),
    )
    this.id = r.id
    return this
  }
  headers(method: string, path: string, body = '') {
    const time = String(this.world.office.now()),
      once = toB64(random(12))
    return {
      'x-device': String(this.id),
      'x-time': time,
      'x-once': once,
      'x-signature': toB64(p256.sign(bytes(toSign({ method, path, time, once, body })), this.key, { prehash: true })),
    }
  }
  async ask(
    method: string,
    path: string,
    body?: object,
    over: { headers?: Record<string, string>; address?: string; session?: string } = {},
  ) {
    const text = body ? JSON.stringify(body) : ''
    const env: Env = {
      address: over.address ?? this.address,
      session: over.session ?? this.session,
      setSession: (t) => {
        this.session = t ?? undefined
      },
    }
    const res = await this.world.app.fetch(
      new Request(`https://office${path}`, {
        method,
        headers: over.headers ?? this.headers(method, path, text),
        ...(text ? { body: text } : {}),
      }),
      env,
    )
    const raw = await res.text()
    return {
      status: res.status,
      raw,
      data: (() => {
        try {
          return JSON.parse(raw)
        } catch {
          return null
        }
      })(),
    }
  }
}
