/**
 * What a person sees at the desk, in a real browser: the finished demo from dist-demo and the student's page beside it, everything made up and
 * nothing sent anywhere. Needs Chrome, `npm run build` and `npm run build:demo`. With a folder behind it, pictures are kept: npm run desk -- shots
 * One part alone: npm run desk -- shots lists
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { chromium, type BrowserContext, type Page } from 'playwright-core'
import { random } from '../core/crypto.ts'
import { letterKeys } from '../server/keys.ts'

const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const root = realpathSync('dist-demo'),
  origin = 'https://educrm.invalid',
  studentUrl = 'http://localhost:4776'
const kinds: Record<string, string> = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
}
let failed = 0
const check = (what: string, ok: boolean, more: unknown = '') => {
  console.log(ok ? '✔' : '✖', what, ok ? '' : more)
  if (!ok) failed++
}
const step = async (name: string, work: () => Promise<void>) => {
  try {
    await work()
  } catch (e) {
    check(name, false, (e as Error).message.split('\n').slice(0, 4).join(' '))
  }
}
const browser = await chromium.launch({ channel: 'chrome' })
const open = async (width = 1024, height = 700, more = {}) => {
  const ctx = await browser.newContext({
    viewport: { width, height },
    serviceWorkers: 'block',
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
    reducedMotion: 'reduce',
    ...more,
  })
  ctx.setDefaultTimeout(6_000)
  // The finished files, from the disk. Every other address is refused, so nothing can leave.
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === studentUrl) return route.continue()
    const f = resolve(root, `.${url.pathname === '/' ? '/index.html' : url.pathname}`)
    if (url.origin !== origin || !existsSync(f) || !realpathSync(f).startsWith(root + sep)) return route.abort()
    return route.fulfill({ path: f, contentType: kinds[extname(f)] ?? 'application/octet-stream' })
  })
  return ctx
}
const errors: string[] = []
const page = async (ctx: BrowserContext, url: string) => {
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(url)
  return p
}
const picture = async (p: Page, name: string) => {
  if (shots) await p.screenshot({ path: join(shots, `${name}.png`) })
}
const press = (p: Page, name: string | RegExp) =>
  p
    .getByRole('button', { name, exact: typeof name === 'string' })
    .first()
    .click()
const as = async (role: string) => {
  const p = await page(await open(), origin)
  await press(p, new RegExp(`^${role}`))
  await p.locator('main#page h1').first().waitFor({ timeout: 40_000 })
  return p
}

type Seat = {
  be: (id: number) => Promise<unknown>
  get: (path: string) => Promise<unknown>
  post: (path: string, body: object) => Promise<unknown>
}
/** The demo can open a second computer of the same office in a frame. */
const atAnotherDesk = async (p: Page, work: (seat: Seat) => Promise<void>) => {
  await p.evaluate(
    () =>
      new Promise<void>((done) => {
        const f = document.createElement('iframe')
        f.id = 'other'
        f.hidden = true
        f.src = '/?seat=Counter 2'
        document.body.append(f)
        const t = setInterval(() => {
          if (!(f.contentWindow as unknown as { seat?: Seat }).seat) return
          clearInterval(t)
          done()
        }, 50)
      }),
  )
  await p.evaluate(`(${work})(document.querySelector('#other').contentWindow.seat)`)
}

/** Does anything lie over something else, or stick out? Pressing buttons doesn't notice that. */
const tidy = (p: Page, where: string) =>
  p.locator(where).evaluate((box) => {
    const parts = [...box.children].map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.height > 0),
      out = box.getBoundingClientRect(),
      wrong: string[] = []
    for (const [i, a] of parts.entries()) {
      if (a.r.right > out.right + 1 || a.r.left < out.left - 1) wrong.push(`${a.e.tagName} sticks out`)
      for (const b of parts.slice(i + 1))
        if (
          a.r.left < b.r.right - 1 &&
          b.r.left < a.r.right - 1 &&
          a.r.top < b.r.bottom - 1 &&
          b.r.top < a.r.bottom - 1
        )
          wrong.push(`${a.e.tagName} lies over ${b.e.tagName}`)
    }
    for (const e of box.querySelectorAll('button, b, small, span'))
      if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')
        wrong.push(`“${e.textContent?.slice(0, 30)}” is cut`)
    return wrong
  })

