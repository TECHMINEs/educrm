import { createServer } from 'node:https'
import { X509Certificate } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, normalize, resolve } from 'node:path'
import { networkInterfaces } from 'node:os'
import { serve } from '@hono/node-server'
import { generate } from 'selfsigned'
import { makeApp } from '../core/app.ts'
import { clearOut, openParcel } from '../core/law.ts'
import { Office, day, minute, type Settings } from '../core/office.ts'
import type { Config } from '../core/channels/index.ts'
import { isOpen } from '../core/hours.ts'
import { backUp, keepSince, readSince, restore } from './backup.ts'
import { passOn } from '../core/passon.ts'
import { catchUp, decisions } from '../core/since.ts'
import { letterKeys, officeKey } from './keys.ts'
import { Post } from './post.ts'
import { openDb } from './sqlite.ts'

/**
 * The office server: one program on one computer in the office.
 *   npm start                 the office, over https, for the office network. The first time, it helps to set itself up
 *   npm run practice          made-up students, on this computer only
 */
const has = (flag: string) => process.argv.includes(flag)
const after = (flag: string) => {
  const i = process.argv.indexOf(flag)
  return i < 0 ? undefined : process.argv[i + 1]
}
const practice = has('--practice')
const folder = resolve(process.env.EDUCRM_DATA ?? (practice ? 'data/practice' : 'data/office'))
const keyPath = resolve(process.env.EDUCRM_KEY ?? join(folder, '..', `${practice ? 'practice' : 'office'}.key`))
// Other accounts on this computer read nothing: no file that is made from here on, and not this folder, also if it is older.
process.umask(0o077)
mkdirSync(folder, { recursive: true, mode: 0o700 })
chmodSync(folder, 0o700)

type File = {
  port?: number
  settings?: Partial<Settings>
  letterbox?: string
  channels?: Config
  secondBackup?: string
}
const stop = (...lines: string[]): never => {
  console.error(`\n  ${lines.join('\n  ')}\n`)
  process.exit(1)
}
const settingsPath = join(folder, 'settings.json')
const file: File = (() => {
  if (!existsSync(settingsPath)) return {}
  try {
    return JSON.parse(readFileSync(settingsPath, 'utf8'))
  } catch (error) {
    return stop(
      `There is a typing mistake in ${settingsPath}.`,
      (error as Error).message.split('\n')[0]!,
      'Often it is a comma too many or a missing quotation mark. EduCRM has changed nothing.',
    )
  }
})()
// It can hold the passwords of providers.
if (existsSync(settingsPath)) chmodSync(settingsPath, 0o600)
const dataPath = join(folder, 'educrm.db')
// Never make a new key for data that already has one: nobody could read the old data, and the new data would not fit it.
if (!existsSync(keyPath) && (existsSync(dataPath) || after('--restore')))
  stop(
    `The office key is not at ${keyPath}.`,
    'EduCRM does not start without it, and has changed nothing.',
    'Is the drive with the key plugged in? Otherwise put your copy of the key there.',
  )
const { key, made } = officeKey(keyPath)
const letters = letterKeys(key)

/** From outside, a wrong key and a damaged file look the same. Neither changes anything, and whoever stands there needs a sentence and no code. */
const opened = <T>(name: string, open: () => T): T => {
  try {
    return open()
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    return stop(
      code === 'EEXIST'
        ? 'There is an office in this folder already.'
        : code === 'ENOENT'
          ? `${name} is not there.`
          : `${name} can’t be opened. Is it the key of this office, and is the file whole?`,
      'Nothing was changed.',
    )
  }
}
if (after('--restore')) {
  const copy = resolve(after('--restore')!),
    backupKey = new (await import('../core/crypto.ts')).Keys(key).backup,
    // `--since <folder>`: where the newest list of decisions lies, if it isn't beside this copy.
    since = opened('The list of later decisions', () =>
      readSince(backupKey, dirname(copy), ...(after('--since') ? [resolve(after('--since')!)] : [])),
    )
  opened('This backup', () => restore(copy, backupKey, dataPath))
  // What this copy doesn't know is entered again. What nobody noted is for a person, so the office starts without sending.
  const back = new Office({ db: openDb(dataPath), key }),
    c = catchUp(back, since)
  back.restored(basename(copy), c)
  console.log(`Restored to ${folder}`)
  console.log(
    c.knownTo
      ? `Entered again from the decisions noted until ${new Date(c.knownTo).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}: ${(
          [
            [c.stops, 'refusal', 'refusals'],
            [c.deletions, 'deletion', 'deletions'],
            [c.wrong, 'wrong number', 'wrong numbers'],
            [c.computers, 'blocked computer', 'blocked computers'],
            [c.people, 'person who left', 'people who left'],
          ] as const
        )
          .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
          .join(', ')}.`
      : 'There was no file with later decisions beside this copy. Every STOP and deletion since then has to be entered by hand.',
  )
  console.log('Nothing is sent until a manager has looked at it on the page Security.')
  process.exit()
}
if (has('--letterbox-keys')) {
  console.log(`OFFICE_KEY=${letters.openPublic}\nOFFICE_SIGN=${letters.signPublic}`)
  process.exit()
}

