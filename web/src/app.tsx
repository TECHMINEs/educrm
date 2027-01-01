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
import { Today } from './today.tsx'
import { Board, Students } from './lists.tsx'
import { BreakIn, Guide, PageTour, Phone, Practice, Story, Strip, training } from './training.tsx'
import { Door } from './entry.tsx'
import { Account, Rail, Topline } from './frame.tsx'
import { LookButton, setLook } from './look.tsx'
import { keysOn } from './keys.ts'
import { did } from './did.ts'
export { LookButton }
/** What somebody pressed before the training office was ready: the story, the tour, or one of the three people. */
export type Early = 'story' | 'guide' | number
import { Team } from './team.tsx'
import { Floor } from './floor.tsx'
import { Results } from './results.tsx'
import { ByItself } from './byitself.tsx'
import { Gateway } from './gateway.tsx'
import { Staff } from './staff.tsx'
import { SettingsPage } from './settings.tsx'
import { Security } from './security.tsx'
import { Privacy } from './privacy.tsx'
import { Finder } from './finder.tsx'
import { ApplicationsPage } from './applications.tsx'
import { WalkIn } from './walkin.tsx'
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
  /** The office advises for several universities. */
  universities: boolean
  lock: number
}
export type Gate = 'loading' | 'setup' | 'outside' | 'register' | 'signin' | 'in' | 'gone'
export const roleName = { counsellor: 'Counsellor', lead: 'Team lead', manager: 'Manager' }

const pages = {
  office: { name: 'Overview', icon: 'office', roles: ['lead', 'manager'], view: Floor },
  today: { name: 'Today', icon: 'today', roles: ['counsellor', 'lead', 'manager'], view: Today },
  team: { name: 'Team', icon: 'team', roles: ['lead', 'manager'], view: Team },
  week: { name: 'Calendar', icon: 'week', roles: ['counsellor', 'lead', 'manager'], view: Week },
  stages: { name: 'Pipeline', icon: 'board', roles: ['counsellor', 'lead', 'manager'], view: Board },
  students: { name: 'Students', icon: 'students', roles: ['counsellor', 'lead', 'manager'], view: Students },
  applications: {
    name: 'Applications',
    icon: 'note',
    roles: ['counsellor', 'lead', 'manager'],
    view: ApplicationsPage,
  },
  results: { name: 'Reports', icon: 'results', roles: ['lead', 'manager'], view: Results },
  channels: { name: 'Channels', icon: 'letterbox', roles: ['manager'], view: Gateway },
  automations: { name: 'Automation', icon: 'automation', roles: ['manager'], view: ByItself },
  staff: { name: 'Staff', icon: 'staff', roles: ['manager'], view: Staff },
  settings: { name: 'Settings', icon: 'settings', roles: ['manager'], view: SettingsPage },
  security: { name: 'Security', icon: 'shield', roles: ['manager'], view: Security },
  // Simulated attacks belong to training. In a real office they would write into a real log.
  breakin: { name: 'Break-in room', icon: 'breakin', roles: training ? ['manager'] : [], view: BreakIn },
  privacy: { name: 'Privacy', icon: 'eye', roles: ['manager'], view: Privacy },
} as const
type Page = keyof typeof pages
/** The pages in groups, by the work that they belong to. Everybody finds their own first page on top. */
const admissions = { name: 'Admissions', pages: ['today', 'week', 'stages', 'students', 'applications'] as Page[] }
const shelvesOf: Record<Me['person']['role'], { name: string; pages: Page[] }[]> = {
  counsellor: [admissions],
  lead: [{ name: 'Team', pages: ['team', 'office'] }, admissions, { name: 'Insight', pages: ['results'] }],
  manager: [
    { name: 'Office', pages: ['office', 'team', 'staff'] },
    admissions,
    { name: 'Insight', pages: ['results', 'channels', 'automations'] },
    { name: 'Control', pages: ['security', 'privacy', 'breakin', 'settings'] },
  ],
}
const first: Record<Me['person']['role'], Page> = { counsellor: 'today', lead: 'team', manager: 'office' }

export function useRoute() {
  const read = () => {
    const [path = '', query = ''] = location.hash.replace(/^#\/?/, '').split(/\?(.*)/s),
      [page = '', id = ''] = path.split('/')
    return { page, id, query }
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
    // A manager has switched something on or off that decides which pages there are.
    const again = () => void get<Me>('/api/me').then(setMe, () => {})
    addEventListener('educrm-settings', again)
    return () => {
      removeEventListener('educrm-switched', switched)
      removeEventListener('educrm-settings', again)
    }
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
      if (!document.hidden) setCut('')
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
    // Nothing of a student stands on a window that nobody looks at: not in the overview of all windows, and not in the first moment after it comes
    // back. Somebody may have carried the computer away in between, so the office has to say yes first. A call goes on underneath.
    const back = () => {
      setCut((c) => c || 'check')
      if (!document.hidden) void look()
    }
    // The browser can bring a whole page back from its memory, as it was when somebody left it.
    const shown = (e: PageTransitionEvent) => {
      if (!e.persisted) return
      setCut((c) => c || 'check')
      void look()
    }
    addEventListener('pageshow', shown)
    document.addEventListener('visibilitychange', back)
    return () => {
      on = false
      clearTimeout(timer)
      clearInterval(watch)
      document.removeEventListener('visibilitychange', back)
      removeEventListener('pageshow', shown)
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
  const mine = (Object.keys(pages) as Page[]).filter(
    (p) => (pages[p].roles as readonly string[]).includes(me.person.role) && (p !== 'applications' || me.universities),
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
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing && keysOn())) {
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
  const View = pages[page].view as (props: any) => ReactNode
  const shelves = shelvesOf[me.person.role]
    .map((s) => ({
      name: s.name,
      items: s.pages
        .filter((p) => mine.includes(p))
        .map((p) => ({
          page: p as string,
          name: pages[p].name as string,
          icon: pages[p].icon as string,
          mark: p === 'today' ? pulse?.waiting : undefined,
        })),
    }))
    .filter((s) => s.items.length)
  return (
    <div
      className="shell office"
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
      <Rail me={me} shelves={shelves} here={page} account={<Account me={me} change={() => setKey(true)} />} />
      <Topline me={me} find={() => setFind(true)} walkIn={() => setWalkin(true)} lock={signOut} />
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
