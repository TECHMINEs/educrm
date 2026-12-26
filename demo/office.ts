import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { makeApp } from '../core/app.ts'
import { random } from '../core/crypto.ts'
import type { Db } from '../core/db.ts'
import { Office } from '../core/office.ts'
import { seeding } from '../core/seed.ts'
import { forgetDevice, registerDevice, thisDevice, useDoor } from '../web/src/door.ts'

/** The public demo: the same office program, running inside the browser tab instead of on the office computer. Nothing is sent anywhere. */
export type DemoTools = { moveTo: (place: 'office' | 'home' | 'phone') => Promise<void> }

export async function startDemo(progress: (part: number) => void): Promise<DemoTools> {
  const sqlite3 = await sqlite3InitModule()
  const raw = new sqlite3.oo1.DB(':memory:'),
    ready = new Map<string, any>(),
    columns = new Map<any, string[]>()
  // Asking for the column names once for each statement, not for each row, makes the opening a good deal faster.
  const row = (s: any) => {
    let names = columns.get(s)
    if (!names) columns.set(s, (names = s.getColumnNames([]) as string[]))
    const values = s.get([]),
      out: any = {}
    for (let i = 0; i < names.length; i++) out[names[i]!] = values[i]
    return out
  }
  const bound = (sql: string, values: unknown[]) => {
    let s = ready.get(sql)
    if (!s) {
      s = raw.prepare(sql)
      ready.set(sql, s)
    }
    s.reset()
    s.clearBindings()
    if (values.length) s.bind(values.map((v) => (v === undefined ? null : v)))
    return s
  }
  const db: Db = {
    run(sql, ...values) {
      const s = bound(sql, values)
      while (s.step()) {
        /* a statement may answer with rows */
      }
      s.reset()
    },
    get(sql, ...values) {
      const s = bound(sql, values)
      const found = s.step() ? row(s) : undefined
      s.reset()
      return found
    },
    all(sql, ...values) {
      const s = bound(sql, values),
        rows: any[] = []
      while (s.step()) rows.push(row(s))
      s.reset()
      return rows
    },
  }
  const clock = { at: Date.now() }
  const office = new Office({
    db,
    key: random(32),
    now: () => clock.at || Date.now(),
    settings: { practice: true, network: ['192.168.1.0/24'] },
  })
  let shown = performance.now()
  for (const part of seeding(office, clock))
    if (performance.now() - shown > 60) {
      progress(part)
      await new Promise((r) => setTimeout(r, 0))
      shown = performance.now()
    }
  progress(1)
  clock.at = 0
  office.deliver = (out, eventId) => {
    setTimeout(() => office.sent(eventId, `practice-${eventId}`), 0)
    // A made-up student has the phone in hand.
    if (['whatsapp', 'sms', 'email'].includes(out.channel))
      for (const [status, ms] of [
        ['delivered', 1500],
        ['read', 4000],
      ] as const)
        if (status !== 'read' || out.channel === 'whatsapp')
          setTimeout(() => office.status({ channel: out.channel, providerId: `practice-${eventId}`, status }), ms)
  }
  office.wake = (ms) => void setTimeout(() => office.retry(), ms + 50)
  setInterval(() => office.retry(), 3000)
  const app = makeApp(office)
  let session: string | undefined,
    address = '192.168.1.24'
  useDoor(async (method, path, headers, body) => {
    const res = await app.fetch(new Request(`https://office${path}`, { method, headers, ...(body ? { body } : {}) }), {
      address,
      session,
      setSession: (t) => {
        session = t ?? undefined
      },
    })
    return { status: res.status, text: await res.text() }
  })
  await forgetDevice()
  const register = () => registerDevice(office.makeDeviceCode('Counter 13', null))
  await register()
  return {
    async moveTo(place) {
      address = place === 'home' ? '103.21.58.14' : place === 'phone' ? '192.168.1.87' : '192.168.1.24'
      session = undefined
      if (place === 'phone') await forgetDevice()
      else if (!thisDevice()) await register()
    },
  }
}