const lists = async () => {
  const p = await as('Manager'),
    only = p.getByLabel('What is open'),
    shows = async (what: string) => {
      await p.waitForFunction(
        (w) =>
          document.querySelector<HTMLSelectElement>('select[aria-label="What is open"]')?.value === w &&
          !document.querySelector('[aria-busy="true"]'),
        what,
      )
      return (await p.locator('.pager span').innerText()).replace(/.* of /, '')
    }
  await step('a list follows its address', async () => {
    const hostel = p
        .locator('.askedby li')
        .filter({ hasText: /Hostel/ })
        .first(),
      said = /([\d,]+) students?/.exec(await hostel.innerText())![1]
    await hostel.getByRole('button', { name: 'See them' }).click()
    const asks = await shows('asks:hostel')
    check('the number beside a question is the number in its list', asks === said, { asks, said })
    await p.keyboard.press('Control+k')
    await p
      .locator('li[role=option]')
      .filter({ hasText: /planned steps? (are|is) late/ })
      .first()
      .click()
    const late = await shows('overdue')
    await p.goBack()
    check('Back brings the list before, and Forward the one after', (await shows('asks:hostel')) === asks)
    await p.goForward()
    check('and both show their own students', (await shows('overdue')) === late)
    await p.getByLabel('Find a student').fill('a')
    await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'))
    check('the words of a search never stand in the address', !/text|=a\b/.test(p.url()))
    await p.locator('.students tbody tr a').first().click()
    await press(p, 'Back to the list')
    await shows('overdue')
    check('a file leads back to the same list', (await p.getByLabel('Find a student').inputValue()) === 'a')
    await only.selectOption('')
    check('choosing by hand changes the address too', !(await p.evaluate(() => location.hash)).includes('overdue'))
  })
  await step('the answer behind a question', async () => {
    await p.getByRole('link', { name: 'Overview', exact: true }).click()
    await p
      .locator('.askedby li')
      .filter({ hasText: /Hostel/ })
      .first()
      .getByRole('button', { name: /^Check the/ })
      .click()
    await p.locator('details[data-topic=hostel][open]').waitFor()
    check('“Check the answer” opens that answer', true)
    await picture(p, 'answer')
    await p.goBack()
    await p.locator('.askedby').waitFor()
    check('and Back leads to the office again', true)
  })
  await step('a list that is brought in', async () => {
    await p.goto(`${origin}/#/students`)
    await press(p, 'Bring in a list')
    const file = p.locator('input[type=file][accept*=csv]'),
      csv = (name: string, text: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) })
    await file.setInputFiles(
      csv('fair.csv', 'Name,Email,Course\nAna Rao,ana@example.com,BBA\n,noname@example.com,BBA\nRaj,,BCA'),
    )
    await p.locator('.peek').waitFor()
    const text = await p.locator('dialog').innerText()
    check('no whole address stands in the preview', !text.includes('ana@example.com') && text.includes('@example.com'))
    await p.getByLabel('Where does it come from?').fill('Practice fair')
    await p.getByLabel('Call', { exact: true }).check()
    await press(p, 'See what would happen')
    await p.locator('.rowsof').waitFor()
    check(
      'an address alone brings nobody in who only agreed to calls',
      await p.getByRole('button', { name: 'Nobody new to bring in' }).isDisabled(),
    )
    await p.getByLabel('Call', { exact: true }).uncheck()
    await p.getByLabel('Email', { exact: true }).check()
    check('another permission has to be looked at again', !(await p.locator('.rowsof').count()))
    await press(p, 'See what would happen')
    await p.locator('.rowsof .sum').waitFor()
    await picture(p, 'list')
    check(
      'every row has its line, and the lines are the list',
      /1\s*are new[\s\S]*1\s*without a name[\s\S]*1\s*without a phone[\s\S]*3\s*rows/.test(
        await p.locator('.rowsof').innerText(),
      ),
      await p.locator('.rowsof').innerText(),
    )
    await p.getByLabel(/I can show that/).check()
    await press(p, 'Take another list')
    // A slow file that somebody chose first must not come back over the one they chose after it.
    await p.evaluate(() => {
      const read = File.prototype.text
      File.prototype.text = async function () {
        if (this.name === 'slow.csv') await new Promise((r) => setTimeout(r, 900))
        return read.call(this)
      }
    })
    await file.setInputFiles(csv('slow.csv', 'Name,Email\nSlow One,slow@example.com'))
    await file.setInputFiles(csv('fast.csv', 'Name,Email\nFast One,fast@example.com'))
    await p.waitForTimeout(1300)
    const now = await p.locator('dialog').innerText()
    check('only the file that was chosen last counts', now.includes('Fast One') && !now.includes('Slow One'))
    check(
      'and nothing of the list before is left: no source, no permission',
      (await p.getByLabel('Where does it come from?').inputValue()) === '' &&
        !(await p.getByLabel('Email', { exact: true }).isChecked()),
    )
    await press(p, 'Take another list')
    await file.setInputFiles({ name: 'large.csv', mimeType: 'text/csv', buffer: Buffer.alloc(5_000_001, 32) })
    await p.getByText(/larger than 5 MB/).waitFor()
    check('a file that is too large says so, and leaves nothing to bring in', !(await p.locator('.peek').count()))
  })
}

