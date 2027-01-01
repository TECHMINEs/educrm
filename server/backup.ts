import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gcm } from '@noble/ciphers/aes.js'
import { random } from '../core/crypto.ts'
import type { Since } from '../core/since.ts'
import type { openDb } from './sqlite.ts'

/** One locked copy a day, the last 14 kept. `second` is a folder on another drive: a copy beside the data dies with the same disk. Open it with `npm start -- --restore <file>` and the office key. */
export function backUp(db: ReturnType<typeof openDb>, key: Uint8Array, folder: string, day: string, second = '') {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const plain = join(folder, `.${day}.tmp`)
  rmSync(plain, { force: true })
  try {
    db.raw.exec(`VACUUM INTO '${plain.replaceAll("'", "''")}'`)
    const locked = lock(key, readFileSync(plain))
    put(folder, `educrm-${day}.locked`, locked)
    // The other drive is never made up: if it isn't plugged in, a new folder in its place would only look like a backup.
    if (second) {
      if (!existsSync(second)) throw new Error('The drive for the second copy is not there')
      put(second, `educrm-${day}.locked`, locked)
    }
  } finally {
    rmSync(plain, { force: true })
  }
}
const lock = (key: Uint8Array, plain: Uint8Array) => {
  const nonce = random(12)
  return Buffer.concat([nonce, gcm(key, nonce).encrypt(plain)])
}
const unlock = (key: Uint8Array, all: Uint8Array) => gcm(key, all.subarray(0, 12)).decrypt(all.subarray(12))
/** Written under another name first, so that a power cut never leaves half a backup in the place of a whole one. */
function put(folder: string, file: string, locked: Uint8Array) {
  const name = join(folder, file)
  writeFileSync(`${name}.part`, locked, { mode: 0o600 })
  renameSync(`${name}.part`, name)
  for (const old of readdirSync(folder)
    .filter((f) => /^educrm-\d{4}-\d\d-\d\d\.locked$/.test(f))
    .sort()
    .slice(0, -14))
    rmSync(join(folder, old))
}
export function restore(file: string, key: Uint8Array, to: string) {
  writeFileSync(to, unlock(key, new Uint8Array(readFileSync(file))), { mode: 0o600, flag: 'wx' })
}

const sinceFile = 'educrm-since.locked'
/**
 * The decisions since the last copy, beside the copies: written whenever there is a new one, so that a broken disk costs seconds and not a day.
 * Gives back what stands in it now. The same decisions as before are not written again.
 */
export function keepSince(now: Since, key: Uint8Array, folder: string, second = '', before = ''): string {
  // Only the time and the numbers moved on: that is worth writing once an hour, and a refusal at once.
  const { at, events, students, ...said } = now,
    mark = `${Math.floor(at / 36e5)}.${JSON.stringify(said)}`
  if (mark === before) return before
  const locked = lock(key, Buffer.from(JSON.stringify(now)))
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  put(folder, sinceFile, locked)
  if (second && existsSync(second)) put(second, sinceFile, locked)
  return mark
}
/** The newest decisions beside this copy or in one of the other folders. A file that can't be opened is worth an error, and not silence. */
export function readSince(key: Uint8Array, ...folders: string[]): Since | null {
  const found = [...new Set(folders)]
    .map((f) => join(f, sinceFile))
    .filter((f) => existsSync(f))
    .map((f) => JSON.parse(Buffer.from(unlock(key, new Uint8Array(readFileSync(f)))).toString()) as Since)
  return found.sort((a, b) => b.at - a.at)[0] ?? null
}
