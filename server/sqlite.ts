import { DatabaseSync, type StatementSync } from 'node:sqlite'
import type { Db } from '../core/db.ts'

export function openDb(path: string): Db & { close: () => void; raw: DatabaseSync } {
  const raw = new DatabaseSync(path)
  raw.exec(
    'PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON; PRAGMA busy_timeout = 4000',
  )
  const ready = new Map<string, StatementSync>()
  const statement = (sql: string) => {
    let s = ready.get(sql)
    if (!s) {
      s = raw.prepare(sql)
      ready.set(sql, s)
    }
    return s
  }
  return {
    raw,
    close: () => raw.close(),
    run: (sql, ...values) => void statement(sql).run(...(values as any[])),
    get: (sql, ...values) => statement(sql).get(...(values as any[])) as any,
    all: (sql, ...values) => statement(sql).all(...(values as any[])) as any,
  }
}
