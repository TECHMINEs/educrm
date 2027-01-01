import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { get, isDemo, post, registerDevice } from './door.ts'
import { Icon, useOffice } from './bits.tsx'
import { LookButton } from './look.tsx'
import { Arches, Brand } from './mark.tsx'
import { Choices, Front, Strip, training } from './training.tsx'
import type { DemoTools } from '../../demo/office.ts'
import { roleName, type Early, type Gate } from './app.tsx'

/** What stands before the work: the frame of every page on which nobody is signed in. No picture of a full office, no number, no name of a student. */
export function Entry({ tools, side, children }: { tools?: ReactNode; side?: ReactNode; children: ReactNode }) {
  return (
    <div className="frame entry">
      {tools && <Strip>{tools}</Strip>}
      <main className="entrance">
        <section className="entryside">
          <Brand size={34} />
          {side ?? (
            <div className="entrywords">
              <h2>The admissions desk</h2>
              <p>Every conversation with a student in one place, open only here.</p>
            </div>
          )}
          <Arches fit="xMidYMin slice" />
        </section>
        <section className="entryform">
          <div className="entrytools">
            <LookButton />
          </div>
          <div className="entrycard">{children}</div>
          <p className="entryfoot">
            <Icon name="shield" size={16} />
            <span>
              {training
                ? 'Training office. Every student is made up.'
                : 'Opens on registered computers in the office network. Every entry is logged.'}
            </span>
          </p>
        </section>
      </main>
    </div>
  )
}
export const Stamp = ({ children, look = '' }: { children: string; look?: string }) => (
  <p className={`gate ${look}`}>
    <Icon name={look === 'bad' ? 'lock' : 'shield'} size={16} />
    <span>{children}</span>
  </p>
)

export function Door({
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
  const inTraining = Boolean(story)
  const side =
    training && gate !== 'setup' ? (
      <Front story={story && place === 'office' ? () => press('story') : undefined} soon={early === 'story'} />
    ) : undefined
  if (gate === 'loading')
    return (
      <Entry tools={tools} side={side}>
        {inTraining && place === 'office' ? (
          <Choices guide={() => press('guide')} pick={press} early={early} filing={{ part: 1, words: '' }} />
        ) : (
          <div className="opening2" role="status">
            <i />
            <p>Opening the office…</p>
          </div>
        )}
      </Entry>
    )
  return (
    <Entry tools={tools} side={side}>
      {gate === 'gone' && (
        <>
          <Stamp look="bad">No connection</Stamp>
          <h1>The office can’t be reached</h1>
          <p>Is this computer in the office network? If others see this too, the office server may be off.</p>
          <button className="main" onClick={() => location.reload()}>
            Try again
          </button>
        </>
      )}
      {gate === 'outside' && (
        <>
          <Stamp look="bad">Outside the office</Stamp>
          <h1>EduCRM opens only inside the office</h1>
          <p>
            This connection does not come from the office network. No record, no list and no name was loaded, and the
            attempt has been logged.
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
      {gate === 'signin' && <SignIn why={why} signIn={signIn} story={story} guide={story && (() => press('guide'))} />}
    </Entry>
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
    college?: string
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
  if (training && (story || data?.practice))
    return <Choices guide={guide} pick={(id) => void enter(id, 'practice')} why={why} problem={problem} />
  if (!data)
    return (
      <div className="opening2" role="status">
        <i />
        <p>Opening the office…</p>
      </div>
    )
  return (
    <>
      <Stamp look="good">This computer is registered</Stamp>
      <h1>Sign in</h1>
      {data.college && <p translate="no">{data.college}</p>}
      {why && <p className="notice quietly">{why}</p>}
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

/** The very first page of a real office. */
/** The app passes the first code behind the #, where it reaches this page and no server. It is taken from the address at once. */
const handed = (() => {
  const code = /^#code=([A-Z\d-]{8,20})$/.exec(location.hash)?.[1] ?? ''
  if (code) history.replaceState(null, '', location.pathname)
  return code
})()
function SetUp({ ranges, done }: { ranges: string[]; done: () => void }) {
  const [f, set] = useState({
      college: '',
      name: '',
      password: '',
      network: ranges[0] ?? '192.168.1.0/24',
      code: handed,
    }),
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
      <p>Once, on the computer that runs the office. Everything stays on it.</p>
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
  const [code, setCode] = useState(demo ? '' : handed),
    [problem, setProblem] = useState('')
  const enter = async () => {
    try {
      await registerDevice(code.trim().toUpperCase())
      registered()
    } catch (x) {
      setProblem((x as Error).message)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void enter()
  }
  // In training nobody has to learn what a code is before they have seen the desk. In an office, a person presses.
  useEffect(() => {
    if (training && !demo && handed) void enter()
  }, [])
  return (
    <>
      <Stamp>This computer is not registered</Stamp>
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
        {demo && <p className="hint">Managers generate codes under Security → Computers → Add one.</p>}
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
