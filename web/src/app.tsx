import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  get,
  isDemo,
  loadDevice,
  post,
  registerDevice,
  thisDevice,
  whenStopped,
  revision,
  type Stopped,
} from './door.ts'
import { Week } from './week.tsx'
import { Dialog, Icon, Tells, act, count, refresh, setMark, tell, useOffice, useOutside, clockTime } from './bits.tsx'
import { Today, pick } from './today.tsx'
import { Board, Students } from './lists.tsx'
import { Team } from './team.tsx'
import { useLight } from './building.tsx'
import { OfficeFilm, StoryButton } from './film.tsx'
import { Face } from './people.tsx'
import { Guide, PageTour } from './guide.tsx'
import { TryThese, did } from './try.tsx'
import { Floor } from './floor.tsx'
import { Results } from './results.tsx'
import { ByItself } from './byitself.tsx'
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
  office: { name: 'Office', icon: 'office', roles: ['lead', 'manager'], view: Floor },
  today: { name: 'Today', icon: 'today', roles: ['counsellor', 'lead', 'manager'], view: Today },
  team: { name: 'Team', icon: 'team', roles: ['lead', 'manager'], view: Team },
  week: { name: 'Week', icon: 'week', roles: ['counsellor', 'lead', 'manager'], view: Week },
  stages: { name: 'Stages', icon: 'board', roles: ['counsellor', 'lead', 'manager'], view: Board },
  students: { name: 'Students', icon: 'students', roles: ['counsellor', 'lead', 'manager'], view: Students },
  results: { name: 'Results', icon: 'results', roles: ['lead', 'manager'], view: Results },
  channels: { name: 'Channels', icon: 'letterbox', roles: ['manager'], view: Gateway },
  automations: { name: 'Automations', icon: 'settings', roles: ['manager'], view: ByItself },
  staff: { name: 'Staff', icon: 'staff', roles: ['manager'], view: Staff },
  settings: { name: 'Settings', icon: 'settings', roles: ['manager'], view: SettingsPage },
  security: { name: 'Security', icon: 'lock', roles: ['manager'], view: Security },
  breakin: { name: 'Break-in room', icon: 'breakin', roles: ['manager'], view: BreakIn },
  privacy: { name: 'Privacy desk', icon: 'privacy', roles: ['manager'], view: Privacy },
} as const
type Page = keyof typeof pages
/** A manager has thirteen pages. They stand in six groups; the pages of a group are tabs under the bar. */
const groups: { name: string; pages: Page[] }[] = [
  { name: 'Office', pages: ['office'] },
  { name: 'Students', pages: ['today', 'week', 'stages', 'students'] },
  { name: 'Team', pages: ['team', 'staff'] },
  { name: 'Results', pages: ['results', 'channels', 'automations'] },
  { name: 'Security', pages: ['security', 'breakin', 'privacy'] },
  { name: 'Settings', pages: ['settings'] },
]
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

