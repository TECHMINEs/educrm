import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytes, fromB64, random, toB64 } from '../core/crypto.ts'
import { publicOf } from '../core/seal.ts'

/** The office key. Without it the data file is unreadable, so it is kept in its own place and never in a backup. */
export function officeKey(path: string): { key: Uint8Array; made: boolean } {
  if (existsSync(path)) return { key: fromB64(readFileSync(path, 'utf8').trim()), made: false }
  const key = random(32)
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  writeFileSync(path, toB64(key) + '\n', { mode: 0o600, flag: 'wx' })
  chmodSync(path, 0o600)
  return { key, made: true }
}
/** Two pairs for the letterbox: one opens letters, one proves that the office is asking. */
export function letterKeys(key: Uint8Array) {
  const make = (purpose: string) => hkdf(sha256, key, undefined, bytes(`educrm/1/${purpose}`), 32)
  const open = make('letters open'),
    sign = make('letters sign')
  return { open, sign, openPublic: publicOf(open), signPublic: publicOf(sign) }
}
