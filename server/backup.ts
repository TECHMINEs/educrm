import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gcm } from '@noble/ciphers/aes.js'
import { random } from '../core/crypto.ts'
import type { openDb } from './sqlite.ts'

/** One locked copy a day, the last 14 kept. `second` is a folder on another drive: a copy beside the data dies with the same disk. Open it with `npm start -- --restore <file>` and the office key. */
export function backUp(db: ReturnType<typeof openDb>, key: Uint8Array, folder: string, day: string, second = '') {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const plain = join(folder, `.${day}.tmp`)
  rmSync(plain, { force: true })
  try {
    db.raw.exec(`VACUUM INTO '${plain.replaceAll("'", "''")}'`)
    const nonce = random(12)
    const locked = Buffer.concat([nonce, gcm(key, nonce).encrypt(readFileSync(plain))])
    put(folder, day, locked)
    // The other drive is never made up: if it isn't plugged in, a new folder in its place would only look like a backup.
    if (second) {
      if (!existsSync(second)) throw new Error('The drive for the second copy is not there')
      put(second, day, locked)
    }
  } finally {
    rmSync(plain, { force: true })
  }
}
/** Written under another name first, so that a power cut never leaves half a backup in the place of a whole one. */
function put(folder: string, day: string, locked: Uint8Array) {
  const name = join(folder, `educrm-${day}.locked`)
  writeFileSync(`${name}.part`, locked, { mode: 0o600 })
  renameSync(`${name}.part`, name)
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
