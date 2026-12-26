import { bytes, random, toB64, toSign } from '../../core/crypto.ts'
import type { DemoTools } from '../../demo/office.ts'

/** One more registered computer without a screen: its own key, its own sign-in. The guided story reads the phone and the log through it. */
export async function registerSeat(demo: DemoTools, name: string) {
  const { send, code } = demo.seat(name),
    pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const sign = async (text: string) =>
    toB64(
      new Uint8Array(
        await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, bytes(text) as BufferSource),
      ),
    )
  const made = await send(
      'POST',
      '/api/register',
      {},
      JSON.stringify({
        code,
        publicKey: toB64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
        proof: await sign(`register\n${code}`),
      }),
    ),
    id = String(JSON.parse(made.text).id)
  const ask = async (method: string, path: string, data?: object) => {
    const body = data ? JSON.stringify(data) : '',
      time = String(Date.now()),
      once = toB64(random(12))
    const r = await send(
        method,
        path,
        {
          'x-device': id,
          'x-time': time,
          'x-once': once,
          'x-signature': await sign(toSign({ method, path, time, once, body })),
        },
        body,
      ),
      answer = JSON.parse(r.text)
    if (r.status !== 200) throw new Error(answer.message)
    return answer
  }
  return { get: (path: string) => ask('GET', path), post: (path: string, data: object = {}) => ask('POST', path, data) }
}