const reply = async () => {
  const p = await as('Counsellor')
  await step('the case in short', async () => {
    await press(p, /^Ira Kapoor/)
    await p.getByRole('heading', { name: 'Ira Kapoor' }).waitFor()
    const button = p.getByRole('button', { name: 'In short' }),
      panel = p.getByRole('region', { name: 'In short' })
    await p.getByLabel('Your message').fill('नमस्ते, मैं देखती हूँ')
    await button.click()
    await panel.waitFor()
    await panel.getByRole('button', { name: 'Close' }).click()
    check('“In short” opens for a short case too', !(await panel.count()))
    check(
      'and gives the focus back, with the draft untouched',
      (await button.evaluate((b) => b === document.activeElement)) &&
        (await p.getByLabel('Your message').inputValue()) === 'नमस्ते, मैं देखती हूँ',
    )
    await p.getByLabel('Your message').fill('')
  })
  await step('an approved answer that changes while it lies in the box', async () => {
    await p.locator('.chip').filter({ hasText: 'Fees' }).first().click()
    await press(p, 'Insert reply')
    const box = p.getByLabel('Your message'),
      before = await box.inputValue()
    await box.fill(`${before} Asha`)
    // The manager changes the fees at another desk of the same office.
    await atAnotherDesk(p, async (seat) => {
      await seat.be(1)
      const { courses } = (await seat.get('/api/settings')) as { courses: { fee: string }[] }
      await seat.post('/api/settings', { courses: courses.map((c) => ({ ...c, fee: '₹1,99,000' })) })
    })
    await press(p, 'Send')
    await p.getByText(/The approved answer has changed: Fees/).waitFor()
    check('it is held back, and the box says why', (await box.inputValue()).endsWith('Asha'))
    check('Send waits for a decision', await p.getByRole('button', { name: 'Send', exact: true }).isDisabled())
    await picture(p, 'changed')
    await press(p, 'Use the new answer')
    check('one press brings the new figure', /1,99,000/.test(await box.inputValue()), await box.inputValue())
  })
}