const db = openDb(dataPath)
const clock = { at: 0 }
const office = new Office({
  db,
  key,
  now: () => clock.at || Date.now(),
  settings: {
    practice,
    outside: Boolean(file.letterbox),
    ...file.settings,
    ...(practice && !file.settings?.network ? { network: ['127.0.0.1/32', '::1/128'] } : {}),
  },
})
if (!office.keyFits())
  stop(
    `The key at ${keyPath} belongs to another office.`,
    'EduCRM does not start with it, and has changed nothing.',
    'Put your copy of the right key there.',
  )
/** The training office brings its own people, students and answers. A real office never loads that part of the program. */
const trainer = practice
  ? { ...(await import('../core/seed.ts')), ...(await import('../core/practice-reply.ts')) }
  : undefined
const empty = !db.get('SELECT 1 FROM people LIMIT 1')
if (empty && trainer) {
  clock.at = Date.now()
  trainer.seed(office, clock, Number(after('--students') ?? 420))
  clock.at = 0
}
if (has('--seed-only')) {
  console.log(`Made-up students: ${db.get('SELECT count(*) AS n FROM students')!.n}, in ${folder}`)
  process.exit()
}

const post = new Post(office, file.channels ?? {}, file.letterbox ?? '', letters, practice)
if (trainer) {
  // The made-up students read what they get, and write back.
  const send = office.deliver,
    opened = Date.now()
  office.deliver = (out, eventId) => {
    send(out, eventId)
    if (office.connected[out.channel] !== 'on') trainer.otherSide(office, out, eventId, opened)
  }
}
if (file.letterbox) {
  let news = Date.now()
  const collect = async () => {
    // Every two seconds while something is going on, every five in a quiet hour, twice a minute while the office is closed.
    // The free relay allows 100,000 requests a day; asking every two seconds around the clock would use 43,200 of them.
    let wait = Date.now() - news < 5 * minute ? 2000 : isOpen(office.settings.hours, Date.now()) ? 5000 : 30_000
    try {
      const n = await post.collect()
      if (n) news = Date.now()
      if (n >= 12) wait = 0
      else if (n) wait = 2000
    } catch (error) {
      wait = 15_000
      console.error((error as Error).message)
      office.collected = { ...office.collected, problem: (error as Error).message.slice(0, 160) }
    }
    setTimeout(collect, wait)
  }
  void collect()
}
const retry = () => {
  try {
    office.retry()
    office.giveWaiting()
    passOn(office)
  } catch (error) {
    console.error('Retry:', (error as Error).message)
  }
}
office.wake = (ms) => void setTimeout(retry, ms + 50)
// Whatever goes wrong with one message, the other counsellors go on working.
process.on('unhandledRejection', (error) => console.error('Not handled:', (error as Error)?.message ?? error))
void office.log.checkSlowly(office.now)
setInterval(() => void office.log.checkSlowly(office.now), 60 * minute)
setInterval(retry, 10_000)
if (!practice) {
  const daily = () => {
    clearOut(office)
    db.run("DELETE FROM letters WHERE at < ? AND state <> 'kept'", Date.now() - 7 * 24 * 60 * minute)
    try {
      backUp(db, office.keys.backup, join(folder, 'backups'), new Date().toISOString().slice(0, 10), file.secondBackup)
      office.backedUp()
    } catch (error) {
      office.backedUp((error as Error).message)
      console.error('Backup:', (error as Error).message)
    }
  }
  setTimeout(daily, 10_000)
  setInterval(daily, 6 * 60 * minute)
  let noted = ''
  const note = () => {
    try {
      noted = keepSince(decisions(office), office.keys.backup, join(folder, 'backups'), file.secondBackup, noted)
    } catch (error) {
      console.error('Decisions since the backup:', (error as Error).message)
    }
  }
  // Not before the first backup, and then every ten seconds: a refusal is on both drives almost as soon as it is said.
  setTimeout(() => setInterval(note, 10_000), 10_000)
}

