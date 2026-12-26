import type { Db } from './db.ts'
import type { Keys } from './crypto.ts'

export type Who = { personId?: number | null; deviceId?: number | null; address?: string }
type Entry = {
  id: number
  at: number
  person_id: number | null
  device_id: number | null
  address: string
  action: string
  student_id: number | null
  detail: string
  prev: string
  seal: string
}

const written = (e: Omit<Entry, 'seal' | 'prev'>) =>
  JSON.stringify([e.id, e.at, e.person_id, e.device_id, e.address, e.action, e.student_id, e.detail])

/** Every entry is sealed together with the one before it. Change, remove or slip in an entry and the chain no longer fits. */
export class Log {
  private db: Db
  private keys: Keys
  constructor(db: Db, keys: Keys) {
    this.db = db
    this.keys = keys
  }

  write(at: number, who: Who, action: string, detail = '', studentId: number | null = null) {
    const last = this.db.get<Entry>('SELECT id, seal FROM log ORDER BY id DESC LIMIT 1')
    const entry = {
      id: (last?.id ?? 0) + 1,
      at,
      person_id: who.personId ?? null,
      device_id: who.deviceId ?? null,
      address: who.address ?? 'office server',
      action,
      student_id: studentId,
      detail,
    }
    const prev = last?.seal ?? 'start'
    this.db.run(
      'INSERT INTO log (id, at, person_id, device_id, address, action, student_id, detail, prev, seal) VALUES (?,?,?,?,?,?,?,?,?,?)',
      entry.id,
      at,
      entry.person_id,
      entry.device_id,
      entry.address,
      action,
      studentId,
      detail,
      prev,
      this.keys.seal(prev, written(entry)),
    )
    // The number of entries is sealed too, so that cutting off the end shows as well.
    const seal = this.keys.seal(prev, written(entry))
    this.db.run(
      'INSERT INTO log_head (one, entries, seal, mac) VALUES (1,?,?,?) ON CONFLICT DO UPDATE SET entries = excluded.entries, seal = excluded.seal, mac = excluded.mac',
      entry.id,
      seal,
      this.keys.seal('head', `${entry.id}:${seal}`),
    )
    return entry.id
  }
  private head(entries: number, seal: string) {
    const h = this.db.get('SELECT * FROM log_head')
    return h
      ? h.entries === entries && h.seal === seal && h.mac === this.keys.seal('head', `${entries}:${seal}`)
      : entries === 0
  }

  private known = { id: 0, seal: 'start', full: 0 }
  private broken: ReturnType<Log['check']> | null = null
  /** For pages: only what is new since the last full check. A small log is checked in full every ten minutes, a long one by `checkSlowly`. */
  quickCheck(now: number): ReturnType<Log['check']> & { full: number } {
    if (this.broken) return { ...this.broken, full: this.known.full }
    const k = this.known,
      entry = k.id ? this.db.get<Entry>('SELECT seal FROM log WHERE id = ?', k.id) : undefined
    const whole = !k.full || entry?.seal !== k.seal || (k.id < 30_000 && now - k.full > 600_000)
    const r = whole ? this.check() : this.check(k.id, k.seal)
    if (r.ok) this.known = { id: r.entries, seal: r.seal, full: whole ? now : k.full }
    return { ...r, full: this.known.full }
  }
  /** Checks everything in small pieces, so that nobody has to wait meanwhile. */
  async checkSlowly(now: () => number): Promise<void> {
    let id = 0,
      seal = 'start'
    for (;;) {
      const r = this.check(id, seal, 1500)
      if (!r.ok) {
        this.broken = r
        return
      }
      if (r.entries === id) break
      id = r.entries
      seal = r.seal
      await new Promise((done) => setTimeout(done, 15))
    }
    this.broken = null
    this.known = { id, seal, full: now() }
  }
  check(after = 0, seal = 'start', most = Infinity): { ok: boolean; entries: number; brokenAt?: number; seal: string } {
    let prev = seal,
      expected = after + 1,
      entries = after,
      from = after
    for (;;) {
      const part = this.db.all<Entry>('SELECT * FROM log WHERE id > ? ORDER BY id LIMIT 1500', from)
      if (!part.length)
        return this.head(entries, prev === 'start' ? '' : prev)
          ? { ok: true, entries, seal: prev }
          : { ok: false, entries, brokenAt: entries + 1, seal: prev }
      for (const e of part) {
        if (e.id !== expected || e.prev !== prev || this.keys.seal(prev, written(e)) !== e.seal)
          return { ok: false, entries, brokenAt: Math.min(e.id, expected), seal: prev }
        prev = e.seal
        expected++
        entries++
      }
      from = part.at(-1)!.id
      if (entries - after >= most) return { ok: true, entries, seal: prev }
    }
  }
}