const day = async () => {
  const p = await as('Counsellor'),
    top = p.locator('.queue > ul').first().locator('button').first(),
    line = p.locator('.nextline'),
    name = () => p.locator('.student .head h1').innerText()
  await step('the order of the day', async () => {
    await p.locator('.queue [data-student]').first().waitFor()
    await p.keyboard.press('/')
    const found = await p.locator('#hits [role=option] b').first().innerText()
    await p.keyboard.press('Escape')
    check('Find names the same next student as the list', (await top.innerText()).includes(found), found)
    const one = await name()
    await p.keyboard.press('j')
    await p.waitForFunction((n) => document.querySelector('.student .head h1')?.textContent !== n, one)
    const two = await name()
    await p.keyboard.press('k')
    await p.waitForFunction((n) => document.querySelector('.student .head h1')?.textContent === n, one)
    await p.keyboard.press('r')
    await p.keyboard.type('jk')
    check('J, K and R move and write, and in the box they are letters', (await name()) === one && two !== one)
    check('they stand in the box', (await p.getByLabel('Your message').inputValue()) === 'jk')
    await p.getByLabel('Your message').fill('')
  })
  await step('somebody at the desk', async () => {
    await press(p, 'Walk-in')
    const box = p.locator('dialog')
    await box.getByLabel(/^Name/).first().fill('Zoya Rahman')
    await box.locator('select').filter({ hasText: 'Not asked yet' }).selectOption('adult')
    await box.locator('button.main').last().click()
    await p.getByText(/S-\d+/).first().waitFor()
    await p.keyboard.press('Escape')
    const zoya = p.locator('.queue [data-why=here]').first()
    // Whoever has room gets the visitor. If it is somebody else, this desk rightly shows nothing.
    if (
      await zoya.waitFor({ timeout: 4000 }).then(
        () => true,
        () => false,
      )
    ) {
      check('a visitor stands first', (await top.innerText()).includes('Zoya'))
      await zoya.click()
      await line.getByRole('button', { name: 'Write down what was said' }).click()
      await p.getByLabel('Your message').fill('Showed her the library')
      await press(p, 'Save note')
      await p.waitForFunction(() => !document.querySelector('.queue [data-why=here]'))
      check('and leaves the top once it is written down', true)
    } else check('a visitor went to a colleague with room', true)
  })
  await step('a call that nobody takes', async () => {
    // Somebody whom the office may call, with nothing more urgent on top: the made-up students differ from day to day.
    const phone = p.locator('.student .acts').getByRole('button', { name: 'Call', exact: true }),
      line = p.locator('.nextline[data-why=late]')
    let ready = false
    for (const s of await p.locator('.queue [data-why=late]').all()) {
      const called = await s.locator('b').innerText()
      await s.click()
      await p.getByRole('heading', { name: called }).waitFor()
      ready = (await line.isVisible()) && (await phone.isEnabled())
      if (ready) break
    }
    if (!ready) return check('nobody with a late step can be called just now', true)
    const who = await name()
    await picture(p, 'line')
    await phone.click()
    await press(p, 'No answer')
    await p.locator('.nextline[data-why=again]').waitFor()
    await picture(p, 'again')
    await press(p, 'In an hour')
    await p
      .waitForFunction(
        (w) =>
          ![...document.querySelectorAll('.queue [data-why=late]')].some((b) => b.textContent!.includes(w)) &&
          [...document.querySelectorAll('.queue [data-why=planned]')].some((b) => b.textContent!.includes(w)),
        who,
      )
      .catch(() => {})
    const planned = await p.locator('.queue [data-why=planned]').allInnerTexts()
    // Late in the evening an hour from now is tomorrow, and then it leaves the list of today.
    check(
      'it is planned again, and out of the way until then',
      planned.some((x) => x.includes(who)) || new Date().getHours() === 23,
      planned,
    )
  })
}

const lead = async () => {
  const p = await as('Team')
  await step('days off', async () => {
    await press(p, 'Days off')
    const box = p.locator('dialog'),
      day = new Date(Date.now() + 5.5 * 36e5 + 3 * 864e5).toISOString().slice(0, 10)
    await box.getByLabel('Who').selectOption({ label: 'Asha Verma' })
    await box.getByLabel('First day').fill(day)
    await box.locator('[role=status]').waitFor()
    await picture(p, 'daysoff')
    await press(p, 'Write it down')
    await box.locator('.offs li').filter({ hasText: 'Asha Verma' }).waitFor()
    await p.keyboard.press('Escape')
    check('a day off stands beside the name', await p.locator('.offnext').first().isVisible())
    check(
      'and today she is still here',
      /Here/.test(await p.locator('tr').filter({ hasText: 'Asha Verma' }).innerText()),
    )
  })
  await step('new students without an answer', async () => {
    const see = p.getByRole('button', { name: 'See who would get them' })
    // How many there are depends on the hour at which the made-up office is opened.
    if (!(await see.count())) return check('no new student has waited for too long just now', true)
    await see.click()
    const plan = p.locator('dialog .moves li'),
      n = await plan.count()
    check('the plan names who goes to whom, and why', n > 0 && (await plan.first().innerText()).length > 20)
    await picture(p, 'passon')
    await p.getByRole('button', { name: /^Pass on \d+ student/ }).click()
    await see.waitFor({ state: 'detached' })
    check('one press carries out the plan that stood there', true)
  })
}

