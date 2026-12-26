import { useEffect, useRef, useState, type FormEvent } from 'react'
import { get, isDemo, loadDevice, post, registerDevice, thisDevice, whenStopped, revision } from './door.ts'
import { Dialog, Icon, Tells, act, count, setMark, tell, useOffice, clockTime, some } from './bits.tsx'
import { Today } from './today.tsx'
import { Board, Students } from './lists.tsx'
import { Team } from './team.tsx'
import { QuietOffice, useLight } from './building.tsx'
import { Letter } from './gates.tsx'
import { Face } from './people.tsx'
import { TryThese, did } from './try.tsx'
import { Floor } from './floor.tsx'
import { Results } from './results.tsx'
import { Gateway } from './gateway.tsx'
import { Staff } from './staff.tsx'
import { SettingsPage } from './settings.tsx'
import { Security } from './security.tsx'
import { BreakIn } from './breakin.tsx'
import { Privacy } from './privacy.tsx'
import { Finder } from './finder.tsx'
import { WalkIn } from './walkin.tsx'
import { Phone } from './phone.tsx'
import { Story } from './story.tsx'
import { keptLang, setLang, useLang } from './lang/lang.ts'
import type { DemoTools } from '../../demo/office.ts'

export type Me = {
  person: { id: number; name: string; role: 'counsellor' | 'lead' | 'manager'; team_id: number | null }
  team: string | null
  device: string
  college: string
  contact: string
  courses: string[]
  smsTexts: string[] | null
  stages: string[]
  closedReasons: string[]
  practice: boolean
  outside: boolean
  lock: number
}
type Gate = 'loading' | 'setup' | 'outside' | 'register' | 'signin' | 'in' | 'gone'
export const roleName = { counsellor: 'Counsellor', lead: 'Team lead', manager: 'Manager' }

const pages = {
  office: { name: 'The office', icon: 'office', roles: ['lead', 'manager'], view: Floor },
  today: { name: 'Today', icon: 'today', roles: ['counsellor', 'lead', 'manager'], view: Today },
  team: { name: 'Team', icon: 'team', roles: ['lead', 'manager'], view: Team },
  stages: { name: 'Stages', icon: 'board', roles: ['counsellor', 'lead', 'manager'], view: Board },
  students: { name: 'Students', icon: 'students', roles: ['counsellor', 'lead', 'manager'], view: Students },
  results: { name: 'Results', icon: 'results', roles: ['lead', 'manager'], view: Results },
  channels: { name: 'Channels', icon: 'letterbox', roles: ['manager'], view: Gateway },
  staff: { name: 'Staff', icon: 'staff', roles: ['manager'], view: Staff },
  settings: { name: 'Settings', icon: 'settings', roles: ['manager'], view: SettingsPage },
  security: { name: 'Security', icon: 'lock', roles: ['manager'], view: Security },
  breakin: { name: 'Break-in room', icon: 'breakin', roles: ['manager'], view: BreakIn },
  privacy: { name: 'Privacy desk', icon: 'privacy', roles: ['manager'], view: Privacy },
} as const
type Page = keyof typeof pages
const first: Record<Me['person']['role'], Page> = { counsellor: 'today', lead: 'team', manager: 'office' }

