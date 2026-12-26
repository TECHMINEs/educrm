import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gcm } from '@noble/ciphers/aes.js'
import { random } from '../core/crypto.ts'
import type { openDb } from './sqlite.ts'

/** One locked copy a day, the last 14 kept. Open it with `npm start -- --restore <file>` and the office key. */
export function backUp(db: ReturnType<typeof openDb>, key: Uint8Array, folder: string, day: string) {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const plain = join(folder, `.${day}.tmp`)
  rmSync(plain, { force: true })
  try {
    db.raw.exec(`VACUUM INTO '${plain.replaceAll("'", "''")}'`)
    const nonce = random(12)
    writeFileSync(
      join(folder, `educrm-${day}.locked`),
      Buffer.concat([nonce, gcm(key, nonce).encrypt(readFileSync(plain))]),
      { mode: 0o600 },
    )
  } finally {
    rmSync(plain, { force: true })
  }
  for (const old of readdirSync(folder)
    .filter((f) => /^educrm-\d{4}-\d\d-\d\d\.locked$/.test(f))
    .sort()
    .slice(0, -14))
    rmSync(join(folder, old))
}
export function restore(file: string, key: Uint8Array, to: string) {
  const all = new Uint8Array(readFileSync(file))
  writeFileSync(to, gcm(key, all.subarray(0, 12)).decrypt(all.subarray(12)), { mode: 0o600, flag: 'wx' })
}
