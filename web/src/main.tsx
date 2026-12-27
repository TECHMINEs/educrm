import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/ibm-plex-sans/index.css'
import '@fontsource/ibm-plex-serif/500.css'
import '@fontsource/ibm-plex-sans-devanagari/400.css'
import '@fontsource/ibm-plex-sans-devanagari/600.css'
import './style.css'
import { App, Bar, Front } from './app.tsx'
import { get, keepNothing, post, registerDevice, useDoor } from './door.ts'
import { steadyPresses } from './touch.ts'
import type { DemoTools } from '../../demo/office.ts'
declare const __DEMO__: boolean

let tell: (part: number) => void = () => {},
  size: (count: number) => void = () => {}
function Opening() {
  const [part, set] = useState(0),
    [count, setCount] = useState(420),
    [stuck, setStuck] = useState(false)
  useEffect(() => {
    tell = set
    size = setCount
  }, [])
  // If nothing moves for ten seconds, say so and offer the way out.
  useEffect(() => {
    setStuck(false)
    const t = setTimeout(() => setStuck(true), 10_000)
    return () => clearTimeout(t)
  }, [part])
  const filed = Math.round(part * count)
  return (
    // The same frame as the page that follows, so that nothing jumps when the office is ready.
    <div className="frame">
      <Bar />
      <main className="door">
        <Front />
        <div className="doorcard">
          <h1>Opening a practice office in this tab</h1>
          <p>{`${count} made-up students are being filed, encrypted and logged, here in your browser.`}</p>
          <progress className="opening" value={part} aria-label="Opening" />
          <p className="hint" role="status">
            {stuck ? 'Nothing has moved for ten seconds.' : part ? `${filed} of ${count} filed` : 'Loading'}
          </p>
          {stuck && (
            <button className="main" onClick={() => location.reload()}>
              Open it again
            </button>
          )}
        </div>
      </main>
    </div>
  )
}
steadyPresses()
const root = createRoot(document.getElementById('root')!)
/** A frame of the guided story: a whole computer of its own, in the office that the page around it runs. */
const seat = new URLSearchParams(location.search).get('seat'),
  host = __DEMO__ && seat && window.parent !== window ? (window.parent as { educrm?: DemoTools }).educrm : undefined
if (host) {
  const s = host.seat(seat!)
  document.documentElement.dataset.seat = ''
  keepNothing()
  useDoor(s.send)
  void registerDevice(s.code).then(async () => {
    const be = async (person: number) => {
      window.name = String(person)
      await post('/api/login', { person, password: 'practice' })
      dispatchEvent(new Event('educrm-switched'))
    }
    if (window.name) await be(Number(window.name))
    Object.assign(window, { seat: { be, post, get } })
    root.render(<App seat />)
  })
} else if (__DEMO__) {
  root.render(<Opening />)
  setTimeout(
    () =>
      void import('../../demo/office.ts')
        .then((d) =>
          d.startDemo(
            (part) => tell(part),
            (count) => size(count),
          ),
        )
        .then(
          (demo) => {
            sessionStorage.removeItem('tries')
            Object.assign(window, { educrm: demo })
            root.render(<App demo={demo} />)
          },
          (e) => {
            // A file that did not arrive is the usual reason, on a weak connection. Twice it simply tries again.
            const tries = Number(sessionStorage.getItem('tries') ?? 0)
            if (tries < 2) {
              sessionStorage.setItem('tries', String(tries + 1))
              setTimeout(() => location.reload(), 600 * (tries + 1))
              return
            }
            sessionStorage.removeItem('tries')
            console.error(e)
            root.render(
              <main className="door">
                <div className="doorcard">
                  <h1>The practice office could not open</h1>
                  <p>
                    A part of it did not arrive. Check the connection and open it again. If that doesn’t help, the
                    browser may be too old: a current Chrome, Edge, Firefox or Safari works.
                  </p>
                  <button className="main" onClick={() => location.reload()}>
                    Open it again
                  </button>
                </div>
              </main>,
            )
          },
        ),
    30,
  )
} else root.render(<App />)
