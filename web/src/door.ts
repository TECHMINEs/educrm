import { bytes, random, toB64, toSign } from '../../core/crypto.ts'

/** How the screens talk to the office. Every request is signed with the key of this computer. */
declare const __DEMO__: boolean
export const isDemo = __DEMO__
declare const __REVISION__: string
/** Which commit this was built from, so that anybody can compare the demo with the code. */
export const revision = __REVISION__
export type Send = (
  method: string,
  path: string,
  headers: Record<string, string>,
  body: string,
) => Promise<{ status: number; text: string }>
export type Captured = { path: string; headers: Record<string, string> }
export class Stopped extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

let send: Send = async (method, path, headers, body) => {
  const res = await fetch(path, {
    method,
    headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body } : {}),
    cache: 'no-store',
    // Whoever gets no answer in this time shouldn't trust the screen any longer.
    signal: AbortSignal.timeout(path === '/api/pulse' ? 6000 : 60_000),
  })
  return { status: res.status, text: await res.text() }
}
export const useDoor = (other: Send) => {
  send = other
}

type Device = { id: number; name: string; key: CryptoKey }
let device: Device | null = null
export const thisDevice = () => device

const store = <T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) =>
  new Promise<T>((done, fail) => {
    const open = indexedDB.open(isDemo ? 'educrm-demo' : 'educrm', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('device')
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const r = work(open.result.transaction('device', mode).objectStore('device'))
      r.onsuccess = () => {
        done(r.result)
        open.result.close()
      }
      r.onerror = () => {
        fail(r.error)
        open.result.close()
      }
    }
  })
/** The computers of the guided story live in frames of one page. Each keeps its key to itself, and only while it is shown. */
let kept = true
export const keepNothing = () => {
  kept = false
}
export async function loadDevice() {
  if (!kept) return device
  try {
    device = (await store<Device | undefined>('readonly', (s) => s.get('this'))) ?? null
  } catch {
    device = null
  }
  return device
}
export async function forgetDevice() {
  device = null
  try {
    await store('readwrite', (s) => s.delete('this'))
  } catch {
    /* nothing was kept */
  }
}

const sign = async (key: CryptoKey, message: string) =>
  toB64(
    new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(message) as BufferSource)),
  )

/** Makes a key that the browser will use but never hand over, and has the office remember its public half. */
export async function registerDevice(code: string, setup?: object) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const publicKey = toB64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
  const r = await send(
    'POST',
    setup ? '/api/setup' : '/api/register',
    {},
    JSON.stringify({ ...setup, code, publicKey, proof: await sign(pair.privateKey, `register\n${code}`) }),
  )
  const data = JSON.parse(r.text)
  if (r.status !== 200) throw new Stopped(r.status, data.code, data.message)
  device = { id: data.id, name: data.name, key: pair.privateKey }
  if (!kept) return device
  try {
    await store('readwrite', (s) => s.put(device, 'this'))
  } catch {
    /* a private window: works until it closes */
  }
  return device
}

/** Tells the screens whether the office server can be reached. */
let there = true
const online = (yes: boolean) => {
  if (yes !== there) {
    there = yes
    dispatchEvent(new CustomEvent('educrm-online', { detail: yes }))
  }
}

let onStop: (e: Stopped) => void = () => {}
export const whenStopped = (f: typeof onStop) => {
  onStop = f
}

async function signed(method: string, path: string, body: string) {
  const time = String(Date.now()),
    once = toB64(random(12))
  const headers: Record<string, string> = {}
  if (device)
    Object.assign(headers, {
      'x-device': String(device.id),
      'x-time': time,
      'x-once': once,
      'x-signature': await sign(device.key, toSign({ method, path, time, once, body })),
    })
  return headers
}
export async function ask<T = any>(method: 'GET' | 'POST', path: string, data?: object): Promise<T> {
  const body = data ? JSON.stringify(data) : ''
  let r: Awaited<ReturnType<Send>>
  try {
    r = await send(method, path, await signed(method, path, body), body)
  } catch {
    online(false)
    throw new Stopped(
      0,
      'offline',
      method === 'GET'
        ? 'The office server doesn’t answer.'
        : 'The office server doesn’t answer. Look at the timeline before you do this again: it may have arrived.',
    )
  }
  online(true)
  let answer: any
  try {
    answer = JSON.parse(r.text)
  } catch {
    throw new Stopped(r.status, 'broken', 'The office server did not answer properly.')
  }
  if (r.status === 200) return answer
  const e = new Stopped(r.status, answer.code, answer.message)
  // Only a closed gate shows the door. "You can't block your own computer" is an answer like any other.
  if ([401, 403].includes(e.status) && ['network', 'device', 'person', 'idle', 'guessing', 'session'].includes(e.code))
    onStop(e)
  throw e
}
export const get = <T = any>(path: string) => ask<T>('GET', path)
export const post = <T = any>(path: string, data: object = {}) => ask<T>('POST', path, data)
/** A real request, sent once and kept, for the break-in room. */
export async function recordOne(): Promise<Captured> {
  const headers = await signed('GET', '/api/me', '')
  await send('GET', '/api/me', headers, '')
  return { path: '/api/me', headers }
}
