/**
 * A first day in the real office, not in training, from an empty folder and over its own https: set up, a team, a course, a counsellor, a
 * visitor, a note, a document, a stage, the server gone and back. In a folder of its own that nobody else uses. Needs Chrome and `npm run build`.
 * With a folder behind it, pictures are kept: npm run first-day -- shots
 */
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import { chromium } from 'playwright-core'

const out = process.argv[2],
  dir = fs.mkdtempSync(os.tmpdir() + '/office-day-')
if (out) fs.mkdirSync(out, { recursive: true })
let failed = false
const run = () => {
  const s: ChildProcess & { said?: string } = spawn(process.execPath, ['server/main.ts'], {
    env: { ...process.env, PORT: '4797', EDUCRM_DATA: dir + '/office', EDUCRM_KEY: dir + '/office.key' },
  })
  s.said = ''
  for (const o of [s.stdout, s.stderr]) o!.on('data', (d) => (s.said += d))
  return s
}
const until = async (f: () => boolean) => {
  for (let i = 0; i < 80 && !f(); i++) await new Promise((r) => setTimeout(r, 100))
}
let srv = run()
await until(() => /Code: /.test(srv.said!))
const b = await chromium.launch({ channel: 'chrome' }),
  say = (n: string, ok = true, m = '') => {
    if (!ok) failed = true
    console.log(ok ? '✔' : '✖', n, m)
  },
  url = 'https://localhost:4797'
const c = await b.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    ignoreHTTPSErrors: true,
  }),
  p = await c.newPage()
p.setDefaultTimeout(7000)
p.on('pageerror', (e) => say('no errors in the browser', false, e.message))
const pw = 'Test-' + Math.random().toString(36).slice(2) + '-9x',
  shot = async (n: string) => {
    if (out) await p.screenshot({ path: `${out}/day-${n}.png` })
  },
  page = async (h: string) => {
    await p.evaluate((x) => (location.hash = '#/' + x), h)
    await p.waitForTimeout(450)
  }
