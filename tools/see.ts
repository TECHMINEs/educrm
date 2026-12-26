/** Opens the built demo in a real Chrome with a pretend camera and tries the parts that need one. For the builder, not for the office. */
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
const outside: string[] = []
page.on('request', (r) => { if (!r.url().startsWith('http://localhost') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()) })
const t = Date.now()
await page.goto(process.argv[2] ?? 'http://localhost:4620/')
await page.locator('.who button').first().waitFor()
console.log('ready after ms', Date.now() - t)
await page.locator('.who button').first().click()
await page.getByRole('button', { name: 'Be the student' }).click()
await page.getByRole('button', { name: 'Video', exact: true }).click()
await page.getByRole('button', { name: 'Join the video call' }).click()
await page.waitForTimeout(3500)
console.log('video playing on both sides', await page.evaluate(() => [...document.querySelectorAll('video')].map((v) => `${v.videoWidth}x${v.videoHeight} ${v.paused ? 'paused' : 'playing'}`)))
await page.screenshot({ path: process.argv[3] ?? '/tmp/video.png' })
console.log('errors', errors, 'outside requests', outside)
await browser.close()
