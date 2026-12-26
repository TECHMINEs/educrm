import { gcm } from '@noble/ciphers/aes.js'
import { p256 } from '@noble/curves/nist.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytes, fromB64, random, toB64 } from './crypto.ts'

/** Locks something so that only the holder of the other key can open it. Used between a student's browser, the letterbox and the office. */
export type Sealed = { key: string; nonce: string; data: string }
const shared = (secret: Uint8Array, theirs: Uint8Array, once: Uint8Array) =>
  hkdf(sha256, p256.getSharedSecret(secret, theirs).slice(1), once, bytes('educrm/letterbox/1'), 32)

export function newPair() {
  const secret = p256.utils.randomSecretKey()
  return { secret, publicKey: toB64(p256.getPublicKey(secret, false)) }
}
export function publicOf(secret: Uint8Array) {
  return toB64(p256.getPublicKey(secret, false))
}
export function seal(publicKey: string, value: unknown): Sealed {
  const once = p256.utils.randomSecretKey(),
    key = p256.getPublicKey(once, false),
    nonce = random(12)
  return {
    key: toB64(key),
    nonce: toB64(nonce),
    data: toB64(gcm(shared(once, fromB64(publicKey), key), nonce).encrypt(bytes(JSON.stringify(value)))),
  }
}
export function unseal<T = any>(secret: Uint8Array, s: Sealed): T {
  const key = fromB64(s.key)
  return JSON.parse(new TextDecoder().decode(gcm(shared(secret, key, key), fromB64(s.nonce)).decrypt(fromB64(s.data))))
}
export const signFor = (secret: Uint8Array, message: string) =>
  toB64(p256.sign(bytes(message), secret, { prehash: true }))
