import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  dialog,
  ipcMain,
  nativeImage,
  nativeTheme,
  powerMonitor,
  powerSaveBlocker,
  session,
  shell,
  utilityProcess,
} from 'electron'
import { X509Certificate } from 'node:crypto'
import {
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { connect } from 'node:tls'

/**
 * EduCRM as a program of its own. It is one of two things:
 *   the office computer   runs the office itself, for all the other computers in the building
 *   a desk                opens the office that runs on the office computer
 * The office's page gets no more rights here than in a browser. What the program adds: no browser to look after, no warning about
 * the certificate, because each desk knows the one certificate of its office, and a window that asks the system not to be photographed.
 */
const here = import.meta.dirname,
  { training } = JSON.parse(readFileSync(join(here, 'edition.json'), 'utf8')),
  name = training ? 'EduCRM Training' : 'EduCRM Office',
  /** Checks run with a folder and a port of their own, so that they never touch the office of this computer. */
  test = process.env.EDUCRM_APP_TEST
app.setName(name)
app.setPath('userData', test || join(app.getPath('appData'), name))
// Nobody looks into the window from outside. A check has a folder of its own, without the key of any office.
if (
  !test &&
  ['remote-debugging-port', 'remote-debugging-pipe', 'ignore-certificate-errors', 'host-rules'].some((x) =>
    app.commandLine.hasSwitch(x),
  )
)
  app.exit()
if (!app.requestSingleInstanceLock()) app.exit()

const folder = app.getPath('userData'),
  file = join(folder, 'app.json')
/** @type {{ mode?: 'host' | 'desk', address?: string, print?: string, look?: 'light' | 'dark' }} */
let kept = {}
try {
  kept = JSON.parse(readFileSync(file, 'utf8'))
} catch {
  /* the first start */
}
const keep = (x) => {
  kept = x
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  writeFileSync(`${file}.new`, JSON.stringify(x), { mode: 0o600 })
  renameSync(`${file}.new`, file)
}
/** The window, the program's own pages and the guides look like the office: light, until somebody chooses dark there. */
const theme = () => {
  nativeTheme.themeSource = kept.look === 'dark' ? 'dark' : 'light'
  return kept.look === 'dark' ? '#171d2d' : '#ffffff'
}
const port = Number(process.env.EDUCRM_APP_PORT ?? (training ? 4600 : 4443))
/** The security code of a certificate: what two people compare, once, at two screens. */
const printOf = (pem) => new X509Certificate(pem).fingerprint256.replaceAll(':', '')
const spoken = (print) => print.slice(0, 24).match(/.{4}/g).join(' ')

let server,
  open,
  problem = '',
  win,
  tray,
  quitting = false
/** When the office stopped by itself. Three times in ten minutes is a fault for a person, not for another try. */
let falls = []
/** Runs the office in a process of its own: a fault in a window never stops the office, and the other way round. */
function run() {
  if (server) return
  open = undefined
  problem = ''
  const data = join(folder, training ? 'training' : 'office')
  mkdirSync(data, { recursive: true, mode: 0o700 })
  let last = ''
  server = utilityProcess.fork(join(here, 'office', 'main.mjs'), training ? ['--practice'] : [], {
    stdio: 'pipe',
    serviceName: name,
    env: {
      ...process.env,
      EDUCRM_DATA: join(data, 'data'),
      EDUCRM_KEY: join(data, 'office.key'),
      EDUCRM_WEB: join(here, 'web'),
      PORT: String(port),
    },
  })
  // What the office says in its window goes nowhere here, except its last words if it stops.
  for (const s of [server.stdout, server.stderr]) s?.on('data', (d) => (last = (last + d).slice(-1200)))
  server.on('message', (m) => {
    open = m
    if (kept.mode === 'host' && m.certificate)
      keep({ ...kept, address: `localhost:${port}`, print: printOf(m.certificate) })
    // After a fall the page is still open, with what somebody was writing in it. It finds the office again by itself.
    if (!win?.webContents.getURL().startsWith(`${origin()}/`)) void show()
  })
  server.on('exit', () => {
    const wasOpen = Boolean(open)
    server = open = undefined
    if (quitting) return
    problem = last.trim() || 'The office stopped.'
    falls = [...falls.filter((t) => t > Date.now() - 600_000), Date.now()]
    // Other desks wait for it. If it had been open, it is opened again by itself.
    if (wasOpen && falls.length <= 3) return void setTimeout(run, 1500)
    void start('gone')
  })
}
const origin = () => (training ? `http://localhost:${port}` : `https://${kept.address}`)
const start = (why = '') => win?.loadFile(join(here, 'start.html'), { hash: why }).catch(() => {})
async function show() {
  if (!win) return
  if (!training && !kept.mode) return start()
  if ((training || kept.mode === 'host') && !open) return start('starting')
  // The code for the first computer stands behind the #, so it never leaves this computer.
  await win.loadURL(`${origin()}/${open?.code ? `#code=${open.code}` : ''}`).catch(() => {})
}
/** The same page once more, or the office, if none of its pages is open. */
const again = () => (win?.webContents.getURL().startsWith(`${origin()}/`) ? win.webContents.reload() : void show())
function make() {
  if (win) return win.show()
  win = new BrowserWindow({
    title: name,
    width: 1360,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    show: false,
    backgroundColor: theme(),
    webPreferences: {
      preload: join(here, 'preload.cjs'),
      partition: 'persist:office',
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
      spellcheck: false,
    },
  })
  // The system is asked to leave this window black on screenshots and in screen sharing. Not every tool obeys, and no program stops a camera.
  if (!training) win.setContentProtection(true)
  win.once('ready-to-show', () => win.show())
  win.on('page-title-updated', (e) => e.preventDefault())
  win.on('closed', () => (win = undefined))
  win.on('session-end', () => (quitting = true))
  const page = win.webContents
  page.setWindowOpenHandler(() => ({ action: 'deny' }))
  page.on('will-navigate', (e) => {
    if (!e.url.startsWith(`${origin()}/`)) e.preventDefault()
  })
  page.on('did-fail-load', (_, code, __, url, main) => {
    if (main && code !== -3 && !url.startsWith('file:')) void start('gone')
  })
  void show()
}
/** The guides in a window of their own. It has no rights and shows only what was packed with the program. */
let book
function guide(name = 'LAUNCH') {
  if (!/^[A-Z-]+$/.test(name)) return
  if (!book) {
    book = new BrowserWindow({
      title: 'Guides',
      width: 1080,
      height: 760,
      minWidth: 420,
      webPreferences: { partition: 'guides', sandbox: true, contextIsolation: true, devTools: !app.isPackaged },
    })
    book.on('closed', () => (book = undefined))
    book.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    book.webContents.on('will-navigate', (e) => {
      if (!e.url.startsWith('file:') || !e.url.includes('/guides/')) e.preventDefault()
    })
  }
  book.show()
  return book.loadFile(join(here, 'guides', `${name}.html`)).catch(() => {})
}
function guard() {
  const s = session.fromPartition('persist:office')
  // Only the one certificate of this office opens. A stranger's in the same network does not, whatever name it carries.
  s.setCertificateVerifyProc((r, done) => {
    const fits =
      kept.print && r.hostname === kept.address?.replace(/:\d+$/, '') && printOf(r.certificate.data) === kept.print
    done(fits ? 0 : -2)
  })
  const ours = (url) => Boolean(url) && url.startsWith(`${origin()}/`)
  // The camera and the microphone are for the video call with a student, and only for the office's own page.
  s.setPermissionRequestHandler((w, what, done, d) => done(what === 'media' && ours(d.requestingUrl ?? w.getURL())))
  s.setPermissionCheckHandler((_, what, from) => what === 'media' && ours(`${from}/`.replace(/\/\/$/, '/')))
  // No file leaves the office through this program.
  s.on('will-download', (e) => e.preventDefault())
}
/** Reads the certificate that stands at an address, without believing it. */
const look = (address) =>
  new Promise((ok, no) => {
    const [, host, p] = /^(?:https:\/\/)?([\w.-]+)(?::(\d{2,5}))?\/?$/.exec(address.trim()) ?? []
    if (!host)
      return no(new Error('Write the address as it stands on the office computer, for example 192.168.1.45:4443.'))
    const s = connect({ host, port: Number(p ?? 4443), rejectUnauthorized: false, timeout: 6000 }, () => {
      const c = s.getPeerX509Certificate()
      s.end()
      ok({
        address: `${host}:${p ?? 4443}`,
        print: c.fingerprint256.replaceAll(':', ''),
        code: spoken(c.fingerprint256.replaceAll(':', '')),
      })
    })
    const bad = () => (
      s.destroy(),
      no(
        new Error(
          'No office answers there. Is the office computer on, and is this computer in the same network? If one of the two has just asked about connections or the local network, allow it and try again.',
        ),
      )
    )
    s.on('timeout', bad)
    s.on('error', bad)
  })
/** Only the program's own page may ask for these. */
const only =
  (f) =>
  (e, ...x) => {
    if (!e.senderFrame?.url.startsWith('file:')) throw new Error('Not from here')
    return f(...x)
  }
// The office's page says only this one word, whenever its look changes.
ipcMain.on('look-is', (e, look) => {
  if (e.senderFrame !== win?.webContents.mainFrame || !['light', 'dark'].includes(look) || look === kept.look) return
  keep({ ...kept, look })
  win.setBackgroundColor(theme())
})
let seen
ipcMain.handle(
  'state',
  only(() => ({
    training,
    mode: training ? 'training' : kept.mode,
    address: kept.address,
    problem,
    running: Boolean(open),
    addresses: (open?.addresses ?? []).map((a) => `${a}:${port}`),
    code: kept.print ? spoken(kept.print) : '',
    letterbox: open?.letterbox ?? [],
    login: !test && app.getLoginItemSettings().openAtLogin,
  })),
)
ipcMain.handle(
  'host',
  only(() => {
    if (!training) keep({ look: kept.look, mode: 'host', address: `localhost:${port}` })
    run()
    stay()
    menu()
    return start('starting')
  }),
)
ipcMain.handle(
  'look',
  only(async (address) => {
    try {
      seen = await look(String(address))
      return { address: seen.address, code: seen.code }
    } catch (e) {
      return { problem: e.message }
    }
  }),
)
ipcMain.handle(
  'trust',
  only(async (address, code) => {
    if (!seen || seen.address !== address || seen.code !== code) throw new Error('Look at the code first')
    keep({ look: kept.look, mode: 'desk', address: seen.address, print: seen.print })
    menu()
    await show()
  }),
)
ipcMain.handle(
  'open',
  only(() => {
    if ((training || kept.mode === 'host') && !server) run()
    return show()
  }),
)
ipcMain.handle(
  'key',
  only(() => shell.showItemInFolder(join(folder, 'office', 'office.key'))),
)
/** In a check nobody can press in the system's own window, so the check names the files. */
const chosen = (process.env.EDUCRM_APP_PICK ?? '').split('|').filter(Boolean)
ipcMain.handle(
  'pick',
  only(async (what) => {
    if (test && chosen.length) return chosen.shift()
    const r = await dialog.showOpenDialog(win, {
      title: what === 'key' ? 'The office key' : 'The newest backup',
      properties: ['openFile'],
      filters: [
        what === 'key' ? { name: 'Office key', extensions: ['key'] } : { name: 'Backup', extensions: ['locked'] },
      ],
    })
    return r.filePaths[0] ?? ''
  }),
)
/**
 * An office comes back from its backup, only on a computer that has none yet. The key that was chosen is copied, never replaced, and the same
 * program does the work as in the terminal: it enters later refusals and deletions again, and sends nothing before a manager has looked.
 */
ipcMain.handle(
  'restore',
  only(async (copy, key) => {
    const data = join(folder, 'office'),
      own = join(data, 'office.key'),
      records = join(data, 'data', 'educrm.db')
    if (training || kept.mode || server || existsSync(records))
      return { problem: 'There is an office on this computer already. Nothing was changed.' }
    mkdirSync(data, { recursive: true, mode: 0o700 })
    const mine = !existsSync(own)
    if (mine) {
      copyFileSync(String(key), own, constants.COPYFILE_EXCL)
      chmodSync(own, 0o600)
    } else if (!readFileSync(own).equals(readFileSync(String(key))))
      return { problem: 'Another office key lies on this computer already. Nothing was changed.' }
    return new Promise((ok) => {
      let said = ''
      const work = utilityProcess.fork(join(here, 'office', 'main.mjs'), ['--restore', String(copy)], {
        stdio: 'pipe',
        env: { ...process.env, EDUCRM_DATA: join(data, 'data'), EDUCRM_KEY: own, EDUCRM_WEB: join(here, 'web') },
      })
      for (const o of [work.stdout, work.stderr]) o?.on('data', (d) => (said += d))
      work.on('exit', (code) => {
        // A key that didn't fit was only copied here a moment ago. It must not bar the way for the right one.
        if (code && mine && !existsSync(records)) rmSync(own, { force: true })
        ok(code ? { problem: said.trim() || 'This backup could not be opened.' } : { said: said.trim() })
      })
    })
  }),
)
ipcMain.handle(
  'folder',
  only(() => shell.openPath(join(folder, 'office', 'data'))),
)
ipcMain.handle(
  'guide',
  only((name) => guide(String(name))),
)
ipcMain.handle(
  'login',
  only((on) => !test && app.setLoginItemSettings({ openAtLogin: Boolean(on), openAsHidden: true })),
)
ipcMain.handle(
  'leave',
  only(async () => {
    if (kept.mode === 'host' || training) return
    keep({ look: kept.look })
    menu()
    await start()
  }),
)

/** The office computer stays awake, and the office goes on when its window is closed: other desks depend on it. */
let awake
function stay() {
  if (training || kept.mode !== 'host' || test) return
  awake ??= powerSaveBlocker.start('prevent-app-suspension')
  if (tray) return
  tray = new Tray(nativeImage.createFromPath(join(here, 'icons', 'tray.png')).resize({ width: 18, height: 18 }))
  tray.setToolTip('EduCRM Office is open')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open EduCRM', click: make },
      { label: 'This office computer…', click: () => (make(), start('about')) },
      { type: 'separator' },
      { label: 'Close the office…', click: () => app.quit() },
    ]),
  )
}
function menu() {
  const mac = process.platform === 'darwin'
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac ? [{ role: 'appMenu' }] : []),
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [
          { label: 'Load again', accelerator: 'CmdOrCtrl+R', click: again },
          { type: 'separator' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { type: 'separator' },
          { role: 'togglefullscreen' },
        ],
      },
      ...(training
        ? []
        : [
            {
              label: 'Office',
              submenu: [
                { label: 'Open the office', click: () => (make(), void show()) },
                {
                  label: kept.mode === 'host' ? 'This office computer…' : 'Connection…',
                  enabled: Boolean(kept.mode),
                  click: () => (make(), start('about')),
                },
              ],
            },
          ]),
      { role: 'windowMenu' },
      { role: 'help', submenu: [{ label: 'Guides', click: () => void guide() }] },
    ]),
  )
}
app.on('second-instance', make)
app.on('activate', make)
app.on('window-all-closed', () => {
  if (training || kept.mode !== 'host' || test) app.quit()
})
app.on('before-quit', (e) => {
  if (quitting) return
  if (!training && server && !test) {
    const go = dialog.showMessageBoxSync({
      type: 'warning',
      buttons: ['Keep it open', 'Close the office'],
      defaultId: 0,
      cancelId: 0,
      message: 'Close the office for everybody?',
      detail:
        'The other computers can’t open EduCRM until this program runs again. Messages wait in the letterbox meanwhile.',
    })
    if (!go) return e.preventDefault()
  }
  quitting = true
  server?.kill()
})
app.on('web-contents-created', (_, c) => c.on('will-attach-webview', (e) => e.preventDefault()))
// Not awaited: the program becomes ready only after this file has been read to its end.
void app.whenReady().then(async () => {
  guard()
  // The computer itself is shut down: then nobody is asked.
  powerMonitor.on('shutdown', () => {
    quitting = true
    app.quit()
  })
  // Closing the program is leaving the desk: whoever opens it next signs in. The registration of this computer stays.
  await session.fromPartition('persist:office').clearStorageData({ storages: ['cookies'] })
  menu()
  if (training || kept.mode === 'host') run()
  stay()
  make()
})