const universities = async () => {
  const p = await as('Manager'),
    sit = async (role: string) => {
      const seat = p.locator('.seats').getByRole('button', { name: role })
      await seat.click()
      await p.waitForFunction(
        (r) => document.querySelector('.seats [aria-pressed=true]')?.textContent?.includes(r),
        role,
      )
      // Whoever sits down lands on their own first page. Only then is another one opened.
      await p.waitForTimeout(400)
    }
  await step('one switch: one college, or many universities', async () => {
    check('off, no page speaks of applications', !(await p.getByRole('link', { name: 'Applications' }).count()))
    await p.goto(`${origin}/#/settings/hours`)
    await p.getByLabel('After so many office minutes').fill('20')
    await p.goto(`${origin}/#/settings/universities`)
    await p.getByLabel('This office applies at several universities').check()
    await p.getByRole('button', { name: /^Save/ }).click()
    await p.locator('.offers li').first().waitFor()
    await picture(p, 'offers')
    await sit('Counsellor')
    await p.getByRole('link', { name: 'Applications' }).waitFor()
    await sit('Manager')
    await p.goto(`${origin}/#/settings/hours`)
    check(
      'what was set is still set after somebody else sat here',
      (await p.getByLabel('After so many office minutes').inputValue()) === '20',
    )
  })
  await step('a student who applies at two universities', async () => {
    await sit('Counsellor')
    await p.getByRole('link', { name: 'Applications' }).click()
    await p.locator('.appline').waitFor()
    await picture(p, 'applications')
    await p.goto(`${origin}/#/today`)
    await press(p, /^Ira Kapoor/)
    const details = p.getByRole('button', { name: 'Details' })
    await p.getByRole('heading', { name: 'Ira Kapoor' }).waitFor()
    if (await details.isVisible()) await details.click()
    await picture(p, 'side')
    await press(p, 'Find a university')
    const box = p.locator('dialog')
    for (const name of [/BBA Sahyadri/, /BBA Kaveri/, /BBA Vindhya/]) await box.getByLabel(name).check()
    await box.locator('.sidebyside').waitFor()
    await picture(p, 'sidebyside')
    const sums = await box.locator('.sidebyside .sum td').allInnerTexts()
    check(
      'what nobody has said is “at least”, and never nothing',
      sums.some((x) => /at least/.test(x)) && !sums.some((x) => /₹0/.test(x)),
      sums,
    )
    await press(p, 'Put it into the message')
    await p.waitForFunction(() => document.querySelector<HTMLTextAreaElement>('.write textarea')?.value)
    const text = await p.getByLabel('Your message').inputValue()
    check(
      'the same sums stand in the message',
      sums.every((x) => text.includes(/₹[\d,]+/.exec(x)![0])),
      text,
    )
    await p.getByLabel('Your message').fill('')
    if (await details.isVisible()) await details.click()
    await press(p, 'Find a university')
    const row = box.locator('.offerlist li').filter({ hasText: 'BBA Sahyadri' })
    await row.getByRole('button', { name: 'Add' }).click()
    await row.getByText('In the file').waitFor()
    await p.keyboard.press('Escape')
    await p.locator('.applied li button').first().click()
    await press(p, 'Prepare the application')
    const hand = box.getByRole('button', { name: 'It is handed in' })
    await hand.waitFor()
    check('without a yes for this university nothing can be handed in', await hand.isDisabled())
    const wrong = await tidy(p, '.applied')
    check('in the file, nothing lies over anything', !wrong.length, wrong)
    await picture(p, 'application')
    await press(p, 'Write down the yes')
    await box.getByRole('button', { name: 'They took it back' }).waitFor()
    await hand.click()
    await box.getByText('Handed in', { exact: true }).first().waitFor()
    check('with it, the application goes on, and the file says so', true)
  })
}