export function useRoute() {
  const read = () => {
    const [page = '', id = ''] = location.hash.replace(/^#\/?/, '').replace(/\?.*$/, '').split('/')
    return { page, id }
  }
  const [route, set] = useState(read)
  useEffect(() => {
    const f = () => set(read())
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return route
}
export const go = (path: string) => {
  location.hash = `#/${path}`
}

export function App({ demo, seat }: { demo?: DemoTools; seat?: boolean }) {
  const [story, setStory] = useState(false)
  const [gate, setGate] = useState<Gate>('loading'),
    [me, setMe] = useState<Me | null>(null),
    [why, setWhy] = useState(''),
    [phone, setPhone] = useState(false),
    small = useSmall(1180),
    [place, setPlace] = useState('office'),
    [ranges, setRanges] = useState<string[]>([])
  const enter = async () => {
    try {
      const hello = await get('/api/hello')
      if (!hello.inside) return setGate('outside')
      if (hello.fresh) {
        setRanges(hello.ranges)
        return setGate('setup')
      }
      if (!thisDevice()) return setGate('register')
      const m = await get<Me>('/api/me')
      setMe(m)
      setGate('in')
      if (hello.fresh || !location.hash) go(first[m.person.role])
    } catch (e: any) {
      if (e.status === undefined || e.code === 'broken') setGate('gone')
    }
  }
  useEffect(() => {
    whenStopped((e) => {
      // Whatever closed the gate: nothing that was begun waits for the next person.
      dispatchEvent(new Event('educrm-locked'))
      setMe(null)
      setWhy(e.code === 'person' ? '' : e.message)
      setGate(e.code === 'network' ? 'outside' : e.code === 'device' ? 'register' : 'signin')
    })
    void loadDevice().then(enter)
    const switched = () => {
      dispatchEvent(new Event('educrm-locked'))
      void get<Me>('/api/me').then((m) => {
        setMe(m)
        setGate('in')
      })
    }
    addEventListener('educrm-switched', switched)
    return () => removeEventListener('educrm-switched', switched)
  }, [])
  const signIn = async (person: number, password: string) => {
    dispatchEvent(new Event('educrm-locked'))
    await post('/api/login', { person, password })
    setWhy('')
    const m = await get<Me>('/api/me')
    setMe(m)
    setGate('in')
    go(first[m.person.role])
  }
  const signOut = async () => {
    document.title = 'EduCRM'
    dispatchEvent(new Event('educrm-locked'))
    // The screen is empty at once, also when the office doesn't answer.
    setMe(null)
    setGate('signin')
    try {
      await post('/api/logout')
    } catch {
      /* already out */
    }
  }
  // Managers' pages are in English. Counsellors and team leads choose.
  useLang()
  useEffect(() => {
    setLang(!seat && me && me.person.role !== 'manager' ? keptLang() : 'en', false)
  }, [me?.person.id])
  const move = async (to: string) => {
    if (to !== 'office') did('home')
    dispatchEvent(new Event('educrm-locked'))
    setPlace(to)
    setWhy('')
    await demo!.moveTo(to as 'office')
    setMe(null)
    setGate('loading')
    await enter()
  }
  if (story && demo)
    return (
      <Story
        demo={demo}
        end={(then) => {
          setStory(false)
          void (async () => {
            if (place !== 'office') await move('office')
            if (then === 'student') {
              await signIn(5, 'practice')
              setPhone(true)
            }
            if (then === 'counsellor') await signIn(5, 'practice')
            if (then === 'breakin') {
              await signIn(1, 'practice')
              go('breakin')
            }
          })()
        }}
      />
    )
  return (
    <>
      {!seat && (isDemo || me?.practice) && (
        <Practice
          demo={demo}
          me={me}
          place={place}
          move={move}
          signIn={signIn}
          phone={phone}
          setPhone={setPhone}
          story={demo ? () => setStory(true) : undefined}
        />
      )}
      <div className={`below ${phone ? 'withphone' : ''} ${phone || small ? 'rail' : ''}`}>
        {gate === 'in' && me ? (
          <Shell key={me.person.id} me={me} signOut={signOut} />
        ) : (
          <Door
            ranges={ranges}
            gate={gate}
            why={why}
            signIn={signIn}
            registered={enter}
            demo={demo}
            place={place}
            story={demo ? () => setStory(true) : undefined}
            back={() => move('office')}
          />
        )}
        {phone && me && <Phone me={me} close={() => setPhone(false)} />}
      </div>
      <Tells />
    </>
  )
}

/** Only with made-up students: change who you are, where you sit, or play the student. */
function Practice({
  demo,
  me,
  place,
  move,
  signIn,
  phone,
  setPhone,
  story,
}: {
  story?: () => void
  demo?: DemoTools
  me: Me | null
  place: string
  move: (p: string) => void | Promise<void>
  signIn: (id: number, p: string) => Promise<void>
  phone: boolean
  setPhone: (b: boolean) => void
}) {
  return (
    <header className="practice">
      <p>
        <b>Demo, made-up data</b>
        <span title="The version of the program that is running here"> {`Version ${revision}`}</span>
      </p>
      <div className="choices" translate="no" role="group" aria-label="Who are you?">
        {(
          [
            [5, 'Counsellor'],
            [2, 'Team lead'],
            [1, 'Manager'],
          ] as const
        ).map(([id, name]) => (
          <button
            key={id}
            translate="no"
            disabled={place !== 'office'}
            aria-pressed={me?.person.id === id}
            onClick={() => void act(() => signIn(id, 'practice'))}
          >
            {name}
          </button>
        ))}
      </div>
      {demo && (
        <label className="place">
          <span>You are</span>
          <select aria-label="Where you are" value={place} onChange={(e) => move(e.target.value)}>
            <option value="office">at an office computer</option>
            <option value="home">at home, same laptop</option>
            <option value="phone">on your own phone, office Wi-Fi</option>
          </select>
        </label>
      )}
      <TryThese
        ready={Boolean(me)}
        show={{
          story,
          signIn: async (id) => {
            if (place !== 'office') await move('office')
            if (me?.person.id !== id) await signIn(id, 'practice')
          },
          go,
          phone: () => setPhone(true),
          home: demo ? () => move('home') : undefined,
        }}
      />
      <button
        className={`bestudent ${phone ? 'marigold on' : 'light'}`}
        disabled={!me}
        aria-pressed={phone}
        onClick={() => setPhone(!phone)}
      >
        <Icon name="phone" />
        {phone ? 'Put the phone away' : 'Be the student'}
      </button>
    </header>
  )
}

/** What a visitor reads first, also while a practice office is being built. */
export function Front({ letters }: { letters?: boolean }) {
  return (
    <section className="front" data-light={useLight()}>
      <div className="words">
        <h2>The CRM that never leaves the office</h2>
        <p>
          Every message is locked into a letterbox. The office collects it and gives it to one counsellor. Nothing on
          the internet can open a student’s file.
        </p>
        {isDemo && <p className="rev">{`Demo with made-up data. Version ${revision}`}</p>}
      </div>
      <QuietOffice letters={letters} />
    </section>
  )
}
function Door({
  ranges,
  gate,
  why,
  signIn,
  registered,
  demo,
  place,
  back,
  story,
}: {
  story?: () => void
  ranges: string[]
  gate: Gate
  why: string
  signIn: (id: number, p: string) => Promise<void>
  registered: () => void
  demo?: DemoTools
  place: string
  back: () => void
}) {
  if (gate === 'loading')
    return (
      <main className="door">
        <div className="doorcard">
          <Mark />
          <p>Opening the office…</p>
        </div>
      </main>
    )
  return (
    <main className="door">
      <Front letters />
      <div className="doorcard">
        <Mark />
        {gate === 'gone' && (
          <>
            <h1>The office server doesn’t answer</h1>
            <p>
              Check that this computer is on the office network. If others have the same problem, the server may be off.
            </p>
            <button className="main" onClick={() => location.reload()}>
              Try again
            </button>
          </>
        )}
        {gate === 'outside' && (
          <>
            <Stamp>Outside the office</Stamp>
            <h1>EduCRM opens only at the office</h1>
            <p>
              This is not the office network, so nothing was loaded: no names, no lists, no sign-in form. The try was
              written down.
            </p>
            {demo && (
              <button className="main" onClick={back}>
                Go back to the office
              </button>
            )}
          </>
        )}
        {gate === 'setup' && <SetUp ranges={ranges} done={registered} />}
        {gate === 'register' && (
          <Register why={why} registered={registered} demo={demo && place !== 'office' ? back : undefined} />
        )}
        {gate === 'signin' && <SignIn why={why} signIn={signIn} story={story} />}
      </div>
    </main>
  )
}
const Mark = () => (
  <p className="mark">
    <img src="./icon.svg" alt="" width="34" height="34" />
    EduCRM
  </p>
)
export const Stamp = ({ children }: { children: string }) => <p className="stamp">{children}</p>

/** The very first page of a real office. */
function SetUp({ ranges, done }: { ranges: string[]; done: () => void }) {
  const [f, set] = useState({ college: '', name: '', password: '', network: ranges[0] ?? '192.168.1.0/24', code: '' }),
    [problem, setProblem] = useState(''),
    put = (x: Partial<typeof f>) => set((o) => ({ ...o, ...x }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const { code, ...rest } = f
      await registerDevice(code.trim().toUpperCase(), rest)
      const { people } = await get('/api/people')
      await post('/api/login', { person: people[0].id, password: f.password })
      done()
    } catch (x) {
      setProblem((x as Error).message)
    }
  }
  return (
    <>
      <h1>Set up your office</h1>
      <p>This takes a minute. Everything stays on this computer.</p>
      <form onSubmit={submit}>
        <label>
          Your college
          <input required value={f.college} onChange={(e) => put({ college: e.target.value })} />
        </label>
        <label>
          Your name. You are the first manager
          <input required autoComplete="name" value={f.name} onChange={(e) => put({ name: e.target.value })} />
        </label>
        <label>
          A password, ten characters or more
          <input
            required
            minLength={10}
            type="password"
            autoComplete="new-password"
            value={f.password}
            onChange={(e) => put({ password: e.target.value })}
          />
        </label>
        <label>
          The office network. Only computers in it get in
          <input required list="ranges" value={f.network} onChange={(e) => put({ network: e.target.value })} />
          <datalist id="ranges">
            {ranges.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </label>
        <label>
          The code from the server’s window
          <input
            required
            className="code"
            value={f.code}
            onChange={(e) => put({ code: e.target.value })}
            placeholder="ABCD-2345"
            autoComplete="off"
          />
        </label>
        {problem && <p className="problem">{problem}</p>}
        <button className="main">Open the office</button>
      </form>
    </>
  )
}
function Register({ why, registered, demo }: { why: string; registered: () => void; demo?: () => void }) {
  const [code, setCode] = useState(''),
    [problem, setProblem] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await registerDevice(code.trim().toUpperCase())
      registered()
    } catch (x) {
      setProblem((x as Error).message)
    }
  }
  return (
    <>
      <Stamp>Not registered</Stamp>
      <h1>{demo ? 'This phone is not an office computer' : 'Register this computer'}</h1>
      <p>
        {demo
          ? 'It is on the office Wi-Fi, and you know a password. It still gets nothing, because it has no key that the manager approved.'
          : why || 'The manager makes a code under Security. It works once, for ten minutes.'}
      </p>
      <form onSubmit={submit}>
        <label>
          Code from the manager
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="ABCD-2345"
            autoComplete="off"
            autoFocus={!demo}
            className="code"
          />
        </label>
        {problem && <p className="problem">{problem}</p>}
        <button className={demo ? '' : 'main'} disabled={code.length < 8}>
          Register
        </button>
      </form>
      {demo && (
        <button className="main" onClick={demo}>
          Go back to the office computer
        </button>
      )}
    </>
  )
}
function SignIn({
  why,
  signIn,
  story,
}: {
  why: string
  signIn: (id: number, p: string) => Promise<void>
  story?: () => void
}) {
  const { data } = useOffice<{
    people: { id: number; name: string; role: keyof typeof roleName; team: string | null }[]
    practice: boolean
  }>('/api/people')
  const [person, setPerson] = useState(0),
    [password, setPassword] = useState(''),
    [problem, setProblem] = useState('')
  if (!data) return <p>Opening the office…</p>
  const enter = async (id: number, pass: string) => {
    try {
      await signIn(id, pass)
    } catch (e) {
      setProblem((e as Error).message)
      setPassword('')
    }
  }
  if (data.practice)
    return (
      <>
        <h1>{story ? 'See it in one minute' : 'Whose work do you want to see?'}</h1>
        {why && <p className="problem">{why}</p>}
        {story && (
          <>
            <button className="main playstory" onClick={story}>
              <Letter />
              <span>
                <b>Follow one student</b>
                <small>She writes, her counsellor changes, nothing gets lost and nobody sees her number</small>
              </span>
            </button>
            <p className="orwho">Or sit down yourself:</p>
          </>
        )}
        <div className="who">
          {(
            [
              [5, 'Asha Verma', 'Counsellor', 'Answers students, one after another'],
              [2, 'Rohit Bansal', 'Team lead', 'Shares the work and helps out'],
              [1, 'Meera Kulkarni', 'Manager', 'Sees results and guards the data'],
            ] as const
          ).map(([id, name, role, what]) => (
            <button key={id} onClick={() => void enter(id, 'practice')}>
              <Face id={id} size={44} />
              <b>{role}</b>
              <span>{name}</span>
              <small>{what}</small>
            </button>
          ))}
        </div>
        {problem && <p className="problem">{problem}</p>}
      </>
    )
  return (
    <>
      <h1>Sign in</h1>
      {why && <p className="problem">{why}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void enter(person, password)
        }}
      >
        <label>
          Your name
          <select value={person} onChange={(e) => setPerson(Number(e.target.value))}>
            <option value={0}>Choose…</option>
            {data.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}, {roleName[p.role].toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {problem && <p className="problem">{problem}</p>}
        <button className="main" disabled={!person || !password}>
          Sign in
        </button>
      </form>
    </>
  )
}

/** Is the window at most this wide? */
function useSmall(width: number) {
  const [small, set] = useState(innerWidth <= width)
  useEffect(() => {
    const m = matchMedia(`(max-width: ${width}px)`),
      f = () => set(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [width])
  return small
}
function Speak() {
  const lang = useLang()
  return (
    <button
      className="quiet square"
      translate="no"
      aria-label={lang === 'hi' ? 'English' : 'हिंदी में'}
      title={lang === 'hi' ? 'English' : 'हिंदी में'}
      onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}
    >
      {lang === 'hi' ? 'EN' : 'हिं'}
    </button>
  )
}
/** Light or dark is the only thing besides the key that this browser remembers. */
const setLook = (dark: boolean) => {
  document.documentElement.dataset.look = dark ? 'dark' : 'light'
  try {
    localStorage.setItem('look', dark ? 'dark' : 'light')
  } catch {
    /* not kept */
  }
}
try {
  setLook(localStorage.getItem('look') === 'dark')
} catch {
  /* stays light */
}
function Look() {
  const [dark, set] = useState(document.documentElement.dataset.look === 'dark')
  return (
    <button
      className="quiet square"
      aria-pressed={dark}
      aria-label={dark ? 'Light look' : 'Dark look'}
      title={dark ? 'Light look' : 'Dark look'}
      onClick={() => {
        setLook(!dark)
        set(!dark)
      }}
    >
      <Icon name={dark ? 'sun' : 'moon'} size={16} />
    </button>
  )
}

function NewPassword({ close }: { close: () => void }) {
  const [old, setOld] = useState(''),
    [fresh, setFresh] = useState('')
  return (
    <Dialog title="Choose a new password" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (await act(() => post('/api/password', { old, password: fresh }), 'Your password is changed')) close()
        }}
      >
        <label>
          The old one
          <input type="password" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} />
        </label>
        <label>
          The new one, ten characters or more
          <input type="password" autoComplete="new-password" value={fresh} onChange={(e) => setFresh(e.target.value)} />
        </label>
        <button className="main" disabled={!old || fresh.length < 10}>
          Change it
        </button>
      </form>
    </Dialog>
  )
}
type Ring = { id: number; name: string; course: string; call: string }
/** The file is a click away while the phone still rings. */
function Ringing({ r }: { r: Ring }) {
  return (
    <div className="ringing" role="alert">
      <Icon name="call" size={22} />
      <p>
        <b translate="no">{r.name}</b> <span>is calling</span>
        {r.course && <small>{r.course}</small>}
      </p>
      <button className="main" onClick={() => go(`today/${r.id}`)}>
        Open the file
      </button>
      {r.call && (
        <button
          onClick={() =>
            void act(async () => {
              await post('/api/practice', {
                student: r.id,
                channel: 'call',
                providerId: r.call,
                about: { seconds: 95 },
              })
              go(`today/${r.id}`)
            }, 'Picked up, in practice')
          }
        >
          Pick up
        </button>
      )}
    </div>
  )
}
type Due = { id: number; at: number; name: string; step: string; more: number }
/** The plan for this minute. It goes when it was opened or put off. */
function DueNow({ d, gone }: { d: Due; gone: () => void }) {
  return (
    <div className="ringing plan" role="status">
      <Icon name="today" size={22} />
      <p>
        <b translate="no">{d.step}</b> <span translate="no">{d.name}</span>
        <small>
          {`Planned for ${clockTime(d.at)}`}
          {d.more > 0 && <span> {`and ${d.more} more in your list`}</span>}
        </small>
      </p>
      <button
        className="main"
        onClick={() => {
          gone()
          go(`today/${d.id}`)
        }}
      >
        Open the file
      </button>
      <button
        onClick={() => {
          gone()
          void act(() => post(`/api/students/${d.id}/notyet`, {}), 'You will be reminded again')
        }}
      >
        In 15 minutes
      </button>
    </div>
  )
}
function Shell({ me, signOut }: { me: Me; signOut: () => void }) {
  const route = useRoute(),
    [walkin, setWalkin] = useState(false),
    [key, setKey] = useState(false),
    [find, setFind] = useState(false),
    [away, setAway] = useState(false),
    [cut, setCut] = useState(false),
    [seen, setSeen] = useState(''),
    [pulse, setPulse] = useState<{
      waiting: number
      ringing: Ring | null
      due: Due | null
      code: string
    } | null>(null)
  const active = useRef(Date.now())
  const mine = (Object.keys(pages) as Page[]).filter((p) =>
    (pages[p].roles as readonly string[]).includes(me.person.role),
  )
  const page = mine.includes(route.page as Page) ? (route.page as Page) : first[me.person.role]
  useEffect(() => {
    let on = true,
      timer = 0
    const beat = async () => {
      if (Date.now() - active.current > me.lock) {
        signOut()
        tell('Locked after a pause.', 'bad')
        return
      }
      try {
        const p = await get('/api/pulse')
        if (on) {
          setPulse(p)
          document.title = p.waiting ? `(${p.waiting}) EduCRM` : 'EduCRM'
          setMark(p.mark)
        }
      } catch {
        /* the door shows what is wrong */
      }
      if (on) timer = window.setTimeout(beat, isDemo ? 1200 : 3000)
    }
    const stir = () => {
      active.current = Date.now()
    }
    const quick = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault()
        setFind(true)
      }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !typing && !document.querySelector('dialog[open]'))
        document.querySelector<HTMLTextAreaElement>('.write textarea')?.focus()
    }
    addEventListener('keydown', quick)
    // Windows tells the page about its screenshot key only after the picture is taken. No page can prevent it, so it is written down, with the screen code in the picture.
    const shot = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        tell('A screenshot was written down in the log. The code of this screen is in the picture.', 'bad')
        void post('/api/tried', { what: 'screenshot' }).catch(() => {})
      }
    }
    const print = () => {
      void post('/api/tried', { what: 'print' }).catch(() => {})
    }
    addEventListener('keyup', shot)
    addEventListener('beforeprint', print)
    const line = (e: any) => setAway(!e.detail)
    addEventListener('educrm-online', line)
    void beat()
    addEventListener('educrm-busy', stir)
    addEventListener('pointerdown', stir)
    addEventListener('keydown', stir)
    return () => {
      on = false
      clearTimeout(timer)
      removeEventListener('educrm-online', line)
      removeEventListener('keydown', quick)
      removeEventListener('keyup', shot)
      removeEventListener('beforeprint', print)
      removeEventListener('educrm-busy', stir)
      removeEventListener('pointerdown', stir)
      removeEventListener('keydown', stir)
    }
  }, [])
  // Without the office nobody can check any more whether this person may still see this. After half a minute the screen is covered.
  useEffect(() => {
    if (!away) return setCut(false)
    const t = setTimeout(() => setCut(true), 30_000)
    return () => clearTimeout(t)
  }, [away])
  const View = pages[page].view
  return (
    <div
      className="shell"
      style={{ '--code': `"${pulse?.code ?? ''}"` } as React.CSSProperties}
      onCopy={(e) => {
        if (!(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement)) {
          e.preventDefault()
          tell('Copying is switched off here.', 'bad')
          void post('/api/tried', { what: 'copy' }).catch(() => {})
        }
      }}
    >
      <nav aria-label="Pages">
        <p className="brand">
          <img src="./icon.svg" alt="" width="26" height="26" />
          <span>EduCRM</span>
        </p>
        <button className="finder" onClick={() => setFind(true)}>
          <Icon name="search" size={16} />
          <span>Find</span>
          <kbd translate="no">/</kbd>
        </button>
        {mine.map((p) => (
          <a
            key={p}
            href={`#/${p}`}
            className={p === 'results' || p === 'security' ? 'group' : undefined}
            aria-current={p === page ? 'page' : undefined}
            title={pages[p].name}
          >
            <Icon name={pages[p].icon} />
            <span>{pages[p].name}</span>
            {p === 'today' && Boolean(pulse?.waiting) && (
              <b aria-label={`${pulse!.waiting} waiting`}>{count(pulse!.waiting)}</b>
            )}
          </a>
        ))}
        <div className="self">
          <p className="where" title="This computer is registered and on the office network">
            <Icon name="office" size={16} />
            <span>{me.device}</span>
          </p>
          <p className="whois">
            <Face id={me.person.id} />
            <b>{me.person.name}</b>
            <span>
              <i>{roleName[me.person.role]}</i>
              {me.team ? (
                <>
                  , <i>{me.team}</i>
                </>
              ) : (
                ''
              )}
            </span>
          </p>
          <div className="row">
            <button className="quiet" onClick={signOut}>
              <Icon name="lock" size={16} />
              <span>Lock</span>
            </button>
            {me.person.role !== 'manager' && <Speak />}
            <Look />
            {!me.practice && (
              <button
                className="quiet square"
                aria-label="New password"
                title="New password"
                onClick={() => setKey(true)}
              >
                <Icon name="key" size={16} />
              </button>
            )}
          </div>
        </div>
      </nav>
      <main id="page">
        {pulse?.ringing && <Ringing r={pulse.ringing} />}
        {pulse?.due && !pulse.ringing && seen !== `${pulse.due.id}.${pulse.due.at}` && (
          <DueNow d={pulse.due} gone={() => setSeen(`${pulse.due!.id}.${pulse.due!.at}`)} />
        )}
        {away && (
          <p className="offline" role="alert">
            The office server doesn’t answer. What you wrote stays here until it is back.
          </p>
        )}
        {cut ? (
          <section className="covered">
            <h1>The office can’t be reached</h1>
            <p>Names and messages are covered until it answers. What you had begun to write is still here.</p>
          </section>
        ) : (
          <View me={me} id={route.page === page ? route.id : ''} openWalkIn={() => setWalkin(true)} />
        )}
      </main>
      {find && (
        <Finder
          me={me}
          pages={mine.map((p) => ({ path: p, name: pages[p].name, icon: pages[p].icon }))}
          close={() => setFind(false)}
          walkIn={() => setWalkin(true)}
          lock={signOut}
          look={() => setLook(document.documentElement.dataset.look !== 'dark')}
        />
      )}
      {key && <NewPassword close={() => setKey(false)} />}
      {walkin && <WalkIn me={me} close={() => setWalkin(false)} />}
    </div>
  )
}
