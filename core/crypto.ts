import { gcm } from '@noble/ciphers/aes.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { hmac } from '@noble/hashes/hmac.js'
import { scrypt } from '@noble/hashes/scrypt.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { p256 } from '@noble/curves/nist.js'

const utf8 = new TextEncoder()
const text = new TextDecoder()
export const bytes = (value: string) => utf8.encode(value)
export const random = (length: number) => crypto.getRandomValues(new Uint8Array(length))

export function toB64(data: Uint8Array): string {
  let s = ''
  for (let i = 0; i < data.length; i += 8192) s += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}
export function fromB64(value: string): Uint8Array {
  const s = atob(value.replaceAll('-', '+').replaceAll('_', '/')),
    out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}
export const hash = (value: string | Uint8Array) => toB64(sha256(typeof value === 'string' ? bytes(value) : value))

/** Compares without giving away, through timing, how much of a guess was right. */
export function same(a: string, b: string): boolean {
  const x = sha256(bytes(a)),
    y = sha256(bytes(b))
  let difference = 0
  for (let i = 0; i < x.length; i++) difference |= x[i]! ^ y[i]!
  return difference === 0
}

/** One master key, and a separate key derived from it for each purpose. */
export class Keys {
  private field: Uint8Array
  private print: Uint8Array
  private chain: Uint8Array
  readonly backup: Uint8Array
  constructor(master: Uint8Array) {
    if (master.length !== 32) throw new Error('The office key must be 32 bytes')
    const key = (purpose: string) => hkdf(sha256, master, undefined, bytes(`educrm/1/${purpose}`), 32)
    this.field = key('field')
    this.print = key('print')
    this.chain = key('log')
    this.backup = key('backup')
  }
  /** `place` ties the locked text to its row, so that it can't be moved to another student's record. */
  lock(value: string, place: string): string {
    return this.lockBytes(bytes(value), place)
  }
  lockBytes(value: Uint8Array, place: string): string {
    const nonce = random(12)
    const sealed = gcm(this.field, nonce, bytes(place)).encrypt(value)
    const all = new Uint8Array(12 + sealed.length)
    all.set(nonce)
    all.set(sealed, 12)
    return `1.${toB64(all)}`
  }
  unlock(value: string, place: string): string {
    return value ? text.decode(this.unlockBytes(value, place)) : ''
  }
  unlockBytes(value: string, place: string): Uint8Array {
    const all = fromB64(value.slice(2))
    return gcm(this.field, all.subarray(0, 12), bytes(place)).decrypt(all.subarray(12))
  }
  fingerprint(kind: string, value: string): string {
    return toB64(hmac(sha256, this.print, bytes(`${kind}:${value}`)))
  }
  seal(previous: string, entry: string): string {
    return toB64(hmac(sha256, this.chain, bytes(`${previous}\n${entry}`)))
  }
}

const cost = { N: 2 ** 14, r: 8, p: 1, dkLen: 32 }
export function hidePassword(password: string): string {
  const salt = random(16)
  return `${toB64(salt)}.${toB64(scrypt(bytes(password), salt, cost))}`
}
export function passwordFits(password: string, stored: string): boolean {
  const [salt, expected] = stored.split('.') as [string, string]
  return same(toB64(scrypt(bytes(password), fromB64(salt), cost)), expected)
}

export function signatureFits(message: string, signature: string, publicKey: string): boolean {
  try {
    return p256.verify(fromB64(signature), bytes(message), fromB64(publicKey), {
      prehash: true,
      lowS: false,
      format: 'compact',
    })
  } catch {
    return false
  }
}
export function hmacHex(secret: string, body: string): string {
  return [...hmac(sha256, bytes(secret), bytes(body))].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** What a registered computer signs for each request. Both sides build it from here. */
export const toSign = (r: { method: string; path: string; time: string; once: string; body: string }) =>
  ['educrm', r.method, r.path, r.time, r.once, hash(r.body)].join('\n')