/** Both can be put on a computer or a phone with their own name and icon. Neither keeps anything there. */
const apps = async () => {
  const folder = mkdtempSync(join(tmpdir(), 'educrm-apps-')),
    office = spawn(process.execPath, ['server/main.ts', '--practice', '--students', '12'], {
      env: { ...process.env, PORT: '4777', EDUCRM_DATA: join(folder, 'data'), EDUCRM_KEY: join(folder, 'one.key') },
    }),
    url = 'http://localhost:4777'
  try {
    const code = await new Promise<string>((ok, no) => {
      let said = ''
      office.stdout.on('data', (d) => {
        const found = /with: (\S+)/.exec((said += String(d)))
        if (found) ok(found[1]!)
      })
      office.on('exit', () => no(new Error('Port 4777 is in use')))
    })
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' })
    ctx.setDefaultTimeout(8_000)
    const p = await page(ctx, url)
    await step('the office in a window of its own', async () => {
      const cdp = await ctx.newCDPSession(p),
        m = await cdp.send('Page.getAppManifest'),
        data = JSON.parse(m.data!) as { name: string; display: string; id: string }
      check(
        'the practice office installs under its own name',
        data.name === 'EduCRM Practice' && data.display === 'standalone' && !m.errors.length,
        m.errors,
      )
      const { installabilityErrors: not } = await cdp.send('Page.getInstallabilityErrors')
      // A window of this check is private, and Chrome installs nothing from those. Everything else has to be in order.
      const other = not.filter((e) => e.errorId !== 'in-incognito')
      check('Chrome would install it', !other.length, other)
      const real = JSON.parse(readFileSync('dist/office.webmanifest', 'utf8')) as { name: string; id: string }
      check('and the real office is another app', real.name === 'EduCRM Office' && real.id !== data.id)
    })
    await step('a window that nobody looks at', async () => {
      await p.getByLabel('Code from the manager').fill(code)
      await press(p, 'Register')
      await p.locator('.who button').first().click()
      await p.locator('.queue li').first().waitFor()
      const look = (hidden: boolean) =>
        p.evaluate((h) => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
          document.dispatchEvent(new Event('visibilitychange'))
        }, hidden)
      await p.getByLabel('Your message').fill('half a sentence')
      await look(true)
      await p.locator('.covered').waitFor()
      check('shows no name, also in the overview of all windows', !(await p.locator('.queue').isVisible()))
      await p.waitForTimeout(3500)
      check('and stays covered while the office answers behind it', await p.locator('.covered').isVisible())
      await look(false)
      await p.locator('.queue li').first().waitFor()
      check(
        'when it comes back, the office is asked first, and the draft is still there',
        (await p.getByLabel('Your message').inputValue()) === 'half a sentence',
      )
      await look(true)
      await ctx.setOffline(true)
      await look(false)
      await p.getByText('The office can’t be reached').waitFor()
      check('carried out of the office, it shows nothing', !(await p.locator('.queue').count()))
      await ctx.setOffline(false)
      const kept = await p.evaluate(async () => ({
        workers: (await navigator.serviceWorker.getRegistrations()).length,
        caches: (await caches.keys()).length,
        stored: Object.keys(localStorage).sort().join(),
        session: sessionStorage.length,
        bases: (await indexedDB.databases()).map((d) => d.name).join(),
      }))
      check(
        'nothing of a student is kept on the computer',
        !kept.workers &&
          !kept.caches &&
          !kept.session &&
          kept.bases === 'educrm' &&
          !/name|student|draft/.test(kept.stored),
        kept,
      )
    })
    await ctx.close()
  } finally {
    office.kill()
    await new Promise((done) => office.once('exit', done).exitCode ?? setTimeout(done, 1500))
    rmSync(folder, { recursive: true, force: true })
  }
}

