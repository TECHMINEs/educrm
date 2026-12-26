import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/ibm-plex-sans/index.css'
import '@fontsource/ibm-plex-sans-devanagari/400.css'
import '../../web/src/style.css'
import './page.css'
import { fromB64, random, toB64 } from '../../core/crypto.ts'
import { newPair, publicOf, seal, unseal } from '../../core/seal.ts'
import { keptLang, setLang, useLang } from '../../web/src/lang/lang.ts'
import { useCall, type Line, type Note } from '../../web/src/call.ts'

/** What a student sees on the college's website. Everything is locked here, in this browser, before it leaves. */
const base = location.origin
let officeKey = ''
type College = { key: string; college: string; courses: string[] }
const askCollege = async (): Promise<College> => (await fetch(`${base}/key`)).json()
async function letter(provider: string, raw: object) {
  officeKey ||= (await askCollege()).key
  const res = await fetch(`${base}/web`, {
    method: 'POST',
    body: JSON.stringify(seal(officeKey, { provider, headers: {}, raw: JSON.stringify(raw) })),
  })
  if (!res.ok) throw new Error('This could not be sent. Please try again.')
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

function Enquiry({ courses }: { courses: string[] }) {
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
      under18: false,
      parentPhone: '',
      allowed: ['webchat', 'whatsapp'],
    }),
    [sent, setSent] = useState(sessionStorage.getItem('sent') === '1'),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState('')
  // Until somebody chooses, the language of this page is the best guess.
  const speaks = f.language || (useLang() === 'hi' ? 'Hindi' : 'English')
  const put = (x: Partial<typeof f>) => set((o) => ({ ...o, ...x }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await letter('web', { form: true, id: toB64(random(9)), chat: address, ...f, language: speaks })
      if (f.text.trim()) write(f.text.trim())
      sessionStorage.setItem('sent', '1')
      setSent(true)
    } catch (x) {
      setProblem((x as Error).message)
    }
    setBusy(false)
  }
  if (sent) return <Chat chat={chat} address={address} />
  return (
    <form className="grid" onSubmit={submit}>
      <h1>Ask us about admission</h1>
      <p className="lead">A counsellor who speaks your language answers, here or on WhatsApp.</p>
      <label>
        Your name
        <input required autoComplete="name" value={f.name} onChange={(e) => put({ name: e.target.value })} />
      </label>
      <label>
        Phone
        <input
          required
          inputMode="tel"
          autoComplete="tel"
          pattern="[+0-9 \-]{10,16}"
          value={f.phone}
          onChange={(e) => put({ phone: e.target.value })}
        />
      </label>
      <label>
        Email
        <input type="email" autoComplete="email" value={f.email} onChange={(e) => put({ email: e.target.value })} />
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
        <textarea required rows={3} value={f.text} onChange={(e) => put({ text: e.target.value })} />
      </label>
      <fieldset>
        <legend>You may answer me by</legend>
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
              checked={f.allowed.includes(k)}
              onChange={(e) =>
                put({ allowed: e.target.checked ? [...f.allowed, k] : f.allowed.filter((x) => x !== k) })
              }
            />
            {t}
          </label>
        ))}
      </fieldset>
      <label className="tick all">
        <input type="checkbox" checked={f.under18} onChange={(e) => put({ under18: e.target.checked })} />I am under 18
      </label>
      {f.under18 && (
        <label className="all">
          A parent’s phone. We ask them first.
          <input
            required
            inputMode="tel"
            value={f.parentPhone}
            onChange={(e) => put({ parentPhone: e.target.value })}
          />
        </label>
      )}
      {problem && <p className="problem">{problem}</p>}
      <button className="main" disabled={busy}>
        Send my question
      </button>
      <p className="hint">
        We use this only to answer you about admission. Your message is locked in this browser and can be opened only in
        our office. Write STOP any time, or ask us to delete everything.
      </p>
    </form>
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

function Chat({ chat, address }: { chat: { id: string; secret: Uint8Array }; address: string }) {
  const [mine, setMine] = useState(written),
    [theirs, setTheirs] = useState<{ text: string; at: number }[]>([]),
    [text, setText] = useState(''),
    [problem, setProblem] = useState('')
  useEffect(() => {
    let on = true,
      wait = 3000,
      after = ''
    const ask = async () => {
      if (!on) return
      try {
        const { letters } = await (await fetch(`${base}/chat/${chat.id}?after=${encodeURIComponent(after)}`)).json()
        if (letters.length) {
          after = letters.at(-1).id
          wait = 3000
          const fresh = letters.flatMap((l: any) => {
            try {
              return [unseal<Said>(chat.secret, l.sealed)]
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
  const send = async (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    try {
      await letter('web', { id: toB64(random(9)), chat: address, text: t })
      setMine(write(t))
      setText('')
      setProblem('')
    } catch (x) {
      setProblem((x as Error).message)
    }
  }
  const all = [...mine.map((m) => ({ ...m, mine: true })), ...theirs.map((m) => ({ ...m, mine: false }))].sort(
    (a, b) => a.at - b.at,
  )
  return (
    <div className="chat">
      <h1>Your question has arrived</h1>
      <p className="lead">
        Keep this page open to see the answer here. A counsellor also uses the other ways you ticked.
      </p>
      <div className="thread" aria-live="polite">
        {all.map((m, i) => (
          <p key={i} translate="no" className={m.mine ? 'mine' : ''}>
            {m.text}
          </p>
        ))}
      </div>
      {problem && <p className="problem">{problem}</p>}
      <form className="phonewrite" onSubmit={(e) => void send(e)}>
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" placeholder="Write more" />
        <button className="main" disabled={!text.trim()}>
          Send
        </button>
      </form>
    </div>
  )
}
function Video({ room }: { room: string }) {
  const [joined, setJoined] = useState(false),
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
      <div className="chat">
        <h1>Your counsellor is waiting</h1>
        <p className="lead">The picture and sound go straight between you two. Nothing is recorded.</p>
        <button className="main" onClick={() => setJoined(true)}>
          Join the video call
        </button>
      </div>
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
    </div>
  )
}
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
    <main className="student-page">
      <header>
        <p className="mark">
          <img src="./icon.svg" alt="" width="30" height="30" />
          <span translate="no">{college?.college}</span>
        </p>
        <button className="small" translate="no" onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}>
          {lang === 'hi' ? 'English' : 'हिंदी'}
        </button>
      </header>
      {room ? <Video room={room} /> : <Enquiry courses={college?.courses ?? []} />}
    </main>
  )
}
setLang(keptLang(), false)
createRoot(document.getElementById('root')!).render(<Page />)
