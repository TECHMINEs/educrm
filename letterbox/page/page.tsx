import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/ibm-plex-sans/index.css'
import '@fontsource/ibm-plex-serif/500.css'
import '@fontsource/ibm-plex-sans-devanagari/400.css'
import '../../web/src/style.css'
import './page.css'
import './finish.css'
import { fromB64, random, toB64 } from '../../core/crypto.ts'
import { newPair, publicOf, seal, unseal } from '../../core/seal.ts'
import { keptLang, setLang, useLang } from '../../web/src/lang/lang.ts'
import { useCall, type Line, type Note } from '../../web/src/call.ts'
import { NoticeText } from '../../web/src/notice.tsx'
import { StandingCard, small } from '../../web/src/standing.tsx'
import { lightNow, Street } from '../../web/src/scenery.tsx'
import type { Standing } from '../../core/standing.ts'
import { version, type About } from '../../core/notice.ts'
import { MAX_TEXT, formProblem, needsPhone, phoneFits, textProblem } from '../../core/form.ts'

/** What a student sees on the college's website. Everything is locked here, in this browser, before it leaves. */
const base = location.origin
let officeKey = ''
type College = { key: string; college: string; courses: string[]; contact: string }
const askCollege = async (): Promise<College> => (await fetch(`${base}/key`)).json()
async function letter(provider: string, raw: object) {
  officeKey ||= (await askCollege()).key
  const res = await fetch(`${base}/web`, {
    method: 'POST',
    // A line that hangs gives no answer either. The same letter may be sent once more: it carries the same number, and the office takes it once.
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify(seal(officeKey, { provider, headers: {}, raw: JSON.stringify(raw) })),
  })
  if (!res.ok) throw new Error('This could not be sent. Please try again.')
}
/** A letter keeps its number for as long as its words are the same, so that a second try is no second letter. */
const numbers = new Map<string, string>()
const numberFor = (words: object) => {
  const key = JSON.stringify(words)
  if (!numbers.has(key)) numbers.set(key, toB64(random(9)))
  return numbers.get(key)!
}
/** The key of this chat stays in this tab. Close the tab and nobody can read the answers. */
function pair() {
  const kept = sessionStorage.getItem('chat')
  if (kept) {
    const { id, secret } = JSON.parse(kept)
    return { id, secret: fromB64(secret) }
  }
  const id = toB64(random(16)),
    { secret } = newPair()
  sessionStorage.setItem('chat', JSON.stringify({ id, secret: toB64(secret) }))
  return { id, secret }
}
const languages = [
  'Hindi',
  'English',
  'Punjabi',
  'Bengali',
  'Tamil',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Marathi',
  'Gujarati',
  'Urdu',
]