const student = async () => {
  if (!existsSync('dist-letterbox')) return check('the student’s page is built: npm run build', false)
  const keys = letterKeys(random(32)),
    box = spawn(process.execPath, ['letterbox/local.ts'], {
      env: { ...process.env, PORT: '4776', OFFICE_KEY: keys.openPublic, OFFICE_SIGN: keys.signPublic },
    })
  try {
    await new Promise<void>((ok, no) => {
      box.stdout.on('data', (d) => /student's page/.test(String(d)) && ok())
      box.on('exit', () => no(new Error('Port 4776 is in use')))
    })
    const ctx = await open(390, 844, { hasTouch: true, isMobile: true }),
      p = await page(ctx, studentUrl)
    await step('a chat on a shared phone', async () => {
      await p.getByLabel('Your name').fill('Fictional Learner')
      await p.getByLabel('Your question').fill('Is a hostel room guaranteed?')
      await p.getByLabel('Chat on this page').check()
      check(
        'only the chat: it says before that it ends with the page',
        await p.getByText('The answer then comes only here.').isVisible(),
      )
      await p.getByLabel('18 or older').check()
      await p.getByRole('button', { name: 'I agree, send my question' }).click()
      const end = p.getByRole('button', { name: 'End this chat', exact: true })
      await end.waitFor()
      check('it can be ended without opening a menu', await end.isVisible())
      const steps = p.locator('.receipt li')
      check(
        'sent is not received: nobody has collected it yet, and the page says so',
        (await steps.nth(0).getAttribute('data-done')) !== null &&
          (await steps.nth(1).getAttribute('data-done')) === null &&
          /don’t have to send it again/.test(await steps.nth(1).innerText()),
      )
      await picture(p, 'receipt')
      await ctx.setOffline(true)
      await p.getByText(/^No connection/).waitFor({ timeout: 20_000 })
      check('without a connection, the page says from when its news is', true)
      await ctx.setOffline(false)
      const cdp = await ctx.newCDPSession(p),
        m = await cdp.send('Page.getAppManifest')
      check(
        'the student’s app is an app of its own',
        JSON.parse(m.data!).id === 'educrm-student' && !m.errors.length,
        m.errors,
      )
      await p.reload()
      await p.getByText('Is a hostel room guaranteed?').waitFor()
      check('the same tab still has it after a reload', true)
      const fresh = await page(ctx, studentUrl)
      await fresh.getByLabel('Your name').waitFor()
      check('a new tab starts afresh', (await fresh.getByText('Is a hostel room guaranteed?').count()) === 0)
      // "Duplicate tab" copies the key too.
      const kept = await p.evaluate(() => Object.entries(sessionStorage)),
        twin = await page(ctx, studentUrl)
      await twin.evaluate((all) => all.forEach(([k, v]) => sessionStorage.setItem(k, v)), kept)
      await twin.reload()
      await twin.getByText('Is a hostel room guaranteed?').waitFor()
      await end.click()
      await picture(p, 'end')
      await p.getByRole('button', { name: 'End it here' }).click()
      for (const [name, x] of [
        ['this tab', p],
        ['its copy', twin],
      ] as const) {
        await x.getByLabel('Your name').waitFor()
        check(
          `after the end, ${name} is an empty form`,
          (await x.getByLabel('Your name').inputValue()) === '' &&
            (await x.evaluate(() => ['sent', 'mine', 'routes'].every((k) => !sessionStorage.getItem(k)))) &&
            !(await x.locator('body').innerText()).includes('guaranteed'),
        )
      }
      await p.goBack().catch(() => {})
      check('and Back shows nothing of it', !(await p.locator('body').innerText()).includes('guaranteed'))
    })
  } finally {
    box.kill()
  }
}
try {
  const parts = { lists, reply, day, lead, universities, apps, student },
    one = process.argv[3]
  await Promise.all(Object.entries(parts).flatMap(([name, run]) => (!one || one === name ? [run()] : [])))
  check('no errors in the browser', !errors.length, errors)
} finally {
  await browser.close()
}
process.exitCode = failed ? 1 : 0
