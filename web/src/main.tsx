import { createRoot } from 'react-dom/client'
import '@fontsource-variable/ibm-plex-sans/index.css'
import '@fontsource/ibm-plex-sans-devanagari/400.css'
import '@fontsource/ibm-plex-sans-devanagari/600.css'
import './style.css'
import { App } from './app.tsx'
declare const __DEMO__: boolean

const root = createRoot(document.getElementById('root')!)
if (__DEMO__) {
  root.render(
    <main className="door">
      <div className="doorcard">
        <p className="mark">
          <img src="./icon.svg" alt="" width="34" height="34" />
          EduCRM
        </p>
        <h1>Opening a practice office in this tab</h1>
        <p>420 made-up students are being filed, encrypted and logged. It takes a few seconds.</p>
        <div className="loading">
          <i />
          <i />
          <i />
        </div>
      </div>
    </main>,
  )
  setTimeout(
    () =>
      void import('../../demo/office.ts')
        .then((d) => d.startDemo())
        .then(
          (demo) => root.render(<App demo={demo} />),
          (e) => {
            console.error(e)
            root.render(
              <main className="door">
                <div className="doorcard">
                  <h1>The practice office could not open</h1>
                  <p>This browser may be too old. Please try a current Chrome, Edge, Firefox or Safari.</p>
                </div>
              </main>,
            )
          },
        ),
    30,
  )
} else root.render(<App />)