export function App({ demo, seat, early }: { demo?: DemoTools; seat?: boolean; early?: Early }) {
  const [story, setStory] = useState(early === 'story'),
    [wanted, setWanted] = useState(early),
    [guide, setGuide] = useState(0),
    [tour, setTour] = useState(0)
  const [gate, setGate] = useState<Gate>('loading'),
    [me, setMe] = useState<Me | null>(null),
    [why, setWhy] = useState(''),
    /** The student's phone. On a small screen it takes turns with the CRM, so it can also be open behind it. */
    [phone, setPhone] = useState<'' | 'front' | 'behind'>(''),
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
  /** The first minute, pointed out step by step. */
  const startGuide = async () => {
    setGuide(0)
    setPhone('')
    // The guide speaks English and points at English words.
    setLang('en')
    if (place !== 'office') await move('office')
    await signIn(5, 'practice')
    go('today')
    setGuide(Date.now())
  }
  const signOut = async () => {
    setGuide(0)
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
  // Somebody pressed before the practice office was ready.
  useEffect(() => {
    if (gate !== 'signin' || !wanted) return
    setWanted(undefined)
    if (wanted === 'story') setStory(true)
    else if (wanted === 'guide') void startGuide()
    else void signIn(wanted, 'practice')
  }, [gate, wanted])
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
              setPhone('front')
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
  const tools =
    !seat && (isDemo || me?.practice) ? (
      <Practice
        demo={demo}
        me={me}
        place={place}
        move={move}
        signIn={signIn}
        phone={phone}
        setPhone={setPhone}
        story={demo ? () => setStory(true) : undefined}
        guide={() => {
          // On the first page of a counsellor it is the first minute, on every other page that page.
          if (me?.person.role === 'counsellor' && /^#\/?(today.*)?$/.test(location.hash)) return void act(startGuide)
          setLang('en')
          setGuide(0)
          setTour((n) => n + 1)
        }}
      />
    ) : undefined
  return (
    <>
      <div className={`below ${phone ? 'withphone' : ''}`} data-phone={phone || undefined}>
        {gate === 'in' && me ? (
          <Shell key={me.person.id} me={me} signOut={signOut} tools={tools} />
        ) : (
          <Door
            tools={tools}
            ranges={ranges}
            gate={gate}
            why={why}
            signIn={signIn}
            registered={enter}
            demo={demo}
            place={place}
            story={demo ? () => setStory(true) : undefined}
            back={() => move('office')}
            early={wanted}
            press={setWanted}
          />
        )}
        {tour > 0 && !guide && gate === 'in' && me && (
          <PageTour
            key={`${tour}.${me.person.id}`}
            close={() => setTour(0)}
            minute={() => {
              setTour(0)
              void act(startGuide)
            }}
          />
        )}
        {guide > 0 && gate === 'in' && me && (
          <Guide
            key={guide}
            person={me.person.id}
            sit={async (id, page) => {
              await signIn(id, 'practice')
              go(page)
            }}
            close={() => setGuide(0)}
          />
        )}
        {phone && me && <Phone me={me} close={() => setPhone('')} seen={() => setPhone('behind')} />}
      </div>
      <Tells />
    </>
  )
}

const tabsOf = (p: Page): { to: string; name: string }[] =>
  p === 'results'
    ? [
        { to: 'results', name: 'Numbers' },
        { to: 'results/wins', name: 'Patterns in applications' },
      ]
    : [{ to: p, name: pages[p].name }]
const seats = [
  [5, 'Counsellor'],
  [2, 'Team lead'],
  [1, 'Manager'],
] as const
/** Only with made-up students. Who you are, where you are and what is worth trying stand beside each other, each with its own button. */
function Practice({
  demo,
  me,
  place,
  move,
  signIn,
  phone,
  setPhone,
  story,
  guide,
}: {
  story?: () => void
  guide: () => void
  demo?: DemoTools
  me: Me | null
  place: string
  move: (p: string) => void | Promise<void>
  signIn: (id: number, p: string) => Promise<void>
  phone: '' | 'front' | 'behind'
  setPhone: (to: '' | 'front' | 'behind') => void
}) {
  const sit = (id: number) => void act(() => signIn(id, 'practice'))
  return (
    <div className="tools">
      <span className="youare">You are</span>
      {me && (
        <div className="seats" translate="no" role="group" aria-label="Who are you?">
          {seats.map(([id, name]) => (
            <button
              key={id}
              aria-label={name}
              title={name}
              disabled={place !== 'office'}
              aria-pressed={me?.person.id === id}
              onClick={() => sit(id)}
            >
              <Face id={id} size={24} />
              <span>{name}</span>
            </button>
          ))}
        </div>
      )}
      {demo && (
        <label className="place" title="Where you are">
          <Icon name={place === 'phone' ? 'phone' : place === 'home' ? 'home' : 'computer'} size={16} />
          <select aria-label="Where you are" value={place} onChange={(e) => move(e.target.value)}>
            <option value="office">at an office computer</option>
            <option value="home">at home, same laptop</option>
            <option value="phone">on your own phone</option>
          </select>
        </label>
      )}
      {me && (
        <button
          className={`bestudent ${phone ? 'on' : ''}`}
          aria-pressed={phone === 'front' || (phone === 'behind' && innerWidth > 720)}
          title={phone ? 'Put the phone away' : 'Be the student'}
          onClick={() =>
            setPhone(!phone || (phone === 'behind' && innerWidth <= 720) ? 'front' : innerWidth <= 720 ? 'behind' : '')
          }
        >
          <Icon name="phone" />
          <span>{phone ? 'Put the phone away' : 'Be the student'}</span>
        </button>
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
          phone: () => setPhone('front'),
          pick,
          home: demo ? () => move('home') : undefined,
          guide: me ? guide : undefined,
        }}
      />
      {!me && <LookButton />}
      {me && (
        <button className="showme" title="Show me how" aria-label="Show me how" onClick={guide}>
          <i aria-hidden="true">?</i>
          <span>Show me how</span>
        </button>
      )}
    </div>
  )
}
/** The strip of the demo, over the CRM. While the office is being filed it already has its place, so that nothing jumps. */
export const Strip = ({ children }: { children?: ReactNode }) => (
  <aside className="practicebar" aria-label="Practice office">
    {children ?? (
      <div className="tools">
        <span className="youare">You are</span>
        <label className="place">
          <Icon name="computer" size={16} />
          <select aria-label="Where you are" disabled>
            <option>at an office computer</option>
          </select>
        </label>
        <div className="trybox">
          <button className="practising" disabled>
            <Icon name="check" size={16} />
            <b>Things to try</b>
            <Icon name="down" size={14} />
          </button>
        </div>
        <LookButton />
      </div>
    )}
  </aside>
)
/** The bar over everything. Before somebody signs in it holds only the name. */
export const Bar = ({ children, tools }: { children?: ReactNode; tools?: ReactNode }) => (
  <header className="topbar">
    <p className="brand" translate="no">
      <img src="./icon.svg" alt="" width="28" height="28" />
      <span>EduCRM</span>
      {isDemo && !children && <small className="demo-mark">Demo</small>}
    </p>
    {children}
    {!children && <span className="gap" />}
    {tools}
  </header>
)
/** The two looks of the same program: Classic by day, Premium in the evening light. */
export function Modes() {
  const premium = useLight() === 'night'
  return (
    <div className="modes" role="group" aria-label="Look">
      <button aria-pressed={!premium} onClick={() => setLook(false)}>
        Classic
      </button>
      <button aria-pressed={premium} onClick={() => setLook(true)}>
        Premium
      </button>
    </div>
  )
}

/** The same choice before anybody has signed in: one quiet button beside the others. */
function LookButton() {
  const premium = useLight() === 'night',
    words = premium ? 'Classic look' : 'Premium look'
  return (
    <button className="lookswitch" aria-label={words} title={words} onClick={() => setLook(!premium)}>
      <Icon name={premium ? 'sun' : 'moon'} size={17} />
    </button>
  )
}

/** What a visitor reads first, also while a practice office is being built. */
export function Front({ film }: { film?: ReactNode }) {
  const light = useLight()
  return (
    <section className="front" data-light={light}>
      <div className="words">
        <h2>
          Seven channels.
          <br />
          <span>One student timeline.</span>
        </h2>
        <p>Manage admissions from a registered office computer. Keep every conversation with the student’s file.</p>
        <ul className="promises">
          <li>
            <Icon name="computer" size={16} />
            Opens only on office computers
          </li>
          <li>
            <Icon name="eye" size={16} />
            Contacts stay masked
          </li>
          <li>
            <Icon name="lock" size={16} />
            No export, for anyone
          </li>
        </ul>
      </div>
      <OfficeFilm light={light} />
      {film}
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
  tools,
  early,
  press,
}: {
  tools?: ReactNode
  story?: () => void
  ranges: string[]
  gate: Gate
  why: string
  signIn: (id: number, p: string) => Promise<void>
  registered: () => void
  demo?: DemoTools
  place: string
  back: () => void
  early?: Early
  press: (what: Early) => void
}) {
  if (gate === 'loading')
    return (
      <div className="frame">
        {tools && <Strip>{tools}</Strip>}
        <Bar />
        <main className="door">
          {story && place === 'office' && (
            <Front film={<StoryButton go={() => press('story')} soon={early === 'story' ? soonOf('') : undefined} />} />
          )}
          <div className="doorcard">
            {story && place === 'office' ? (
              <Choices guide={() => press('guide')} pick={press} early={early} filing={{ part: 1, words: '' }} />
            ) : (
              <p>Opening the office…</p>
            )}
          </div>
        </main>
      </div>
    )
  return (
    <div className="frame">
      {tools && <Strip>{tools}</Strip>}
      <Bar />
      <main className="door">
        <Front film={story && gate === 'signin' ? <StoryButton go={story} /> : undefined} />
        <div className="doorcard">
          {gate === 'gone' && (
            <>
              <h1>Can’t reach the office server</h1>
              <p>
                Make sure this computer is connected to the office network. If others are seeing this too, check that
                the office server is running.
              </p>
              <button className="main" onClick={() => location.reload()}>
                Try again
              </button>
            </>
          )}
          {gate === 'outside' && (
            <>
              <Stamp>Outside the office</Stamp>
              <h1>EduCRM is only available inside the office</h1>
              <p>
                This connection is outside the office network, so no records, lists, or sign-in screens were loaded.
                This attempt has been logged.
              </p>
              {demo && (
                <button className="main" onClick={back}>
                  Return to the office
                </button>
              )}
            </>
          )}
          {gate === 'setup' && <SetUp ranges={ranges} done={registered} />}
          {gate === 'register' && (
            <Register why={why} registered={registered} demo={demo && place !== 'office' ? back : undefined} />
          )}
          {gate === 'signin' && (
            <SignIn why={why} signIn={signIn} story={story} guide={story && (() => press('guide'))} />
          )}
        </div>
      </main>
    </div>
  )
}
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
      <h1>{demo ? 'Unregistered personal phone' : 'Register this computer'}</h1>
      <p>
        {demo
          ? 'Even on office Wi-Fi with a valid password, an unregistered device is blocked because it lacks an approved device key.'
          : why || 'Ask your manager for a one-time setup code under Security. Codes expire after ten minutes.'}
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
        {demo && <p className="hint">Managers generate codes under Security → Registered computers → Add one.</p>}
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
/** What somebody pressed before the practice office was ready: the story, or one of the three people. */
export type Early = 'story' | 'guide' | number
export const soonOf = (words = '') => `Opens in a moment${words ? `, ${words}` : ''}`
/** The ways into the practice office. They stand there from the first moment; whoever presses early goes in as soon as everything is filed. */
export function Choices({
  guide,
  pick,
  why,
  problem,
  early,
  filing,
}: {
  guide?: () => void
  pick: (id: number) => void
  why?: string
  problem?: string
  early?: Early
  /** Only while it is being filed: how far it is, from 0 to 1, and the same in words. */
  filing?: { part: number; words: string }
}) {
  const soon = soonOf(filing?.words)
  return (
    <>
      {filing && <progress className="opening" value={filing.part} aria-label="Opening" />}
      <h1>{guide ? 'Explore EduCRM' : 'Whose work do you want to see?'}</h1>
      {why && <p className="problem">{why}</p>}
      {guide && (
        <>
          <button className={`main startguide ${early === 'guide' ? 'early' : ''}`} onClick={guide}>
            <b>Show me how it works</b>
            <Icon name="next" size={21} />
            <small>{early === 'guide' ? soon : 'Answer your first student in four clicks'}</small>
          </button>
          <p className="orwho">
            <span>Choose a role</span>
            {filing && <span role="status">{filing.words}</span>}
          </p>
        </>
      )}
      <div className="who" data-early={filing ? '' : undefined}>
        {(
          [
            [5, 'Asha Verma', 'Counsellor', 'Answer questions and plan calls'],
            [2, 'Rohit Bansal', 'Team lead', 'Assign students and track deadlines'],
            [1, 'Meera Kulkarni', 'Manager', 'Review results, access and privacy'],
          ] as const
        ).map(([id, , role, what]) => (
          <button key={id} className={early === id ? 'early' : ''} onClick={() => pick(id)}>
            <Face id={id} size={44} />
            <b>{role}</b>
            <small>{early === id ? soon : what}</small>
            <Icon name="next" size={17} />
          </button>
        ))}
      </div>
      {guide && isDemo && <p className="madeup">Every student here is made up.</p>}
      {problem && <p className="problem">{problem}</p>}
    </>
  )
}
function SignIn({
  why,
  signIn,
  story,
  guide,
}: {
  why: string
  signIn: (id: number, p: string) => Promise<void>
  story?: () => void
  guide?: () => void
}) {
  const { data } = useOffice<{
    people: { id: number; name: string; role: keyof typeof roleName; team: string | null }[]
    practice: boolean
  }>('/api/people')
  const [person, setPerson] = useState(0),
    [password, setPassword] = useState(''),
    [problem, setProblem] = useState('')
  const enter = async (id: number, pass: string) => {
    try {
      await signIn(id, pass)
    } catch (e) {
      setProblem((e as Error).message)
      setPassword('')
    }
  }
  if (story || data?.practice)
    return <Choices guide={guide} pick={(id) => void enter(id, 'practice')} why={why} problem={problem} />
  if (!data) return <p>Opening the office…</p>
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

function Speak() {
  const lang = useLang()
  return (
    <button
      className="baricon"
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
  const change = () => {
    document.documentElement.dataset.look = dark ? 'dark' : 'light'
  }
  // One soft change of the whole picture, where the browser can do that.
  if (
    document.startViewTransition &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    document.readyState === 'complete'
  )
    document.startViewTransition(change)
  else change()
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
/** What belongs to the person and not to the work: who sits here, at which computer, light or dark, the password. */
function Account({ me, change }: { me: Me; change: () => void }) {
  const [open, setOpen] = useState(false),
    box = useOutside(open, () => setOpen(false))
  return (
    <div className="account" ref={box}>
      <button aria-expanded={open} aria-haspopup="true" aria-label="Your desk" onClick={() => setOpen(!open)}>
        {!me.practice && <Face id={me.person.id} size={28} />}
        <span translate="no">
          <b>{me.person.name}</b>
        </span>
        <Icon name="down" size={14} />
      </button>
      {open && (
        <div className="panel">
          <p className="whois">
            <Face id={me.person.id} size={40} />
            <b translate="no">{me.person.name}</b>
            <span>
              <i>{roleName[me.person.role]}</i>
              {me.team && (
                <>
                  , <i>{me.team}</i>
                </>
              )}
            </span>
          </p>
          <p className="where">
            <Icon name="shield" />
            <span>
              <b translate="no">{me.device}</b> <span>Registered, and on the office network</span>
            </span>
          </p>
          <Modes />
          {!me.practice && (
            <button
              onClick={() => {
                setOpen(false)
                change()
              }}
            >
              <Icon name="key" />
              New password
            </button>
          )}
        </div>
      )}
    </div>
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
type Ring = { id: number; eventId?: number; name: string; course: string; call: string }
/** The file is a click away while the phone still rings. */
function Ringing({ r, base }: { r: Ring; base: string }) {
  return (
    <div className="ringing" role="alert">
      <Icon name="call" size={22} />
      <p>
        <b translate="no">{r.name}</b> <span>is calling</span>
        {r.course && <small>{r.course}</small>}
      </p>
      <button className="main" onClick={() => go(`${base}/${r.id}`)}>
        Open the file
      </button>
      {r.eventId ? (
        <button
          onClick={() =>
            void act(async () => {
              await post(`/api/students/${r.id}/pickup`, { event: r.eventId })
              dispatchEvent(new CustomEvent('educrm-call-answered', { detail: { studentId: r.id, call: r.call } }))
              refresh()
              go(`${base}/${r.id}`)
            }, 'Call picked up · recording notice started')
          }
        >
          Pick up
        </button>
      ) : null}
    </div>
  )
}
type Due = { id: number; at: number; due: number; appointment: boolean; name: string; step: string; more: number }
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
          void act(
            () => post(`/api/students/${d.id}/notyet`, {}),
            d.appointment
              ? 'You will be reminded again. The time with the student stays'
              : 'You will be reminded again',
          )
        }}
      >
        Remind me in 15 minutes
      </button>
    </div>
  )
}
/** Is the office still there? One failed request can be chance, so it is asked again at once. Then the desk is covered, before anything else happens. */
function useOfficeThere(ask: () => Promise<void>) {
  const [away, setAway] = useState(false),
    /** 'check': too long without a yes, so everything is hidden until the office answers. 'gone': it was asked twice and is not there, so nothing of it stays in the page. */
    [cut, setCut] = useState<'' | 'check' | 'gone'>(''),
    fresh = useRef(Date.now())
  const look = async () => {
    try {
      await ask()
      fresh.current = Date.now()
      setCut('')
      setAway(false)
      return true
    } catch (e) {
      // The office answered, and said something else than yes. That is not silence.
      if ((e as Stopped).status) fresh.current = Date.now()
      return Boolean((e as Stopped).status)
    }
  }
  useEffect(() => {
    let on = true,
      timer = 0,
      busy = false
    const beat = async () => {
      if (busy) return
      busy = true
      clearTimeout(timer)
      if (!(await look()) && on) {
        setAway(true)
        await new Promise((r) => setTimeout(r, 700))
        if (on && !(await look()) && on) setCut('gone')
      }
      busy = false
      if (on) timer = window.setTimeout(beat, isDemo ? 1200 : 3000)
    }
    void beat()
    // Any other request that finds nobody there is reason enough to ask now, and so is a pulled cable.
    const alone = (e: Event) => {
      if (e.type === 'offline' || !(e as CustomEvent).detail) void beat()
    }
    addEventListener('educrm-online', alone)
    addEventListener('offline', alone)
    // A request that hangs is no answer either.
    const watch = setInterval(() => {
      if (Date.now() - fresh.current > 12_000) setCut((c) => c || 'check')
    }, 1000)
    // A window that comes back after a while shows nothing until the office has said yes again.
    const back = () => {
      if (document.hidden || Date.now() - fresh.current < 12_000) return
      setCut((c) => c || 'check')
      void look()
    }
    document.addEventListener('visibilitychange', back)
    return () => {
      on = false
      clearTimeout(timer)
      clearInterval(watch)
      document.removeEventListener('visibilitychange', back)
      removeEventListener('educrm-online', alone)
      removeEventListener('offline', alone)
    }
  }, [])
  return { away, cut }
}
function Shell({ me, signOut, tools }: { me: Me; signOut: () => void; tools?: ReactNode }) {
  const route = useRoute(),
    [walkin, setWalkin] = useState(false),
    [key, setKey] = useState(false),
    [find, setFind] = useState(false),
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
  const { away, cut } = useOfficeThere(async () => {
    if (Date.now() - active.current > me.lock) {
      signOut()
      tell('Locked after a pause.', 'bad')
      return
    }
    const p = await get('/api/pulse')
    setPulse(p)
    document.title = p.waiting ? `(${p.waiting}) EduCRM` : 'EduCRM'
    setMark(p.mark)
  })
  // Whatever lay over the page goes with it: a covered desk has no open windows and no shortcuts.
  const covered = useRef(false)
  covered.current = Boolean(cut)
  useEffect(() => {
    if (!cut) return
    setFind(false)
    setKey(false)
  }, [cut])
  useEffect(() => {
    const stir = () => {
      active.current = Date.now()
    }
    const quick = (e: KeyboardEvent) => {
      if (covered.current) return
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
        tell('Screenshot attempt logged. This screen’s trace code is embedded in the image.', 'bad')
        void post('/api/tried', { what: 'screenshot' }).catch(() => {})
      }
    }
    const print = () => {
      void post('/api/tried', { what: 'print' }).catch(() => {})
    }
    addEventListener('keyup', shot)
    addEventListener('beforeprint', print)
    addEventListener('educrm-busy', stir)
    addEventListener('pointerdown', stir)
    addEventListener('keydown', stir)
    return () => {
      removeEventListener('keydown', quick)
      removeEventListener('keyup', shot)
      removeEventListener('beforeprint', print)
      removeEventListener('educrm-busy', stir)
      removeEventListener('pointerdown', stir)
      removeEventListener('keydown', stir)
    }
  }, [])
  const View = pages[page].view
  const here = page === 'results' && route.id === 'wins' ? 'results/wins' : page
  // Few pages stand side by side. A manager's many are grouped.
  const shelf =
      me.person.role === 'manager'
        ? groups
        : mine.map((p) => ({ name: pages[p].name as string, pages: [p] as Page[] })),
    tabs = me.person.role === 'manager' ? groups.find((g) => g.pages.includes(page))!.pages.flatMap(tabsOf) : []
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
      {tools && <Strip>{tools}</Strip>}
      <Bar
        tools={
          <>
            <button className="baricon" aria-label="Find" title="Find: press /" onClick={() => setFind(true)}>
              <Icon name="search" />
              <span className="word">Find</span>
            </button>
            {me.person.role !== 'manager' && <Speak />}
            <button className="baricon" aria-label="Lock" title="Lock this computer" onClick={signOut}>
              <Icon name="lock" />
              <span className="word">Lock</span>
            </button>
            <Account me={me} change={() => setKey(true)} />
          </>
        }
      >
        <nav aria-label="Pages">
          {shelf.map((g) => (
            <a key={g.name} href={`#/${g.pages[0]}`} aria-current={g.pages.includes(page) ? 'page' : undefined}>
              <Icon name={pages[g.pages[0]!].icon} />
              <span>{g.name}</span>
              {g.pages.includes('today') && Boolean(pulse?.waiting) && (
                <b aria-label={`${pulse!.waiting} waiting`}>{count(pulse!.waiting)}</b>
              )}
            </a>
          ))}
        </nav>
      </Bar>
      {tabs.length > 1 && (
        <nav className="tabs" aria-label="In this part">
          {tabs.map((t) => (
            <a key={t.to} href={`#/${t.to}`} aria-current={t.to === here ? 'page' : undefined}>
              {t.name}
            </a>
          ))}
        </nav>
      )}
      <main id="page">
        {!cut && pulse?.ringing && (
          <Ringing r={pulse.ringing} base={me.person.role === 'counsellor' ? 'today' : 'students'} />
        )}
        {!cut && pulse?.due && !pulse.ringing && seen !== `${pulse.due.id}.${pulse.due.due}` && (
          <DueNow d={pulse.due} gone={() => setSeen(`${pulse.due!.id}.${pulse.due!.due}`)} />
        )}
        {away && !cut && (
          <p className="offline" role="alert">
            Can’t reach the office server. Your draft is safe here until it reconnects.
          </p>
        )}
        {cut && (
          <section className="covered" role="alert">
            <Icon name="lock" size={28} />
            <h1>{cut === 'gone' ? 'The office can’t be reached' : 'Asking the office'}</h1>
            <p>Names and messages are covered until it answers. What you had begun to write is still here.</p>
          </section>
        )}
        {cut !== 'gone' && (
          <div className="view" hidden={Boolean(cut)}>
            <View me={me} id={route.page === page ? route.id : ''} openWalkIn={() => setWalkin(true)} />
          </div>
        )}
      </main>
      {find && !cut && (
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
      {walkin && (
        // What was typed at the desk stays, and is hidden with everything else.
        <div hidden={Boolean(cut)}>
          <WalkIn me={me} close={() => setWalkin(false)} />
        </div>
      )}
    </div>
  )
}
