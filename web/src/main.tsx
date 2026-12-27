import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/ibm-plex-sans/index.css'
import '@fontsource/ibm-plex-serif/500.css'
import '@fontsource/ibm-plex-sans-devanagari/400.css'
import '@fontsource/ibm-plex-sans-devanagari/600.css'
import './style.css'
import { App, Bar, Choices, Front, soonOf, Strip, type Early } from './app.tsx'
import { StoryButton } from './film.tsx'
import { get, keepNothing, post, registerDevice, revision, useDoor } from './door.ts'
import { steadyPresses } from './touch.ts'
import type { DemoTools } from '../../demo/office.ts'
declare const __DEMO__: boolean

let tell: (part: number) => void = () => {},
  size: (count: number) => void = () => {}
/** What was pressed while the office was still being filed. */
let early: Early | undefined
function Opening() {
  const [part, set] = useState(0),
    [count, setCount] = useState(420),
    [pressed, press] = useState<Early>(),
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
  const choose = (what: Early) => {
    early = what
    press(what)
  }
  return (
    // The same page as the one that follows, so that nothing jumps when the office is ready.
    <div className="frame">
      <Strip />
      <Bar />
      <main className="door">
        <Front
          film={
            <StoryButton
              go={() => choose('story')}
              soon={
                pressed === 'story'
                  ? soonOf(part ? `${Math.round(part * count)} of ${count} filed` : 'Loading')
                  : undefined
              }
            />
          }
        />
        <div className="doorcard">
          <Choices
            guide={() => choose('guide')}
            pick={choose}
            early={pressed}
            filing={{
              part,
              words: part ? `${Math.round(part * count)} of ${count} filed` : 'Loading',
            }}
          />
          {stuck && (
            <div className="row">
              <p className="problem">Nothing has moved for ten seconds.</p>
              <button onClick={() => location.reload()}>Open it again</button>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
steadyPresses()
// For whoever looks after the server. It stands in no page.
document.documentElement.dataset.revision = revision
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
            root.render(<App demo={demo} early={early} />)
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