// For the Data Protection Board or a court: what was put away for a year after a deletion. Only here, never on a screen of EduCRM.
if (after('--put-away')) {
  const parcel = openParcel(office, after('--put-away')!)
  console.log(parcel ?? 'Nothing is put away under this number.')
  process.exit()
}

const app = makeApp(office),
  web = resolve(process.env.EDUCRM_WEB ?? (practice ? 'dist-training' : 'dist'))
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webmanifest': 'application/manifest+json',
}
/** The page may load and talk to nothing but this server, so a script that slips in has nowhere to send anything. */
const safe: Record<string, string> = {
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'self' blob: data:; manifest-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'camera=(self), microphone=(self), geolocation=(), clipboard-read=()',
}
/** The networks that this computer is in, to choose from at the first start. */
const ranges = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && !a.internal && a.family === 'IPv4' && a.cidr)
  .map((a) => {
    const [ip, size] = a!.cidr!.split('/') as [string, string],
      keep = Number(size)
    const n = ip.split('.').reduce((x, y) => x * 256 + Number(y), 0),
      base = Math.floor(n / 2 ** (32 - keep)) * 2 ** (32 - keep)
    return `${[24, 16, 8, 0].map((s) => Math.floor(base / 2 ** s) % 256).join('.')}/${size}`
  })