let step = ''
try {
  step = 'setup'
  await p.goto(`${url}/#code=${/Code: (\S+)/.exec(srv.said!)![1]}`)
  await p.getByLabel('Your college').fill('Fictional College, Pune')
  await p.getByLabel(/^Your name/).fill('Test Manager')
  await p.getByLabel(/^A password/).fill(pw)
  await p.getByRole('button', { name: 'Open the office' }).click()
  await p.getByText('Set up the office').waitFor()
  say('set up, with the code filled in')
  step = 'team'
  await page('staff')
  await p.getByRole('button', { name: 'Team', exact: true }).click()
  await p.locator('dialog input').fill('Commerce')
  await p.locator('dialog button.main').click()
  await p.getByRole('heading', { name: 'Commerce' }).waitFor()
  say('a team')
  step = 'course'
  await page('settings')
  await p.getByRole('link', { name: 'Courses and fees' }).click()
  const sec = p.locator('.settings section:not([hidden])').first()
  await sec
    .getByRole('button', { name: /course/i })
    .first()
    .click()
  await p.getByLabel('Course', { exact: true }).last().fill('BBA')
  await p.getByLabel('Fee for a year').last().fill('₹1,00,000')
  await p.getByLabel('Eligibility').last().fill('50% in Class 12')
  await shot('courses')
  await p.getByRole('button', { name: /^Save/ }).first().click()
  await p.locator('.savebar').waitFor({ state: 'detached' })
  say('a course with its fee')
  step = 'person'
  await page('staff')
  await p.getByRole('button', { name: 'Person', exact: true }).click()
  const d = p.locator('dialog')
  await d.getByLabel('Name', { exact: true }).fill('First Counsellor')
  await d.getByRole('button', { name: 'BBA' }).click()
  await d.getByLabel(/^First password/).fill(pw)
  await shot('person')
  await d.getByRole('button', { name: 'Save' }).click()
  await d.waitFor({ state: 'detached' })
  say('a counsellor')
  step = 'sign in'
  await p.getByRole('button', { name: 'Lock' }).click()
  await p.getByRole('heading', { name: 'Sign in' }).waitFor()
  await shot('signin')
  await p.getByLabel('Your name').selectOption({
    label: await p.locator('.entrycard option').filter({ hasText: 'First Counsellor' }).first().innerText(),
  })
  await p.getByLabel('Password', { exact: true }).fill('wrong-password')
  await p.getByRole('button', { name: 'Sign in' }).click()
  await p.locator('.problem, .notice').first().waitFor()
  say(
    'a wrong password is refused, in words',
    true,
    (await p.locator('.problem, .notice').first().innerText()).slice(0, 90),
  )
  await p.getByLabel('Password', { exact: true }).fill(pw)
  await p.getByRole('button', { name: 'Sign in' }).click()
  await p.locator('main#page h1').waitFor()
  await p.waitForTimeout(600)
  await shot('first')
  step = 'walk-in'
  const w = p.locator('dialog')
  await p.locator('.walkinbutton').click()
  await w.getByLabel('Name', { exact: true }).fill('Zubin Mistry')
  await w.getByLabel('Phone', { exact: true }).fill('98000 00001')
  await w.getByLabel('City').fill('Pune')
  await w.getByLabel('Likes to speak').selectOption('English')
  await w.getByLabel('What do they want?').fill('What is the fee for BBA?')
  await w.getByLabel('Call', { exact: true }).check()
  await w.getByLabel('Age').selectOption('adult')
  await w.getByRole('button', { name: 'Save and find a counsellor' }).click()
  await w.getByText('Please send them to First Counsellor').waitFor()
  await w.getByRole('button', { name: 'Open the file' }).click()
  await p.getByRole('heading', { name: 'Zubin Mistry' }).waitFor()
  await p.waitForTimeout(400)
  await shot('file')
  const text = await p.locator('.student').innerText()
  say(
    'a visitor is in the list, and the number is masked',
    !/98000 ?00001/.test(text) &&
      /•/.test(await p.evaluate(() => document.querySelector('.student')!.textContent ?? '')),
  )
  step = 'note'
  await p
    .locator('.composer select')
    .first()
    .selectOption('note')
    .catch(async () => {})
  const area = p.locator('.write textarea')
  await area.fill('Came with the father. Wants the hostel list.')
  await shot('note')
  await p.locator('.composer button.main').last().click()
  await p.locator('.timeline').getByText('Came with the father').first().waitFor()
  await p.waitForTimeout(500)
  say('a note is saved, and the box is empty', (await area.inputValue()) === '')
  step = 'plan'
  if (await p.locator('.acts .onlymedium').isVisible()) await p.locator('.acts .onlymedium').click()
  await p.locator('.file').getByText('Class 10 marksheet').click()
  await p.waitForTimeout(500)
  say('a document is ticked', /1 of 4/.test(await p.locator('.file').innerText()))
  await p.locator('.stagepick').selectOption('Contacted')
  await p.waitForTimeout(500)
  say('the stage moves', /Next: Counselled/.test(await p.locator('.file').innerText()))
  await shot('plan')
  step = 'password'
  await p.locator('.account > button').click()
  await shot('account')
  await p.getByRole('button', { name: /password/i }).click()
  const own = p.locator('dialog'),
    fresh = `${pw}-new`
  await own.locator('input[type=password]').nth(0).fill(pw)
  await own.locator('input[type=password]').nth(1).fill(fresh)
  if ((await own.locator('input[type=password]').count()) > 2)
    await own.locator('input[type=password]').nth(2).fill(fresh)
  await shot('password')
  await own.locator('button.main').click()
  await own.waitFor({ state: 'detached' })
  say('everybody can change their own password')
  for (const h of ['week', 'stages', 'students']) {
    await page(h)
    await shot(h)
  }
  say(
    'no training anywhere',
    !/made up|practice|Things to try|Break-in/i.test(await p.evaluate(() => document.body.textContent ?? '')),
  )
  step = 'restart'
  srv.kill()
  await new Promise((r) => srv.once('exit', r))
  await p.waitForTimeout(4500)
  say('without the office the screen is covered', !/Zubin/.test(await p.locator('body').innerText()))
  await shot('covered')
  srv = run()
  await until(() => /is open for/.test(srv.said!))
  await p.waitForTimeout(1500)
  await p.reload()
  await p.locator('main#page h1, .entrycard h1').first().waitFor()
  await page('students')
  await p.getByText('Zubin Mistry').first().waitFor()
  say('after a restart everything is there')
  say(
    'the records on the disk are not readable',
    !['educrm.db', 'educrm.db-wal'].some(
      (f) =>
        fs.existsSync(`${dir}/office/${f}`) &&
        /Zubin|9800000001|hostel list/.test(fs.readFileSync(`${dir}/office/${f}`, 'latin1')),
    ),
  )
} catch (e) {
  say('stopped at ' + step, false, (e as Error).message.split('\n').slice(0, 3).join(' '))
  await shot('stopped')
} finally {
  await b.close()
  srv.kill()
}
process.exitCode = failed ? 1 : 0