function Enquiry({ courses, about }: { courses: string[]; about: About }) {
  const chat = useRef(pair()).current,
    address = `${chat.id}.${publicOf(chat.secret)}`
  const [f, set] = useState({
      name: '',
      phone: '',
      email: '',
      course: '',
      city: '',
      language: '',
      text: '',
      // Nobody is taken for an adult or a child without having said so.
      under18: null as boolean | null,
      parentPhone: '',
      // Nothing is ticked beforehand: a yes has to be something they do (Act, section 6(1)).
      allowed: [] as string[],
    }),
    [sent, setSent] = useState(sessionStorage.getItem('sent') === '1'),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState('')
  // Until somebody chooses, the language of this page is the best guess.
  const lang = useLang(),
    speaks = f.language || (lang === 'hi' ? 'Hindi' : 'English')
  const put = (x: Partial<typeof f>) => {
    const next = { ...f, ...x }
    if (next.under18 !== true) next.parentPhone = ''
    set(next)
    if (problem && formProblem(next) !== problem) setProblem('')
  }
  const fieldFor = (message: string) => {
    if (!f.allowed.length) return 'routes'
    if (needsPhone(f.allowed) && !phoneFits(f.phone)) return 'phone'
    if (message.includes('email')) return 'email'
    if (message.includes('video')) return 'routes'
    if (f.phone.trim() && !phoneFits(f.phone)) return 'phone'
    if (textProblem(f.text)) return 'text'
    if (f.under18 === null) return 'age'
    if (f.under18 && !phoneFits(f.parentPhone)) return 'parent'
    return 'general'
  }
  const issue = problem && fieldFor(problem)
  const feedback = (key: string) =>
    issue === key ? (
      <p role="alert" id="enquiry-error" className="problem">
        {problem}
      </p>
    ) : null
  const field = (key: string) => ({
    'data-field': key,
    'aria-invalid': issue === key || undefined,
    'aria-describedby': issue === key ? 'enquiry-error' : undefined,
  })
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const wrong = formProblem(f)
    setProblem(wrong)
    if (wrong) {
      const focus = e.currentTarget.querySelector<HTMLElement>(`[data-field="${fieldFor(wrong)}"]`)
      requestAnimationFrame(() => {
        focus?.focus({ preventScroll: true })
        focus?.scrollIntoView({ block: 'center' })
      })
      return
    }
    setBusy(true)
    try {
      const form = { form: true, chat: address, ...f, text: f.text.trim(), language: speaks, notice: version }
      await letter('web', { ...form, id: numberFor(form) })
      write(f.text.trim())
      // Save only the permitted route names (no contact details) so the receipt matches what the student chose.
      sessionStorage.setItem('routes', JSON.stringify(f.allowed))
      sessionStorage.setItem('sent', '1')
      setSent(true)
    } catch (x) {
      setProblem((x as Error).message)
    }
    setBusy(false)
  }
  if (sent) return <Chat chat={chat} address={address} />
  return (
    <>
      <h1>Ask us about admission</h1>
      <p className="lead">Choose how you want the answer. A counsellor writes or calls back.</p>
      <form className="grid paper" onSubmit={submit}>
        <fieldset className="age-choice">
          <legend>How old are you?</legend>
          {(
            [
              [false, '18 or older'],
              [true, 'Under 18'],
            ] as const
          ).map(([k, t]) => (
            <label key={t} className="tick">
              <input
                type="radio"
                name="age"
                {...field('age')}
                checked={f.under18 === k}
                onChange={() => put({ under18: k })}
              />
              {t}
            </label>
          ))}
          {feedback('age')}
        </fieldset>
        {f.under18 && (
          <label className="all">
            A parent’s phone. We ask them first.
            <input
              inputMode="tel"
              {...field('parent')}
              value={f.parentPhone}
              onChange={(e) => put({ parentPhone: e.target.value })}
            />
            {feedback('parent')}
          </label>
        )}
        <fieldset className="route-choice">
          <legend>You may answer me by</legend>
          <span className="enquiry-hint">Choose at least one channel.</span>
          {(
            [
              ['webchat', 'Chat on this page'],
              ['whatsapp', 'WhatsApp'],
              ['call', 'Call'],
              ['sms', 'SMS'],
              ['email', 'Email'],
              ['video', 'Video'],
            ] as const
          ).map(([k, t]) => (
            <label key={k} className="tick">
              <input
                type="checkbox"
                {...field('routes')}
                checked={f.allowed.includes(k)}
                onChange={(e) =>
                  put({ allowed: e.target.checked ? [...f.allowed, k] : f.allowed.filter((x) => x !== k) })
                }
              />
              {t}
            </label>
          ))}
          {feedback('routes')}
        </fieldset>
        <h2 className="form-part">Your details</h2>
        <p className="enquiry-hint all">
          Only your name and question are always required here. Add contact details for the channels you select.
        </p>
        <label>
          Your name
          <input required autoComplete="name" value={f.name} onChange={(e) => put({ name: e.target.value })} />
        </label>
        <label>
          Phone
          <input
            inputMode="tel"
            autoComplete="tel"
            {...field('phone')}
            value={f.phone}
            onChange={(e) => put({ phone: e.target.value })}
          />
          {feedback('phone')}
        </label>
        <label>
          Email
          <input
            type="email"
            autoComplete="email"
            {...field('email')}
            value={f.email}
            onChange={(e) => put({ email: e.target.value })}
          />
          {feedback('email')}
        </label>
        <label>
          City
          <input value={f.city} onChange={(e) => put({ city: e.target.value })} />
        </label>
        <label>
          Course
          <select value={f.course} onChange={(e) => put({ course: e.target.value })}>
            <option value="">I don’t know yet</option>
            {courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label>
          I like to speak
          <select value={speaks} onChange={(e) => put({ language: e.target.value })}>
            {languages.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="all">
          Your question
          <textarea
            required
            rows={3}
            {...field('text')}
            value={f.text}
            onChange={(e) => put({ text: e.target.value })}
            aria-invalid={issue === 'text' || f.text.trim().length > MAX_TEXT || undefined}
          />
          {feedback('text')}
          {f.text.length >= 1500 && (
            <small className={f.text.trim().length > MAX_TEXT ? 'problem' : 'hint'}>
              {`${f.text.trim().length.toLocaleString('en-IN')} / ${MAX_TEXT.toLocaleString('en-IN')} characters`}
            </small>
          )}
        </label>
        {feedback('general')}
        <h2 className="form-part">Your permission</h2>
        <NoticeText about={about} lang={lang} />
        <button className="main" disabled={busy}>
          I agree, send my question
        </button>
        <p className="hint">Your message is locked in this browser and can be opened only in our office.</p>
      </form>
    </>
  )
}
type Said = { text: string; at: number }
/** What this student wrote, for as long as this tab is open. The letterbox has it only locked, and can't show it. */
const written = (): Said[] => {
  try {
    return JSON.parse(sessionStorage.getItem('mine') ?? '[]')
  } catch {
    return []
  }
}
const write = (text: string) => {
  const all = [...written(), { text, at: Date.now() }].slice(-60)
  sessionStorage.setItem('mine', JSON.stringify(all))
  return all
}

/** An invitation counts only if it leads to this very page. The words of a message can't send anybody elsewhere. */
const invited = (text: string) => {
  const at = text.lastIndexOf(`${base}/#video=`)
  if (at < 0) return null
  const room = /^[\w-]{16,40}/.exec(text.slice(at + base.length + 8))?.[0]
  return room ? { room, words: text.slice(0, at).trim() } : null
}
function Chat({ chat, address }: { chat: { id: string; secret: Uint8Array }; address: string }) {
  const [room, setRoom] = useState('')
  if (room) return <Video room={room} back={() => setRoom('')} />
  return <Thread chat={chat} address={address} join={setRoom} />
}
function Thread({
  chat,
  address,
  join,
}: {
  chat: { id: string; secret: Uint8Array }
  address: string
  join: (room: string) => void
}) {
  const storedRoutes = (() => {
    try {
      const raw = JSON.parse(sessionStorage.getItem('routes') ?? 'null')
      return Array.isArray(raw) ? raw.map(String) : null
    } catch {
      return null
    }
  })()
  // Conservative default: if an older tab has no saved routes, keep polling chat.
  const chatAllowed = storedRoutes ? storedRoutes.includes('webchat') : true
  const wayLabels: Record<string, string> = {
    webchat: 'chat here',
    whatsapp: 'WhatsApp',
    email: 'email',
    sms: 'SMS',
    call: 'a phone call',
    video: 'video',
  }
  const [mine, setMine] = useState(written),
    [theirs, setTheirs] = useState<{ text: string; at: number }[]>([]),
    [standing, setStanding] = useState<{ s: Standing; at: number } | null>(null),
    [text, setText] = useState(''),
    [chatError, setChatError] = useState(''),
    /** What was sent and hasn't arrived yet. Each keeps its number, and the next words can be written meanwhile. */
    [going, setGoing] = useState<{ id: string; text: string; at: number; failed: boolean }[]>([]),
    line = useRef(Promise.resolve())
  useEffect(() => {
    if (!chatAllowed) return
    let on = true,
      wait = 3000,
      after = ''
    const ask = async () => {
      if (!on) return
      // A page that nobody looks at doesn't ask. It asks at once when somebody comes back.
      if (document.hidden) {
        document.addEventListener('visibilitychange', () => void ask(), { once: true })
        return
      }
      try {
        const { letters } = await (await fetch(`${base}/chat/${chat.id}?after=${encodeURIComponent(after)}`)).json()
        if (letters.length) {
          after = letters.at(-1).id
          wait = 3000
          const fresh = letters.flatMap((l: any) => {
            try {
              const x = unseal<Said & { standing?: Standing }>(chat.secret, l.sealed)
              if (!x.standing) return [x]
              // An older state that comes late doesn't push a newer one away.
              const now = { s: x.standing, at: x.at }
              setStanding((old) => (old && old.at > now.at ? old : now))
              return []
            } catch {
              return []
            }
          })
          setTheirs((old) => [...old, ...fresh])
        }
      } catch {
        /* asked again below */
      }
      wait = Math.min(15000, wait * 1.15)
      setTimeout(ask, wait)
    }
    void ask()
    return () => {
      on = false
    }
  }, [])
  /** One after another, so that they arrive in the order in which they were written. */
  const post = (m: { id: string; text: string }) => {
    line.current = line.current.then(async () => {
      try {
        await letter('web', { id: m.id, chat: address, text: m.text })
        setGoing((all) => all.filter((x) => x.id !== m.id))
        setMine(write(m.text))
      } catch {
        setGoing((all) => all.map((x) => (x.id === m.id ? { ...x, failed: true } : x)))
      }
    })
  }
  const box = useRef<HTMLInputElement>(null)
  const send = (e: FormEvent) => {
    e.preventDefault()
    // The field itself is asked, not the last picture of it: a second press comes before the page is drawn again.
    const raw = box.current!.value
    const problem = textProblem(raw)
    if (problem) {
      setChatError(raw.trim() ? problem : '')
      return
    }
    setChatError('')
    const t = raw.trim()
    box.current!.value = ''
    setText('')
    const m = { id: toB64(random(9)), text: t, at: Date.now(), failed: false }
    setGoing((all) => [...all, m])
    post(m)
  }
  const reached = Boolean(standing || theirs.length)
  const offChat = storedRoutes ? storedRoutes.filter((r) => r !== 'webchat').map((r) => wayLabels[r] ?? r) : []
  const all = [...mine.map((m) => ({ ...m, mine: true })), ...theirs.map((m) => ({ ...m, mine: false }))].sort(
    (a, b) => a.at - b.at,
  )
  return (
    <>
      <h1>{reached ? 'The office has your question' : 'Sent for collection'}</h1>
      <p className="lead">
        {reached
          ? 'Answers in the chat appear here while this page is open. A counsellor also uses the other ways you ticked.'
          : !chatAllowed
            ? `Check ${offChat.join(' or ') || 'your chosen channel'} for the reply. You can close this tab.`
            : 'Keep this tab open to see chat replies. The office collects letters while its computer is on.'}
      </p>
      <div className="chat paper">
        {standing && (
          <StandingCard
            s={standing.s}
            at={standing.at}
            send={async (kind, file) => {
              await letter('web', { id: toB64(random(9)), chat: address, text: kind, photo: toB64(await small(file)) })
              setMine(write(kind))
            }}
          />
        )}
        <div className="thread" aria-live="polite">
          {all.map((m, i) => {
            const call = m.mine ? null : invited(m.text)
            return (
              <p key={i} translate="no" className={m.mine ? 'mine' : ''}>
                {call ? call.words : m.text}
                {call && (
                  <button className="main" translate="yes" onClick={() => join(call.room)}>
                    Join the video call
                  </button>
                )}
              </p>
            )
          })}
          {going.map((m) => (
            <div key={m.id} className="going">
              <p translate="no" className="mine">
                {m.text}
              </p>
              {m.failed ? (
                <p className="problem" role="alert">
                  <span>Nobody knows whether this arrived.</span>{' '}
                  <button
                    className="link"
                    onClick={() => {
                      setGoing((all) => all.map((x) => (x.id === m.id ? { ...x, failed: false } : x)))
                      post(m)
                    }}
                  >
                    Send it again
                  </button>{' '}
                  <small>The office takes it only once.</small>
                </p>
              ) : (
                <small>On its way</small>
              )}
            </div>
          ))}
        </div>
        {chatAllowed && (
          <form className="phonewrite" onSubmit={send}>
            <input
              ref={box}
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                if (chatError) setChatError('')
              }}
              aria-label="Message"
              placeholder="Write more"
            />
            <button className="main" disabled={!text.trim()}>
              Send
            </button>
          </form>
        )}
        {chatError && (
          <p className="problem" role="alert" style={{ paddingInline: 14 }}>
            {chatError}
          </p>
        )}
        <MyData chatAllowed={chatAllowed} address={address} said={(text) => setMine(write(text))} />
      </div>
    </>
  )
}
/** Stopping has to be as easy as beginning, and so has asking (Act, section 6(4); Rules, rule 14). */
function MyData({
  address,
  said,
  chatAllowed,
}: {
  chatAllowed: boolean
  address: string
  said: (text: string) => void
}) {
  const [done, setDone] = useState(''),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState('')
  const ask = async (asks: string, text: string) => {
    if (busy) return
    setBusy(true)
    try {
      const wish = { chat: address, text, ...(asks ? { asks } : {}) }
      await letter('web', { ...wish, id: numberFor(wish) })
      // Asked for a second time later, it is a new letter.
      numbers.delete(JSON.stringify(wish))
      said(text)
      setProblem('')
      setDone('Request sent. The office still needs to confirm it.')
    } catch (x) {
      setProblem((x as Error).message)
    }
    setBusy(false)
  }
  return (
    <details className="mydata">
      <summary>My data</summary>
      <div>
        {(
          [
            ...(chatAllowed ? ([['', 'STOP', 'Stop chat replies']] as const) : []),
            ['', 'STOP ALL', 'Stop all admissions messages'],
            ['copy', 'Please send me a copy of my data.', 'Send me a copy'],
            ['correct', 'Something about me is wrong. Please correct it.', 'Something is wrong'],
            ['delete', 'Please delete my data.', 'Delete my data'],
            ['nominate', 'I want to name somebody who may act for me about my data.', 'Somebody else acts for me'],
            ['complaint', 'I have a complaint about my data.', 'I have a complaint'],
          ] as const
        ).map(([asks, text, name]) => (
          <button key={name} className="small" disabled={busy} onClick={() => void ask(asks, text)}>
            {name}
          </button>
        ))}
      </div>
      <p>
        <button
          className="link"
          onClick={() => {
            // The key goes too, so nobody at this computer can read the answers, and nobody can bring them back.
            for (const k of ['chat', 'mine', 'sent', 'routes']) sessionStorage.removeItem(k)
            location.reload()
          }}
        >
          End this chat on this device
        </button>{' '}
        <small>
          Use this on a shared computer. The chat can’t be opened again. Your question stays with the office.
        </small>
      </p>
      {done && <p role="status">{done}</p>}
      {problem && <p className="problem">{problem}</p>}
    </details>
  )
}
function Video({ room, back }: { room: string; back?: () => void }) {
  // Whoever pressed the button in the chat has said yes already. A link from outside asks first, because the camera goes on.
  const [joined, setJoined] = useState(Boolean(back)),
    keys = useRef(newPair()).current
  const line = (): Line => {
    let on = true,
      after = ''
    return {
      say: (note) => {
        void letter('greet', { room, key: keys.publicKey, note }).catch(() => {})
      },
      close: () => {
        setTimeout(() => {
          on = false
        }, 0)
      },
      hear: (f) => {
        const ask = async () => {
          if (!on) return
          try {
            const { letters } = await (await fetch(`${base}/chat/${room}?after=${encodeURIComponent(after)}`)).json()
            for (const l of letters) {
              after = l.id
              try {
                f(unseal<Note>(keys.secret, l.sealed))
              } catch {
                /* meant for an earlier page */
              }
            }
          } catch {
            /* asked again below */
          }
          setTimeout(ask, 1200)
        }
        void ask()
      },
    }
  }
  const { mine, theirs, state } = useCall('student', joined ? line : null)
  if (!joined)
    return (
      <>
        <h1>Your counsellor is waiting</h1>
        <p className="lead">The picture and sound go straight between you two. Nothing is recorded.</p>
        <div className="paper">
          <button className="main" onClick={() => setJoined(true)}>
            Join the video call
          </button>
        </div>
      </>
    )
  return (
    <div className="screens big">
      <video ref={theirs} autoPlay playsInline />
      <video ref={mine} autoPlay playsInline muted className="me" />
      {state !== 'on' && (
        <p>
          {state === 'blocked'
            ? 'Please allow the camera and the microphone.'
            : state === 'over'
              ? 'The call is over. Thank you.'
              : 'Connecting…'}
        </p>
      )}
      {back && (
        <button className="small" onClick={back}>
          Back to the chat
        </button>
      )}
    </div>
  )
}
const light = lightNow(),
  narrow = matchMedia('(max-width: 760px)').matches
const room = /^#video=([\w-]+)$/.exec(location.hash)?.[1]
function Page() {
  const lang = useLang()
  const [college, setCollege] = useState<College | null>(null)
  useEffect(() => {
    void askCollege().then(
      (c) => {
        setCollege(c)
        if (c.college) document.title = c.college
      },
      () => {},
    )
  }, [])
  return (
    <main className="student-page" data-light={light}>
      <Street light={light} narrow={narrow} />
      <header>
        <p className="mark">
          <img src="./icon.svg" alt="" width="30" height="30" />
          <span translate="no">{college?.college}</span>
        </p>
        <button className="small" translate="no" onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}>
          {lang === 'hi' ? 'English' : 'हिंदी'}
        </button>
      </header>
      {room ? (
        <Video room={room} />
      ) : (
        <Enquiry
          courses={college?.courses ?? []}
          about={{ college: college?.college ?? '', contact: college?.contact ?? '' }}
        />
      )}
    </main>
  )
}
setLang(keptLang(), false)
createRoot(document.getElementById('root')!).render(<Page />)
