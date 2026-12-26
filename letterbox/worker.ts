import { DurableObject } from 'cloudflare:workers'
import { letterbox, type Box } from './app.ts'

/** Cloudflare Workers, free plan. One small object keeps the locked letters until the office has them, three days at most. */
type Env = {
  LETTERS: DurableObjectNamespace<Letters>
  OFFICE_KEY: string
  OFFICE_SIGN: string
  WHATSAPP_VERIFY: string
  COLLEGE?: string
  COURSES?: string
  CONTACT?: string
}
const threeDays = 3 * 24 * 3600 * 1000

export class Letters extends DurableObject<Env> {
  private sql = this.ctx.storage.sql
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS letters (id TEXT PRIMARY KEY, value TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID',
    )
  }
  async put(id: string, value: string) {
    this.sql.exec('INSERT OR REPLACE INTO letters VALUES (?,?,?)', id, value, Date.now())
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + threeDays)
  }
  async list(prefix: string, limit: number, after = '') {
    return this.sql
      .exec<{ id: string; value: string }>(
        'SELECT id, value FROM letters WHERE id >= ? AND id > ? AND id < ? ORDER BY id LIMIT ?',
        prefix,
        after,
        prefix + '\uffff',
        limit,
      )
      .toArray()
  }
  async remove(ids: string[]) {
    for (const id of ids) this.sql.exec('DELETE FROM letters WHERE id = ?', id)
  }
  async alarm() {
    this.sql.exec('DELETE FROM letters WHERE at < ?', Date.now() - threeDays)
    if (this.sql.exec('SELECT 1 FROM letters LIMIT 1').toArray().length)
      await this.ctx.storage.setAlarm(Date.now() + 24 * 3600 * 1000)
  }
}
export default {
  fetch(request: Request, env: Env) {
    const letters = env.LETTERS.get(env.LETTERS.idFromName('office'))
    const box: Box = {
      put: (id, value) => letters.put(id, value),
      list: (prefix, limit, after) => letters.list(prefix, limit, after),
      remove: (ids) => letters.remove(ids),
    }
    return letterbox.fetch(request, {
      box,
      officeKey: env.OFFICE_KEY,
      officeSign: env.OFFICE_SIGN,
      verifyToken: env.WHATSAPP_VERIFY,
      college: env.COLLEGE,
      courses: env.COURSES?.split(',')
        .map((c) => c.trim())
        .filter(Boolean),
      contact: env.CONTACT,
    })
  },
}
