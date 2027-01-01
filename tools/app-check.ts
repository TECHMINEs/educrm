/**
 * The packed programs, each started with a folder and a port of its own: the office computer, a desk that joins it, a stranger with another
 * certificate, a killed office, and training. For a Mac: npm run app -- --out <folder>, the same with --training, then npm run app-check -- <folder>
 */
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import { chromium, type Browser, type Page } from 'playwright-core'

const [apps = 'app/release', out] = process.argv.slice(2)
if (out) fs.mkdirSync(out, { recursive: true })
let failed = false
const shot = async (p: Page, n: string) => {
  if (out) await p.screenshot({ path: `${out}/${n}.png` })
}
const say = (n: string, ok: boolean, more = '') => {
  if (!ok) failed = true
  console.log(ok ? '✔' : '✖', n, more)
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function start(kind: 'office' | 'training', dir: string, port: number, cdp: number, pick = '') {
  const name = kind === 'office' ? 'EduCRM Office' : 'EduCRM Training',
    bin = `${apps}/${kind}/mac-${process.arch}/${name}.app/Contents/MacOS/${name}`
  const p = spawn(bin, [`--remote-debugging-port=${cdp}`], {
    env: { ...process.env, EDUCRM_APP_TEST: dir, EDUCRM_APP_PORT: String(port), EDUCRM_APP_PICK: pick },
    stdio: 'pipe',
  })
  let log = ''
  p.stderr.on('data', (d) => (log += d))
  p.stdout.on('data', (d) => (log += d))
  let b: Browser | null = null
  for (let i = 0; i < 60 && !b; i++) {
    await wait(250)
    b = await chromium.connectOverCDP(`http://127.0.0.1:${cdp}`).catch(() => null)
  }
  if (!b) throw new Error('no window: ' + log.slice(-600))
  let page: Page | undefined
  for (let i = 0; i < 40 && !page; i++) {
    page = b.contexts()[0]?.pages()[0]
    await wait(150)
  }
  if (!page) throw new Error('no window')
  page.setDefaultTimeout(12000)
  return {
    pid: p.pid,
    page,
    stop: async () => {
      await b!.close().catch(() => {})
      p.kill()
      await wait(700)
    },
    log: () => log,
  }
}
const spokenOf = (print: string) => print.slice(0, 24).match(/.{4}/g)!.join(' ')
const tmp = (n: string) => fs.mkdtempSync(os.tmpdir() + `/educrm-app-${n}-`)
const started: Awaited<ReturnType<typeof start>>[] = []
try {
  await Promise.all([
    (async () => {
      const dir = tmp('office'),
        o = await start('office', dir, 4743, 9341)
      started.push(o)
      const p = o.page
      await p.getByText('What is this computer?').waitFor()
      await shot(p, 'app-1-choose')
      await p.getByText('The office computer', { exact: true }).click()
      await p.getByText('Set up your office').waitFor()
      say('the office starts inside the app, and its page opens without a warning', true)
      const code = await p.locator('.entrycard input.code').inputValue()
      say('the first code is filled in', /^[A-Z\d-]{8,}$/.test(code))
      say('and is gone from the address', !(await p.evaluate(() => location.href)).includes('code='))
      const pw = 'Test-' + Math.random().toString(36).slice(2) + '-9x'
      await p.getByLabel('Your college').fill('Fictional College, Pune')
      await p.getByLabel(/^Your name/).fill('Test Manager')
      await p.getByLabel(/^A password/).fill(pw)
      await shot(p, 'app-2-setup')
      await p.getByRole('button', { name: 'Open the office' }).click()
      await p.locator('main#page h1').waitFor()
      await wait(500)
      await shot(p, 'app-3-office')
      say('set up and signed in', true)
      // Whatever the computer itself is set to: the window and the program's own pages look like the office.
      await p.emulateMedia({ colorScheme: null })
      const isDark = () => p.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches),
        first = await isDark()
      await p.getByRole('button', { name: 'Dark appearance' }).click()
      await wait(600)
      const then = await isDark()
      await p.getByRole('button', { name: 'Light appearance' }).click()
      await wait(600)
      say(
        'the program is light at first, follows the office into the dark and back',
        !first && then && !(await isDark()),
      )
      say('no training route', (await p.evaluate(async () => (await fetch('/api/attacks')).status)) !== 200)
      say(
        'no node in the page',
        await p.evaluate(() => typeof process === 'undefined' && typeof require === 'undefined'),
      )
      say(
        'the page of the office can’t use the program’s own functions',
        await p.evaluate(() =>
          (window as any).app
            ? (window as any).app.leave().then(
                () => false,
                () => true,
              )
            : true,
        ),
      )
      const kept = JSON.parse(fs.readFileSync(dir + '/app.json', 'utf8'))
      say('the certificate of the office is remembered', kept.mode === 'host' && /^[0-9A-F]{64}$/.test(kept.print))
      say(
        'the records and the key lie in the app’s folder, for this account only',
        (fs.statSync(dir + '/office').mode & 0o77) === 0 &&
          fs.existsSync(dir + '/office/office.key') &&
          fs.existsSync(dir + '/office/data/educrm.db'),
      )
      // a desk joins
      const deskDir = tmp('desk'),
        d = await start('office', deskDir, 4744, 9342)
      started.push(d)
      const q = d.page
      await q.getByText('A desk', { exact: true }).click()
      await q.getByLabel('Address of the office computer').fill('127.0.0.1:4799')
      await q.getByRole('button', { name: 'Find the office' }).click()
      await q.getByText('No office answers there').waitFor()
      say('a wrong address says so', true)
      await q.getByLabel('Address of the office computer').fill('127.0.0.1:4743')
      await q.getByRole('button', { name: 'Find the office' }).click()
      await q.getByText('Is this your office?').waitFor()
      const shown = (await q.locator('.code').innerText()).replaceAll(' ', '')
      say('the desk shows the same security code as the office computer', kept.print.startsWith(shown), shown)
      await shot(q, 'app-4-compare')
      await q.getByRole('button', { name: 'The codes are the same' }).click()
      await q.getByText('Register this computer').waitFor()
      say('the desk opens the office and has to be registered', true)
      await shot(q, 'app-5-desk')
      await d.stop()
      // a stranger with another certificate at the same address
      fs.writeFileSync(
        deskDir + '/app.json',
        JSON.stringify({ mode: 'desk', address: '127.0.0.1:4743', print: 'A'.repeat(64) }),
      )
      const e = await start('office', deskDir, 4744, 9343)
      started.push(e)
      await e.page.getByText('The office doesn’t answer').waitFor()
      say('another certificate at the same address does not open', true)
      await shot(e.page, 'app-6-gone')
      await e.stop()
      await p.evaluate(() => ((window as any).writing = 'half a sentence'))
      const kid = execFileSync('ps', ['-axo', 'pid=,ppid=,command='])
        .toString()
        .split('\n')
        .find((l) => l.includes('NodeService') && l.trim().split(/\s+/)[1] === String(o.pid))
      process.kill(Number(kid!.trim().split(/\s+/)[0]), 'SIGKILL')
      await wait(300)
      const down = await p
        .evaluate(() =>
          fetch('/').then(
            () => false,
            () => true,
          ),
        )
        .catch(() => true)
      await wait(5000)
      await p.locator('main#page h1, .entrycard h1').first().waitFor()
      say(
        'the office was killed, and is open again by itself',
        down && (await p.evaluate(() => fetch('/').then((r) => r.ok))),
      )
      say(
        'and the page, with what was being written in it, was never closed',
        (await p.evaluate(() => (window as any).writing)) === 'half a sentence',
      )
      // What the menu opens: the program's own page about this computer, and the guides.
      const own = `file://${encodeURI(`${apps.startsWith('/') ? '' : `${process.cwd()}/`}${apps}/office/mac-${process.arch}/EduCRM Office.app/Contents/Resources/app.asar/start.html`)}#about`
      await p.goto(own)
      await p.getByRole('heading', { name: 'This office computer' }).waitFor()
      await p.getByText('For whoever connects WhatsApp').click()
      const about = await p.locator('#card').innerText()
      say(
        'it shows its address, its security code and the two public keys of the letterbox',
        /:4743/.test(about) &&
          about.includes(spokenOf(kept.print)) &&
          /OFFICE_KEY\s+\S{40,}/.test(about) &&
          /OFFICE_SIGN\s+\S{40,}/.test(about),
      )
      await shot(p, 'app-10-about')
      const opened = p.context().waitForEvent('page')
      await p.getByRole('button', { name: 'Read how' }).click()
      const book = await opened
      await book.getByRole('heading', { name: 'The letterbox' }).waitFor()
      await book.getByRole('link', { name: 'The first shift' }).click()
      await book.getByRole('heading', { name: 'Lesson 1: answer one of three questions' }).waitFor()
      say('the guides open in the program', !(await book.evaluate(() => 'app' in window)))
      await shot(book, 'app-11-guides')
      await o.stop()
      const again = await start('office', dir, 4743, 9341)
      started.push(again)
      await again.page.getByRole('heading', { name: 'Sign in' }).waitFor()
      say('after a restart the same office is there', true)
      await shot(again.page, 'app-7-signin')
      // The office makes its copy ten seconds after a start.
      const copies = `${dir}/office/data/backups`,
        newest = () =>
          fs.existsSync(copies) ? fs.readdirSync(copies).find((x) => /^educrm-\d.*\.locked$/.test(x)) : undefined
      for (let k = 0; k < 100 && !newest(); k++) await wait(200)
      const copy = newest() ?? ''
      say('a locked backup is made by itself', Boolean(copy))
      await again.stop()
      // The computer breaks. On another one somebody first takes the wrong key, then the right one, and the manager signs in as before.
      const wrong = `${tmp('key')}/another.key`
      fs.writeFileSync(wrong, Buffer.alloc(32, 7).toString('base64url'))
      const n = await start('office', tmp('new'), 4746, 9344, `${copies}/${copy}|${wrong}|${dir}/office/office.key`),
        m = n.page
      started.push(n)
      await m.getByRole('button', { name: 'Bring an office back from its backup' }).click()
      await m.getByText('The newest backup').click()
      await m.getByText(copy).waitFor()
      await m.getByText('The office key', { exact: true }).click()
      await m.getByText('another.key').waitFor()
      await m.getByRole('button', { name: 'Bring the office back' }).click()
      await m.getByText('Nothing was changed.').waitFor()
      const refused = await m.locator('.problem').innerText()
      say(
        'a wrong key is refused in a sentence',
        /Is it the key of this office/.test(refused) && refused.length < 160,
        refused,
      )
      await m.getByText('The office key', { exact: true }).click()
      await m.getByText('office.key').waitFor()
      await m.getByRole('button', { name: 'Bring the office back' }).click()
      await m.getByText('The office is back').waitFor()
      await shot(m, 'app-12-back')
      await m.getByRole('button', { name: 'Open the office' }).click()
      await m.getByRole('heading', { name: 'Register this computer' }).waitFor()
      await m.getByRole('button', { name: 'Register' }).click()
      await m.getByRole('heading', { name: 'Sign in' }).waitFor()
      await m.getByLabel('Your name').selectOption({ index: 1 })
      await m.getByLabel('Password', { exact: true }).fill(pw)
      await m.getByRole('button', { name: 'Sign in' }).click()
      await m.locator('main#page h1').waitFor()
      await m.evaluate(() => (location.hash = '#/security'))
      await m.getByRole('button', { name: 'Let messages go out' }).waitFor()
      await shot(m, 'app-13-held')
      say('on another computer the office comes back, the manager signs in as before, and nothing is sent yet', true)
      await n.stop()
    })(),
    (async () => {
      const t = await start('training', tmp('training'), 4745, 9351)
      started.push(t)
      const p = t.page
      await p.getByText('Whose desk is it today?').waitFor({ timeout: 30000 })
      say('training opens without a code', true)
      await shot(p, 'app-8-training')
      await p.locator('.who button').first().click()
      await p.locator('main#page h1').first().waitFor({ timeout: 15000 })
      await wait(600)
      await shot(p, 'app-9-training')
      say('the training app opens with its students', (await p.locator('.queue [data-student]').count()) > 3)
      await t.stop()
    })(),
  ])
} catch (e) {
  say('stopped', false, (e as Error).message.split('\n').slice(0, 4).join(' '))
  for (const s of started) console.log(s.log().slice(-300))
} finally {
  for (const s of started) await s.stop().catch(() => {})
}
process.exit(failed ? 1 : 0)
