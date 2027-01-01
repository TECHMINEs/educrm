import { Fragment, useEffect, useRef, useState } from 'react'
import { registerSeat } from './seat.ts'
import { Icon, channelName, clockTime } from './bits.tsx'
import { useLight } from './look.tsx'
import { Letter } from './gates.tsx'
import { did } from './did.ts'
import type { Channel } from '../../core/types.ts'
import type { DemoTools } from '../../demo/office.ts'

/**
 * One student from the first message to a new counsellor, in about a minute. Nothing here is a drawing: the two computers are the real screens,
 * each with its own key and sign-in, and the buttons that light up are really pressed.
 */
type Seat = {
  be: (person: number) => Promise<void>
  get: (path: string) => Promise<any>
  post: (path: string, data?: object) => Promise<any>
}
type Frame = Window & { seat?: Seat }
type Message = { id: number; channel: Channel; kind: string; mine: boolean; text: string; photo: string }
type Entry = {
  id: number
  at: number
  action: string
  detail: string
  person: string | null
  device: string | null
  seal: string
}
type Look = 'phone' | 'left' | 'right'

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function until<T>(find: () => T | null | undefined | false, ms = 6000): Promise<T | null> {
  for (const end = Date.now() + ms; Date.now() < end; await pause(80)) {
    try {
      const found = find()
      if (found) return found
    } catch {
      /* the frame is just loading */
    }
  }
  return null
}
/** Lights a button of the real screen up, and presses it. */
async function press(w: Frame, selector: string, words = '', ms = 6000, near = '') {
  const b = await until(
    () =>
      [...w.document.querySelectorAll<HTMLButtonElement>(selector)].find(
        (x) =>
          !x.disabled &&
          x.offsetParent &&
          (x.textContent ?? '').includes(words) &&
          (x.parentElement?.textContent ?? '').includes(near),
      ),
    ms,
  )
  if (!b) return null
  b.scrollIntoView({ block: 'center' })
  b.classList.add('lit')
  await pause(750)
  const said = b.textContent ?? ''
  b.classList.remove('lit')
  b.click()
  return said
}
/** A press on a button higher up moves the conversation there. The newest message comes back into sight after it. */
const newest = (w: Frame) => {
  for (const e of w.document.querySelectorAll('.timeline, .middle')) e.scrollTop = e.scrollHeight
}
const names = ['Tara Menon', 'Naina Sood', 'Mehak Suri', 'Zoya Khan', 'Diya Rao', 'Kavya Nair', 'Meher Gill']
export function Story({ demo, end }: { demo: DemoTools; end: (then?: 'student' | 'counsellor' | 'breakin') => void }) {
  const left = useRef<HTMLIFrameElement>(null),
    right = useRef<HTMLIFrameElement>(null),
    box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(-1),
    [busy, setBusy] = useState(true),
    [playing, setPlaying] = useState(!matchMedia('(prefers-reduced-motion: reduce)').matches),
    [who, setWho] = useState<{ left: string; right: string }>({ left: '', right: '' }),
    [look, setLook] = useState<Look>('phone'),
    [lines, setLines] = useState<Message[]>([]),
    [log, setLog] = useState<Entry[]>([]),
    [stuck, setStuck] = useState(false)
  // Everything about this one run. It is never shown, so it needs no state.
  const run = useRef({
    n: Math.floor(Math.random() * 1e5),
    id: 0,
    ref: '',
    owner: 0,
    ownerName: '',
    next: 0,
    nextName: '',
    people: [] as { id: number; name: string; role: string; team: string | null }[],
    desk: null as Awaited<ReturnType<typeof registerSeat>> | null,
    /** What she wrote stands on her own phone in full. */
    said: new Map<number, string>(),
    closed: false,
  }).current
  const name = names[run.n % names.length]!,
    first = name.split(' ')[0]!,
    mail = `${first.toLowerCase()}${run.n}@example.com`,
    phone = `+9198005${String(run.n).padStart(5, '0')}`
  const frame = (f: typeof left) => f.current!.contentWindow as Frame,
    open = async (f: typeof left, person: number, path: string) => {
      const w = frame(f)
      await until(() => w.seat, 15_000)
      w.location.hash = `#/${path}`
      await w.seat!.be(person)
    },
    student = async (body: { text?: string; [k: string]: unknown }) => {
      const r = await run.desk!.post('/api/practice', { ...(run.id ? { student: run.id } : {}), ...body })
      if (body.text) run.said.set(r.eventId, body.text)
      return r
    },
    short = (full: string) => full.split(' ')[0] ?? full

  const steps: { title: string; text: () => string; look: Look; wait: number; go: () => Promise<unknown> }[] = [
    {
      title: 'A student messages on WhatsApp',
      text: () =>
        `EduCRM assigns ${first} to ${short(run.ownerName)} based on language, course, and current workload. ${first} included a phone number written in words and an email address — both are automatically masked before anyone opens the message.${run.closed ? ' Because the office is currently closed, an automated reply has already been sent.' : ''}`,
      look: 'left',
      wait: 8500,
      go: async () => {
        const r = await student({
          channel: 'whatsapp',
          phone,
          text: `Namaste! BBA ki fees kitni hai? Papa ka number nau aath shunya shunya paanch ek do teen chaar paanch hai, meri mail ${mail}`,
          about: { name, course: 'BBA', city: 'Gurgaon', language: 'Hindi', under18: false, source: 'WhatsApp' },
        })
        run.id = r.studentId
        run.owner = r.ownerId
        run.ownerName = r.owner
        run.ref = (await run.desk!.get(`/api/students/${run.id}`)).ref
        setWho((x) => ({ ...x, left: `${r.owner}, counsellor` }))
        run.closed = (await run.desk!.get(`/api/practice/${run.id}`)).messages.some((m: Message) => !m.mine)
        await open(left, run.owner, `today/${run.id}`)
        await until(() => frame(left).document.querySelector('.timeline .foundone'))
        await pause(400)
        frame(left).document.querySelector('.timeline .card')?.scrollIntoView({ block: 'center' })
      },
    },
    {
      title: 'Replying without exposing contact details',
      text: () =>
        `${short(run.ownerName)} saves the parent’s phone number and the student’s email without ever seeing them, then sends an approved reply. Calls and messages are routed through the office number — no role, not even a manager, can reveal raw contact details.`,
      look: 'left',
      wait: 7500,
      go: async () => {
        const w = frame(left)
        await press(w, '.foundone button', 'a parent’s', 3000, 'phone number')
        await pause(400)
        await press(w, '.foundone button', 'the student’s', 3000, 'email address')
        await pause(500)
        if (!(await press(w, '.idea .does button', 'Insert', 1500))) {
          // At night the first question has been answered already.
          const t = await until(() => w.document.querySelector<HTMLTextAreaElement>('.write textarea'))
          if (t) {
            const set = Object.getOwnPropertyDescriptor(
              (w as unknown as typeof globalThis).HTMLTextAreaElement.prototype,
              'value',
            )!.set!
            set.call(t, `Hi ${first}, I am here now. Shall I send you the full fee sheet?`)
            t.dispatchEvent(new (w as unknown as typeof globalThis).Event('input', { bubbles: true }))
          }
        }
        await pause(900)
        await press(w, '.write button', 'Send')
      },
    },
    {
      title: 'Email, SMS, phone, and walk-ins on one timeline',
      text: () =>
        `Four more interactions arrive from different channels, and all of them land on ${first}’s single timeline with the same counsellor.`,
      look: 'left',
      wait: 7000,
      go: async () => {
        await student({
          channel: 'email',
          email: mail,
          text: 'My marksheet\nIs this enough for the application?',
          specimen: true,
        })
        await pause(1300)
        await student({ channel: 'sms', text: 'Is hostel available for girls?' })
        await pause(1300)
        await student({ channel: 'call', about: { missed: true, seconds: 0 } })
        await pause(1300)
        await student({ channel: 'walkin', text: 'Came with her father and saw the campus.' })
      },
    },
    {
      title: 'Scheduling detected from the message',
      text: () =>
        `${first} asks for a call tomorrow at 11 AM. EduCRM detects dates and times in English, Hindi, and Hinglish and prompts the counsellor to schedule it. Now imagine ${short(run.ownerName)} steps away.`,
      look: 'left',
      wait: 7000,
      go: async () => {
        await student({ channel: 'whatsapp', text: 'Kal subah 11 baje call kijiye please' })
        await press(frame(left), '.promise button', 'Plan it')
        await pause(400)
        newest(frame(left))
      },
    },
    {
      title: 'Reassigning to an available colleague',
      text: () =>
        `${who.right.split(',')[0] || 'The team lead'} opens ${first}’s file and reassigns it to an available Hindi-speaking counsellor.`,
      look: 'right',
      wait: 2500,
      go: async () => {
        const team = run.people.find((p) => p.id === run.owner)?.team,
          lead = run.people.find((p) => p.role === 'lead' && p.team === team)!
        setWho((x) => ({ ...x, right: `${lead.name}, team lead` }))
        const w = frame(right)
        await open(right, lead.id, `students/${run.id}`)
        await until(() => w.document.querySelector('.timeline li'))
        await pause(900)
        await press(w, '.acts .onlymedium', '', 600)
        await press(w, '.filetabs button:last-child')
        await press(w, 'aside.file button', 'Give to someone else')
        const said = await press(w, '.choose.people button')
        const found = run.people.find((p) => said?.includes(p.name))
        if (!found) throw new Error('nobody was chosen')
        run.next = found.id
        run.nextName = found.name
      },
    },
    {
      title: 'Instant handoff across screens',
      text: () =>
        `Even with ${short(run.ownerName)}’s screen still open, the file is cleared immediately. ${short(run.nextName)} receives the full history along with a brief summary of open questions and promised follow-ups — generated locally with no external AI.`,
      look: 'left',
      wait: 8500,
      go: async () => {
        await until(() => frame(left).document.querySelector('.handed'), 5000)
        setWho((x) => ({ ...x, right: `${run.nextName}, counsellor` }))
        await open(right, run.next, `today/${run.id}`)
        await until(() => frame(right).document.querySelector('.timeline li'))
      },
    },
    {
      title: 'Access stays revoked after reload',
      text: () =>
        `If ${short(run.ownerName)} reloads the old link, access is denied and the attempt is recorded in the audit log. The response gives no clue whether the student exists.`,
      look: 'left',
      wait: 6500,
      go: async () => {
        const w = frame(left)
        w.location.reload()
        await pause(600)
        await until(() => w.seat && w.document.querySelector('.student .empty, .student .problem, .student p'), 9000)
      },
    },
    {
      title: 'Every action is in the audit log',
      text: () =>
        `Every view, message, reassignment, and blocked attempt on ${first}’s file is logged with the staff member and device. Each entry is hash-chained to the previous one so tampering is immediately detectable.`,
      look: 'right',
      wait: 0,
      go: async () => {
        did('story')
      },
    },
  ]
  const last = at === steps.length - 1 && !busy
  // Whoever hurries through with "Next" must not press the button that comes up in its place.
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!last && !stuck) return
    const t = setTimeout(() => setSettled(true), 900)
    return () => clearTimeout(t)
  }, [last, stuck])

  // The student's phone and the log follow what really happens.
  useEffect(() => {
    let on = true
    void (async () => {
      run.desk = await registerSeat(demo, 'Manager’s second screen')
      await run.desk.post('/api/login', { person: 1, password: 'practice' })
      run.people = (await run.desk.get('/api/people')).people
      await until(() => frame(left)?.seat && frame(right)?.seat, 20_000)
      if (on) void next(0)
    })().catch(() => setStuck(true))
    const t = setInterval(() => {
      if (!run.id || !run.desk) return
      void run.desk.get(`/api/practice/${run.id}`).then(
        (r) => on && setLines(r.messages),
        () => {},
      )
      if (run.ref)
        void run.desk.get(`/api/log?student=${run.ref}`).then(
          (r) => on && setLog(r.entries),
          () => {},
        )
    }, 600)
    return () => {
      on = false
      clearInterval(t)
    }
  }, [])
  const turn = useRef(-1)
  const back = () => {
    if (busy || at <= 0) return
    const i = at - 1
    setPlaying(false)
    setAt(i)
    setLook(steps[i]!.look)
  }
  const next = async (i: number) => {
    if (i >= steps.length) return
    // Stepping forward through an already-played step only updates the view without re-sending live actions.
    if (turn.current >= i) {
      setAt(i)
      setLook(steps[i]!.look)
      return
    }
    turn.current = i
    setBusy(true)
    setAt(i)
    setLook(i ? steps[i]!.look : 'phone')
    try {
      await steps[i]!.go()
      setLook(steps[i]!.look)
    } catch (e) {
      console.error(e)
      setStuck(true)
    }
    setBusy(false)
  }
  useEffect(() => {
    if (busy || !playing || stuck || at < 0 || at >= steps.length - 1) return
    const t = setTimeout(() => void next(at + 1), steps[at]!.wait)
    return () => clearTimeout(t)
  }, [busy, playing, at, stuck])
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight })
  }, [lines.length])
  // Every new message flies from the phone through the slot in the wall to the computers, or back.
  const stage = useRef<HTMLElement>(null),
    letter = useRef<HTMLDivElement>(null),
    seen = useRef(0),
    light = useLight()
  useEffect(() => {
    const m = lines.at(-1),
      more = lines.length > seen.current
    seen.current = lines.length
    const el = letter.current,
      at = (q: string) => {
        const a = stage.current!.querySelector(q)!.getBoundingClientRect()
        return `translate(${a.x + a.width / 2 - 22}px, ${a.y + a.height / 2 - 15}px)`
      }
    if (!m || !more || !el || matchMedia('(prefers-reduced-motion: reduce), (max-width: 1080px)').matches) return
    const way = [at('.storyphone'), at('.wall i'), at(look === 'right' ? '.right' : '.left')]
    if (!m.mine) way.reverse()
    const flight = el.animate(
      [
        { transform: `${way[0]} scale(.6)`, opacity: 0 },
        { transform: `${way[0]} scale(1)`, opacity: 1, offset: 0.12 },
        { transform: `${way[1]} scale(.8)`, opacity: 1, offset: 0.48 },
        { transform: `${way[1]} scale(.8)`, opacity: 1, offset: 0.58 },
        { transform: `${way[2]} scale(1)`, opacity: 1, offset: 0.9 },
        { transform: `${way[2]} scale(.6)`, opacity: 0 },
      ],
      { duration: 1500, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' },
    )
    return () => flight.cancel()
  }, [lines.length])
  const step = steps[Math.max(0, at)]!
  return (
    <main
      className="story"
      ref={stage}
      data-look={look}
      data-last={last || undefined}
      data-light={light}
      data-two={who.right ? '' : undefined}
    >
      <div className="outdoors" aria-hidden="true" />
      <div className="indoors" aria-hidden="true" />
      <div className="wall" aria-hidden="true">
        <i>
          <Icon name="lock" size={14} />
        </i>
      </div>
      <div className="bench" aria-hidden="true" />
      <div className="flying" ref={letter} aria-hidden="true">
        <Letter />
      </div>
      <section className="storyphone" aria-label="The student’s phone">
        <div className="phone">
          <header>
            <b>{name}</b>
            <small>the student</small>
          </header>
          <div className="thread" ref={box}>
            {lines.map((m) => (
              <p key={m.id} className={m.mine ? 'mine' : ''}>
                <small>{channelName[m.channel]}</small>
                {m.photo && <Icon name="photo" />}
                {m.kind === 'call'
                  ? 'Called the college'
                  : m.kind === 'visit'
                    ? 'Went to the front desk'
                    : (run.said.get(m.id) ?? m.text)}
              </p>
            ))}
          </div>
        </div>
      </section>
      {(['left', 'right'] as const).map((side) => (
        <section key={side} className={`storydesk ${side}`} aria-label={who[side] || 'A computer in the office'}>
          <p>
            <Icon name="office" size={16} />
            <b>{side === 'right' && last ? 'The log' : who[side] || 'Office computer'}</b>
            {!(side === 'right' && last) && <span>registered, on the office network</span>}
          </p>
          <iframe
            ref={side === 'left' ? left : right}
            src={`./?seat=${side === 'left' ? 'Counter 21' : 'Counter 22'}`}
            title={who[side] || 'Office computer'}
            inert
          />
          {!who[side] && (
            <p className="locked">
              <Icon name="lock" />
              Locked until signed in
            </p>
          )}
          {side === 'right' && last && (
            <ol className="storylog">
              {log.map((e) => (
                <li key={e.id} className={e.action === 'refused' ? 'stop' : ''}>
                  <time>{clockTime(e.at)}</time>
                  <span>
                    <b>{e.action}</b> {e.detail}
                  </span>
                  <span>
                    {e.person ?? 'EduCRM'}
                    {e.device ? `, ${e.device}` : ''}
                  </span>
                  <code>{e.seal}</code>
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}
      <section className="storytext" aria-live="polite">
        <div>
          <h1>{at < 0 ? 'Setting up three office devices' : step.title}</h1>
          <p>
            {stuck && at === turn.current
              ? 'The walkthrough paused here. Both screens are live, so you can continue exploring directly.'
              : at < 0
                ? 'Each browser generates its own non-exportable device key, just like in a real office.'
                : busy && at === 0
                  ? `${first} is sending a message…`
                  : step.text()}
          </p>
          {last && (
            <p className="real">
              Every screen and rule above ran live in your browser with synthetic data. In production, the same app runs
              on a single office server and restricts access to registered devices on the office network.
            </p>
          )}
        </div>
        <div className="storykeys">
          <ol aria-label={`Step ${Math.max(1, at + 1)} of ${steps.length}`}>
            {steps.map((_, i) => (
              <li key={i} className={i < at ? 'done' : i === at ? 'now' : ''} />
            ))}
          </ol>
          {last || (stuck && at === turn.current) ? (
            <Fragment key="end">
              <button disabled={busy || at <= 0} onClick={back}>
                Back
              </button>
              <button className="main" disabled={!settled} onClick={() => end('breakin')}>
                Try to break in
              </button>
              <button disabled={!settled} onClick={() => end('student')}>
                Be the student
              </button>
              <button disabled={!settled} onClick={() => end('counsellor')}>
                Open counsellor view
              </button>
            </Fragment>
          ) : (
            <Fragment key="on">
              <button disabled={busy || at <= 0} onClick={back}>
                Back
              </button>
              <button aria-pressed={!playing} onClick={() => setPlaying(!playing)}>
                {playing ? 'Pause' : 'Play'}
              </button>
              <button className="main" disabled={busy} onClick={() => void next(at + 1)}>
                Next
              </button>
              <button className="quiet" onClick={() => end()}>
                Leave
              </button>
            </Fragment>
          )}
        </div>
      </section>
    </main>
  )
}
