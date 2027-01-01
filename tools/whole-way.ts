/** The whole way in, with two real browsers: a student outside, the letterbox, the office server and a counsellor at a registered computer. */
import { specimen } from '../core/specimen.ts'
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
const shots = process.argv[2],
  folder = mkdtempSync(join(tmpdir(), 'educrm-way-')),
  data = join(folder, 'data'),
  letterboxUrl = process.env.LETTERBOX ?? 'http://localhost:4700'
mkdirSync(data)
const env = {
    ...process.env,
    EDUCRM_DATA: data,
    EDUCRM_KEY: process.env.WAY_KEY ?? join(folder, 'way.key'),
    PORT: '4698',
  },
  running: ChildProcess[] = []
const run = (args: string[], more = {}) => {
  const p = spawn(process.execPath, args, { env: { ...env, ...more } })
  running.push(p)
  return p
}
const text = (p: ChildProcess, until: RegExp) =>
  new Promise<string>((ok, no) => {
    let s = ''
    p.stdout!.on('data', (d) => {
      s += d
      if (until.test(s)) ok(s)
    })
    p.stderr!.on('data', (d) => {
      s += d
    })
    p.on('exit', () => (until.test(s) ? ok(s) : no(new Error(s))))
  })
const check = (what: string, ok: boolean) => {
  console.log(ok ? '✔' : '✖', what)
  if (!ok) process.exitCode = 1
}
try {
  writeFileSync(join(data, 'settings.json'), JSON.stringify({ letterbox: letterboxUrl }))
  const keys = await text(run(['server/main.ts', '--practice', '--letterbox-keys']), /OFFICE_SIGN=\S+/)
  const [, OFFICE_KEY] = /OFFICE_KEY=(\S+)/.exec(keys)!,
    [, OFFICE_SIGN] = /OFFICE_SIGN=(\S+)/.exec(keys)!
  if (!process.env.LETTERBOX)
    await text(run(['letterbox/local.ts'], { OFFICE_KEY, OFFICE_SIGN, PORT: '4700' }), /student's page/)
  const code = /with: (\S+)/.exec(await text(run(['server/main.ts', '--practice']), /with: \S+/))![1]!
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  const office = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(),
    student = await (await browser.newContext({ viewport: { width: 420, height: 860 } })).newPage(),
    errors: string[] = []
  for (const p of [office, student]) p.on('pageerror', (e) => errors.push(e.message))
  await office.goto('http://localhost:4698/')
  await office.getByLabel('Code from the manager').fill(code)
  await office.getByRole('button', { name: 'Register' }).click()
  await office.locator('.who button').first().click()
  await office.locator('.queue li').first().waitFor()
  check('a real browser registers with a code and signs in', true)
  const key = await office.evaluate(
    () =>
      new Promise<string>((done) => {
        const r = indexedDB.open('educrm', 1)
        r.onsuccess = () => {
          const g = r.result.transaction('device').objectStore('device').get('this')
          g.onsuccess = () =>
            crypto.subtle.exportKey('jwk', g.result.key).then(
              () => done('copied'),
              (e) => done(e.name),
            )
        }
      }),
  )
  check('the key of this computer cannot be copied out', key === 'InvalidAccessError')
  const sent: string[] = []
  student.on('request', (r) => {
    if (r.method() === 'POST') sent.push(r.postData() ?? '')
  })
  await student.goto(letterboxUrl)
  await student.getByLabel('Your name').fill('Zubin Mistry')
  // A number for a way that is taken back again goes nowhere.
  await student.getByLabel('WhatsApp').check()
  await student.getByLabel('Phone', { exact: true }).fill('98003 12345')
  await student.getByLabel('WhatsApp').uncheck()
  await student.getByLabel('City').fill('Gurgaon')
  await student
    .getByLabel('Your question')
    .fill('Is the hostel full? Call nau aath do do teen teen char char paanch paanch')
  await student.getByRole('button', { name: 'I agree, send my question' }).click()
  await student.getByText('Choose at least one way').waitFor()
  check('nothing is ticked beforehand, and nothing is sent without a choice', sent.length === 0)
  await student.getByLabel('Chat on this page').check()
  await student.getByLabel('Video').check()
  await student.getByRole('button', { name: 'I agree, send my question' }).click()
  await student.getByText('Please say whether you are 18 or older').waitFor()
  check('nobody is taken for an adult or a child without having said so', sent.length === 0)
  await student.getByLabel('18 or older').check()
  if (shots) await student.screenshot({ path: join(shots, 'student-form.png'), fullPage: true })
  await student.getByRole('button', { name: 'I agree, send my question' }).click()
  await student.getByText('Sent for collection').waitFor()
  check(
    'what the student sends is locked before it leaves their browser',
    sent.length === 1 && !/Zubin|98003|hostel/i.test(sent[0]!),
  )
  await office.getByRole('button', { name: 'Manager' }).click()
  await office.waitForTimeout(3500)
  await office.goto('http://localhost:4698/#/students')
  await office.getByLabel('Find a student').fill('Zubin')
  await office.getByRole('link', { name: 'Zubin Mistry' }).click()
  await office.getByText('Is the hostel full?').waitFor()
  const page = await office.locator('.student').innerText()
  check(
    'it reaches one timeline, with the number in words hidden',
    /number hidden/.test(page) && !/nau aath/.test(page),
  )
  await student.getByText('The office has your question').waitFor({ timeout: 20000 })
  check('the student reads “the office has it” only after the office has it', true)
  await office.getByLabel('Your message').fill('Hi Zubin, there are rooms left.')
  await office.getByRole('button', { name: 'Send', exact: true }).click()
  await student.getByText('there are rooms left').waitFor({ timeout: 15000 })
  check('the answer appears on the student’s page', true)
  // How far she is comes up on her own page, and a photo goes back from there, locked.
  await office.locator('.stagepick').selectOption('Documents')
  await student.getByText('0 of 4 documents are in order').waitFor({ timeout: 20000 })
  const before = sent.length
  await student
    .getByLabel('Class 12 marksheet')
    .setInputFiles({ name: 'marks.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(specimen, 'base64') })
  await student.getByText('Sent. We check it').waitFor({ timeout: 15000 })
  await office.locator('.timeline .photo').last().waitFor({ timeout: 15000 })
  check(
    'a marksheet goes from the student’s page into the timeline, locked on the way',
    sent.length > before && !/marksheet/i.test(sent.slice(before).join('')),
  )
  await office.getByRole('button', { name: 'Video', exact: true }).click()
  // The student joins from the message itself, as they would.
  await student.getByRole('button', { name: 'Join the video call' }).click()
  const playing = (p: typeof office) =>
    p
      .waitForFunction(
        () => {
          const v = document.querySelectorAll('video')[0]
          return v && v.videoWidth > 0 && v.currentTime > 0
        },
        undefined,
        { timeout: 30000 },
      )
      .then(
        () => true,
        () => false,
      )
  check('video runs between the two browsers', (await Promise.all([playing(office), playing(student)])).every(Boolean))
  if (shots) await office.screenshot({ path: join(shots, 'video-call.png') })
  check(`no errors in either browser ${errors.join('; ')}`, errors.length === 0)
  await browser.close()
} finally {
  for (const p of running) p.kill()
  setTimeout(() => rmSync(folder, { recursive: true, force: true }), 300)
}