const secure = !practice
const cookieName = secure ? '__Host-educrm' : 'educrm'
/** Counts while reading, because the length that a sender announces can be left out or wrong. */
async function readUpTo(request: Request, limit: number): Promise<string | null> {
  const reader = request.body?.getReader(),
    parts: Uint8Array[] = []
  let size = 0
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      void reader.cancel()
      return null
    }
    parts.push(value)
  }
  return Buffer.concat(parts).toString('utf8')
}
async function answer(request: Request, bindings: any): Promise<Response> {
  const url = new URL(request.url)
  // The address of the connection itself. A forwarded address in a header could be made up, so it is never read.
  const address: string = bindings.incoming.socket.remoteAddress ?? ''
  const headers = new Headers(safe)
  if (secure) headers.set('strict-transport-security', 'max-age=31536000')
  if (url.pathname.startsWith('/api/')) {
    const origin = request.headers.get('origin')
    if (origin && new URL(origin).host !== request.headers.get('host'))
      return new Response('No', { status: 403, headers })
    // A stranger's request is refused before a single byte of it is read.
    if (!office.onOfficeNetwork(address)) {
      headers.set('content-type', 'application/json')
      return new Response(
        JSON.stringify(url.pathname === '/api/hello' ? { inside: false } : office.stranger(address)),
        { status: url.pathname === '/api/hello' ? 200 : 403, headers },
      )
    }
    const body =
      request.method === 'GET' || request.method === 'HEAD'
        ? undefined
        : await readUpTo(
            request,
            (url.pathname === '/api/files' || /^\/api\/students\/\d+\/recording$/.test(url.pathname)) &&
              office.knowsDevice(request.headers.get('x-device'))
              ? 7_000_000
              : 100_000,
          )
    if (body === null) return new Response('Too long', { status: 413, headers })
    const session = request.headers
      .get('cookie')
      ?.split(/;\s*/)
      .find((c) => c.startsWith(`${cookieName}=`))
      ?.slice(cookieName.length + 1)
    let cookie: string | undefined
    const res = await app.fetch(
      new Request(url, { method: request.method, headers: request.headers, ...(body ? { body } : {}) }),
      {
        address,
        session,
        ranges,
        setSession: (t) => {
          cookie = `${cookieName}=${t ?? ''}; Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}; Max-Age=${t ? 43200 : 0}`
        },
      },
    )
    for (const [k, v] of res.headers) headers.set(k, v)
    if (cookie) headers.append('set-cookie', cookie)
    return new Response(res.body, { status: res.status, headers })
  }
  if (!office.onOfficeNetwork(address))
    return new Response('EduCRM opens only on the office network.', { status: 403, headers })
  const wanted = normalize(decodeURIComponent(url.pathname)),
    // Installed, the practice office has a name of its own, and nobody takes it for the real one.
    file =
      wanted === '/' ? 'index.html' : practice && wanted === '/office.webmanifest' ? 'practice.webmanifest' : wanted,
    path = join(web, file)
  if (!path.startsWith(web) || !existsSync(path) || !extname(path))
    return new Response('Nothing is here.', { status: 404, headers })
  headers.set('content-type', types[extname(path)] ?? 'application/octet-stream')
  headers.set('cache-control', wanted.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
  return new Response(readFileSync(path), { headers })
}

/** Inside the app nobody sees this window, so the app is told what stands in it. The setup code goes only to the program that started this one. */
const tell = (x: { addresses?: string[]; certificate?: string; code?: string; letterbox?: [string, string] }) =>
  (process as { parentPort?: { postMessage(x: object): void } }).parentPort?.postMessage(x)
const port = Number(process.env.PORT ?? file.port ?? (practice ? 4600 : 4443))
const busy = (error: NodeJS.ErrnoException) =>
  error.code === 'EADDRINUSE'
    ? stop(
        `Port ${port} is taken. EduCRM probably runs already, in another window.`,
        'Close that window first, or choose another port in the settings file.',
      )
    : stop(error.message)
if (practice)
  serve({ fetch: answer, port, hostname: '127.0.0.1' }, () => {
    console.log(
      `\n  EduCRM, practice office: http://localhost:${port}\n  Everyone's password: ${trainer!.practicePassword}`,
    )
    const code = db.get(
      "SELECT 1 FROM devices WHERE public_key NOT LIKE 'made-up%' AND hidden = 0 AND blocked_at IS NULL",
    )
      ? ''
      : office.makeDeviceCode('This computer', null)
    if (code) console.log(`  First, register this browser with: ${code}\n`)
    tell({ code })
  }).on('error', busy)
else {
  const certPath = join(folder, 'office-certificate.pem'),
    certKey = join(folder, 'office-certificate.key')
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((a) => a && !a.internal && a.family === 'IPv4')
    .map((a) => a!.address)
  // Made again two weeks before it runs out.
  const fits = () => Date.parse(new X509Certificate(readFileSync(certPath)).validTo) > Date.now() + 14 * day
  if (!existsSync(certPath) || !fits()) {
    const until = new Date()
    until.setFullYear(until.getFullYear() + 2)
    const pem = await generate([{ name: 'commonName', value: 'EduCRM office' }], {
      keySize: 2048,
      algorithm: 'sha256',
      notAfterDate: until,
      extensions: [
        { name: 'basicConstraints', cA: false },
        {
          name: 'subjectAltName',
          altNames: [
            { type: 2, value: 'localhost' },
            { type: 2, value: 'educrm.local' },
            ...['127.0.0.1', ...addresses].map((ip) => ({ type: 7 as const, ip })),
          ],
        },
      ],
    } as any)
    writeFileSync(certPath, pem.cert)
    writeFileSync(certKey, pem.private, { mode: 0o600 })
  }
  serve(
    {
      fetch: answer,
      port,
      hostname: '0.0.0.0',
      createServer,
      serverOptions: { cert: readFileSync(certPath), key: readFileSync(certKey) },
    },
    () => {
      console.log(`\n  EduCRM is open for ${office.settings.network.join(', ')}`)
      for (const a of ['localhost', ...addresses]) console.log(`    https://${a}:${port}`)
      if (made)
        console.log(
          `  The office key is new: ${keyPath}\n  Copy it to a safe place now. Without it, no backup can be opened.`,
        )
      const first = office.firstComputer(),
        fresh = first === 'Server',
        code = first ? office.makeDeviceCode(first, null) : ''
      tell({
        addresses,
        certificate: readFileSync(certPath, 'utf8'),
        code,
        // Both are public: the letterbox locks with one, and knows the office by the other.
        letterbox: [letters.openPublic, letters.signPublic],
      })
      if (fresh)
        console.log(
          `\n  Set the office up now, on this computer: https://localhost:${port}\n  The browser warns once, because this office makes its own certificate.\n  Code: ${code} (ten minutes; start again for a new one)`,
        )
      else if (code)
        console.log(`  Register ${office.paused ? 'this' : 'the first'} computer with: ${code} (ten minutes)`)
    },
  ).on('error', busy)
}
