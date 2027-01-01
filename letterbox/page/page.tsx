import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import '../../web/src/style.css'
import './page.css'
import { fromB64, random, toB64 } from '../../core/crypto.ts'
import { newPair, publicOf, seal, unseal } from '../../core/seal.ts'
import { keptLang, setLang, useLang } from '../../web/src/lang/lang.ts'
import { useCall, type Line, type Note } from '../../web/src/call.ts'
import { NoticeText } from '../../web/src/notice.tsx'
import { StandingCard, small } from '../../web/src/standing.tsx'
import { Arches } from '../../web/src/mark.tsx'
import type { Standing } from '../../core/standing.ts'
import { version, type About } from '../../core/notice.ts'
import { collegeIn, fateOf, onlyChosen, type College } from '../../core/enquiry.ts'
import { MAX_TEXT, formProblem, needsPhone, phoneFits, textProblem } from '../../core/form.ts'

/** What a student sees on the college's website. Everything is locked here, in this browser, before it leaves. */
const base = location.origin
let officeKey = ''
/** Storage can be full or forbidden. Then things are kept only for as long as this page is open, and the page says so. */
const memory = new Map<string, string>()
let onlyMemory = false
const kept = {
  get: (k: string) => {
    if (memory.has(k)) return memory.get(k)!
    try {
      return sessionStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string) => {
    try {
      sessionStorage.setItem(k, v)
      memory.delete(k)
    } catch {
      memory.set(k, v)
      onlyMemory = true
    }
  },
  drop: (k: string) => {
    memory.delete(k)
    try {
      sessionStorage.removeItem(k)
    } catch {
      /* nothing was kept there */
    }
  },
}
const askCollege = async (): Promise<College> => {
  const res = await fetch(`${base}/key`, { signal: AbortSignal.timeout(12_000) }),
    c = res.ok ? collegeIn(await res.json()) : null
  if (!c) throw new Error('The office has not answered.')
  return c
}
/** It was surely not taken. `until` says from when a new try makes sense. */
class Refused extends Error {
  until: number
  constructor(message: string, seconds = 0) {
    super(message)
    this.until = seconds ? Date.now() + seconds * 1000 : 0
  }
}
async function letter(provider: string, raw: object) {
  if (!officeKey)
    try {
      officeKey = (await askCollege()).key
    } catch {
      throw new Refused('This was not sent: the office could not be reached. Please try again.')
    }
  const res = await fetch(`${base}/web`, {
      method: 'POST',
      // A line that hangs gives no answer either. The same letter may be sent once more: it carries the same number, and the office takes it once.
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify(seal(officeKey, { provider, headers: {}, raw: JSON.stringify(raw) })),
    }),
    fate = fateOf(res.status, res.headers.get('retry-after'))
  if (fate.is === 'refused')
    throw new Refused(
      fate.wait
        ? `This was not sent: too many messages came from this connection. Please try again in ${Math.ceil(fate.wait / 60)} min.`
        : 'This was not sent. Please check it and try again.',
      fate.wait,
    )
  if (fate.is === 'unknown')
    throw new Error('We could not find out whether this arrived. You can press again: the office takes it only once.')
}
/** The browser's own words for a line that hangs help nobody. Whether it arrived is unknown then, and a second try is safe: it has the same number. */
const inWords = (e: unknown) =>
  e instanceof DOMException || e instanceof TypeError
    ? navigator.onLine === false
      ? 'There is no connection. Nothing was lost: press again when you are online.'
      : 'We could not find out whether this arrived. You can press again: the office takes it only once.'
    : (e as Error).message
/** Asks before the page is closed while something in it exists nowhere else. */
function useHold(on: boolean) {
  useEffect(() => {
    if (!on) return
    const hold = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', hold)
    return () => removeEventListener('beforeunload', hold)
  }, [on])
}
/** Opened from its own icon, without the tabs of a browser. */
const installed = () => matchMedia('(display-mode: standalone)').matches
/** A letter keeps its number for as long as its words are the same, so that a second try is no second letter. */
const numbers = new Map<string, string>()
const numberFor = (words: object) => {
  const key = JSON.stringify(words)
  if (!numbers.has(key)) numbers.set(key, toB64(random(9)))
  return numbers.get(key)!
}
/** The key of this chat stays in this tab. Close the tab and nobody can read the answers. */
function pair() {
  const known = kept.get('chat')
  if (known) {
    const { id, secret } = JSON.parse(known)
    return { id, secret: fromB64(secret) }
  }
  const id = toB64(random(16)),
    { secret } = newPair()
  kept.set('chat', JSON.stringify({ id, secret: toB64(secret) }))
  return { id, secret }
}
/** The same tab can be open twice, with the same key. Whoever ends the chat in one of them ends it in all. */
const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('educrm-chat')
const forget = () => {
  // The key goes, so nobody at this computer can read the answers, and nobody can bring them back.
  for (const k of ['chat', 'mine', 'sent', 'sentat', 'routes']) kept.drop(k)
  location.reload()
}
const endHere = () => {
  tabs?.postMessage({ end: pair().id })
  forget()
}
tabs?.addEventListener('message', (e) => {
  if (kept.get('chat') && e.data?.end === pair().id) forget()
})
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

function Enquiry({ courses, about, done }: { courses: string[]; about: About; done: () => void }) {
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
    [sent, setSent] = useState(kept.get('sent') === '1'),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState('')
  // Until somebody chooses, the language of this page is the best guess.
  const lang = useLang(),
    speaks = f.language || (lang === 'hi' ? 'Hindi' : 'English')
  const put = (x: Partial<typeof f>) => {
    const next = { ...f, ...x }
    if (next.under18 !== true) next.parentPhone = ''
    set(next)
    if (problem && formProblem(onlyChosen(next)) !== problem) setProblem('')
  }
  const fieldFor = (message: string) => {
    if (!f.allowed.length) return 'routes'
    if (needsPhone(f.allowed) && !phoneFits(f.phone)) return 'phone'
    if (message.includes('email')) return 'email'
    if (message.includes('video')) return 'routes'
    if (textProblem(f.text)) return 'text'
    if (f.under18 === null) return 'age'
    if (f.under18 && !phoneFits(f.parentPhone)) return 'parent'
    return 'general'
  }
  const issue = problem && fieldFor(problem)
  useHold(busy)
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
    // This copy is what goes. Only what the chosen ways need is in it.
    const going = onlyChosen(f),
      wrong = formProblem(going)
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
      const form = { form: true, chat: address, ...going, text: going.text.trim(), language: speaks, notice: version }
      await letter('web', { ...form, id: numberFor(form) })
    } catch (x) {
      setProblem(inWords(x))
      setBusy(false)
      return
    }
    // From here it is taken, whatever happens to what this browser keeps.
    kept.set('sentat', String(Date.now()))
    write(going.text.trim())
    // Save only the permitted route names (no contact details) so the receipt matches what the student chose.
    kept.set('routes', JSON.stringify(going.allowed))
    kept.set('sent', '1')
    setSent(true)
    setBusy(false)
    done()
  }
  if (sent) return <Chat chat={chat} address={address} />
  const phoneToo = needsPhone(f.allowed),
    emailToo = f.allowed.includes('email')
  return (
    <form className="enquiry" onSubmit={submit} aria-busy={busy}>
      {/* While it is on its way nothing in it can be changed: what stands here is what was sent. */}
      <fieldset className="whole" disabled={busy}>
        <section>
          <h2>Your question</h2>
          <label>
            <span>Your question</span>
            <textarea
              required
              rows={4}
              placeholder="Fees, hostel, last date, documents…"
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
          <label>
            <span>Course</span>
            <select value={f.course} onChange={(e) => put({ course: e.target.value })}>
              <option value="">I don’t know yet</option>
              {courses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </section>
        <section>
          <h2>About you</h2>
          <div className="pairof">
            <label>
              <span>Your name</span>
              <input required autoComplete="name" value={f.name} onChange={(e) => put({ name: e.target.value })} />
            </label>
            <label>
              <span>City</span>
              <input autoComplete="address-level2" value={f.city} onChange={(e) => put({ city: e.target.value })} />
            </label>
          </div>
          <label>
            <span>I like to speak</span>
            <select value={speaks} onChange={(e) => put({ language: e.target.value })}>
              {languages.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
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
            <label>
              <span>A parent’s phone. We ask them first.</span>
              <input
                inputMode="tel"
                {...field('parent')}
                value={f.parentPhone}
                onChange={(e) => put({ parentPhone: e.target.value })}
              />
              {feedback('parent')}
            </label>
          )}
        </section>
        <section>
          <h2>How may we answer?</h2>
          <fieldset className="route-choice">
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
                  {...field('routes')}
                  checked={f.allowed.includes(k)}
                  onChange={(e) =>
                    put({ allowed: e.target.checked ? [...f.allowed, k] : f.allowed.filter((x) => x !== k) })
                  }
                />
                {t}
              </label>
            ))}
            {f.allowed.length === 1 && f.allowed[0] === 'webchat' && (
              <p className="onlyhere" role="status">
                <b>The answer then comes only here.</b>{' '}
                {installed()
                  ? 'If you close this app, this chat is gone.'
                  : 'If you close this page, this chat is gone.'}{' '}
                Tick one more way if you can’t keep it open.
              </p>
            )}
            {feedback('routes')}
          </fieldset>
          {(phoneToo || emailToo) && (
            <div className="pairof">
              {phoneToo && (
                <label>
                  <span>Phone</span>
                  <input
                    inputMode="tel"
                    autoComplete="tel"
                    {...field('phone')}
                    value={f.phone}
                    onChange={(e) => put({ phone: e.target.value })}
                  />
                  {feedback('phone')}
                </label>
              )}
              {emailToo && (
                <label>
                  <span>Email</span>
                  <input
                    type="email"
                    autoComplete="email"
                    {...field('email')}
                    value={f.email}
                    onChange={(e) => put({ email: e.target.value })}
                  />
                  {feedback('email')}
                </label>
              )}
            </div>
          )}
        </section>
        <section>
          <h2>Your permission</h2>
          <NoticeText about={about} lang={lang} />
        </section>
        {feedback('general')}
        <button className="main">{busy ? 'Sending…' : 'I agree, send my question'}</button>
        <p className="hint">Your message is locked in this browser and can be opened only in our office.</p>
      </fieldset>
    </form>
  )
}
type Said = { text: string; at: number }
/** A message that hasn't arrived yet. "unknown" may have arrived, "refused" surely hasn't. */
type Going = { id: string; text: string; at: number; is: 'going' | 'unknown' | 'refused'; why?: string; until?: number }
/** What this student wrote, for as long as this tab is open. The letterbox has it only locked, and can't show it. */
const written = (): Said[] => {
  try {
    return JSON.parse(kept.get('mine') ?? '[]')
  } catch {
    return []
  }
}
const write = (text: string) => {
  const all = [...written(), { text, at: Date.now() }].slice(-60)
  kept.set('mine', JSON.stringify(all))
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
      const raw = JSON.parse(kept.get('routes') ?? 'null')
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
    /** When the letterbox was last asked, and whether it answered. */
    [asked, setAsked] = useState<{ at: number; ok: boolean } | null>(null),
    /** What was sent and hasn't arrived yet. Each keeps its number, and the next words can be written meanwhile. */
    [going, setGoing] = useState<Going[]>([]),
    line = useRef(Promise.resolve())
  const look = useRef(() => {})
  useEffect(() => {
    if (!chatAllowed) return
    let on = true,
      wait = 3000,
      after = '',
      busy = false,
      timer = 0
    const ask = async () => {
      clearTimeout(timer)
      // A page that nobody looks at doesn't ask. It asks at once when somebody comes back.
      if (!on || busy || document.hidden) return
      busy = true
      try {
        // A line that hangs is no answer: after ten seconds the page says from when its news is.
        const res = await fetch(`${base}/chat/${chat.id}?after=${encodeURIComponent(after)}`, {
          signal: AbortSignal.timeout(10_000),
        })
        if (!res.ok) throw new Error('no answer')
        const { letters } = await res.json()
        if (!Array.isArray(letters)) throw new Error('no answer')
        if (!on) return
        setAsked({ at: Date.now(), ok: true })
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
        if (on) setAsked((x) => ({ at: x?.at ?? 0, ok: false }))
      } finally {
        busy = false
      }
      wait = Math.min(15000, wait * 1.15)
      if (on) timer = window.setTimeout(ask, wait)
    }
    const back = () => {
      wait = 3000
      void ask()
    }
    look.current = back
    document.addEventListener('visibilitychange', back)
    addEventListener('online', back)
    void ask()
    return () => {
      on = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      removeEventListener('online', back)
    }
  }, [])
  /** One after another, so that they arrive in the order in which they were written. */
  const post = (m: { id: string; text: string }) => {
    line.current = line.current.then(async () => {
      try {
        await letter('web', { id: m.id, chat: address, text: m.text })
      } catch (e) {
        const no = e instanceof Refused
        setGoing((all) =>
          all.map((x) =>
            x.id === m.id
              ? { ...x, is: no ? 'refused' : 'unknown', why: no ? e.message : '', until: no ? e.until : 0 }
              : x,
          ),
        )
        return
      }
      // It is taken. That this browser could not keep a copy is another matter.
      setGoing((all) => all.filter((x) => x.id !== m.id))
      setMine(write(m.text))
    })
  }
  // Unsent words are only on this page: nothing is stored that others could find on a shared phone.
  useHold(going.length > 0)
  const [, tick] = useState(0),
    soonest = Math.min(...going.filter((m) => m.until && m.until > Date.now()).map((m) => m.until!))
  useEffect(() => {
    if (!Number.isFinite(soonest)) return
    const t = setTimeout(() => tick((n) => n + 1), Math.max(0, soonest - Date.now()) + 50)
    return () => clearTimeout(t)
  }, [soonest])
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
    const m = { id: toB64(random(9)), text: t, at: Date.now(), is: 'going' as const }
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
      <h1 tabIndex={-1}>{reached ? 'The office has your question' : 'Sent for collection'}</h1>
      <p className="lead">
        {reached
          ? 'Answers in the chat appear here while this page is open. A counsellor also uses the other ways you ticked.'
          : !chatAllowed
            ? `Check ${offChat.join(' or ') || 'your chosen channel'} for the reply. You can close this tab.`
            : 'Keep this tab open to see chat replies. The office collects letters while its computer is on.'}
      </p>
      <Receipt
        sent={Number(kept.get('sentat')) || (mine[0]?.at ?? 0)}
        office={reached ? Math.min(...[standing?.at, theirs[0]?.at].filter((x) => x !== undefined)) : 0}
        answer={theirs.at(-1)?.at ?? 0}
        asked={chatAllowed ? asked : null}
        elsewhere={chatAllowed ? '' : offChat.join(' or ')}
        again={() => look.current()}
      />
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
              {m.is === 'going' ? (
                <small>On its way</small>
              ) : (
                <p className="problem" role="alert">
                  <span>{m.is === 'unknown' ? 'Nobody knows whether this arrived.' : m.why}</span>{' '}
                  <button
                    className="link"
                    disabled={Boolean(m.until && m.until > Date.now())}
                    onClick={() => {
                      setGoing((all) => all.map((x) => (x.id === m.id ? { ...x, is: 'going' } : x)))
                      post(m)
                    }}
                  >
                    Send it again
                  </button>{' '}
                  <button className="link" onClick={() => setGoing((all) => all.filter((x) => x.id !== m.id))}>
                    Remove
                  </button>{' '}
                  <small>
                    {m.is === 'unknown'
                      ? 'The office takes it only once. If you reload this page, these words are gone.'
                      : 'If you reload this page, these words are gone.'}
                  </small>
                </p>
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
      <Leave />
    </>
  )
}
const clock = (t: number) => {
  const day = (x: number) => new Date(x).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  return `${day(t) === day(Date.now()) ? '' : `${day(t)}, `}${new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).toUpperCase()}`
}
/** Three things that are not the same: it left this page, the office has it, a person has answered. Each stands here only when there is proof of it. */
function Receipt({
  sent,
  office,
  answer,
  asked,
  elsewhere,
  again,
}: {
  sent: number
  office: number
  answer: number
  asked: { at: number; ok: boolean } | null
  /** The ways of the answer, if none of them is this page. Then the page can't know more, and doesn't pretend to. */
  elsewhere: string
  again: () => void
}) {
  const steps: (readonly [string, number, string])[] = [['Your question is sent', sent, '']]
  if (!elsewhere)
    steps.push(
      ['The office has it', office, 'Not yet. You don’t have to send it again.'],
      ['A counsellor has answered', answer, 'Not yet'],
    )
  return (
    <div className="receipt">
      <ol aria-label="Where your question is">
        {steps.map(([name, at, open]) => (
          <li key={name} data-done={at ? '' : undefined}>
            <b>{name}</b> <small>{at ? clock(at) : open}</small>
          </li>
        ))}
      </ol>
      {asked && !asked.ok ? (
        <p role="alert">
          {asked.at
            ? `No connection since ${clock(asked.at)}. What stands here may be older.`
            : 'No connection. What stands here may be older.'}{' '}
          <button className="link" onClick={again}>
            Look now
          </button>
        </p>
      ) : (
        asked && <p className="hint">{`Last looked at ${clock(asked.at)}`}</p>
      )}
      {elsewhere && <p className="hint">This page can’t see when the office reads it. The answer reaches you there.</p>}
      {onlyMemory && (
        <p role="status">This browser keeps nothing. If you close or reload this page, this chat is gone.</p>
      )}
    </div>
  )
}
/** On a shared phone this is the last thing that somebody does, so it stands in sight and not inside a menu. It can't be undone, so it asks once. */
function Leave() {
  const [sure, setSure] = useState(false)
  return (
    <div className="leave" role="group" aria-label="End this chat">
      {sure ? (
        <>
          <p role="status">
            <b>End this chat on this device?</b>{' '}
            <span>
              The answers can’t be opened here again. Your question stays with the office, and they can still use the
              other ways you ticked.
            </span>
          </p>
          <button className="main" onClick={endHere}>
            End it here
          </button>
          <button onClick={() => setSure(false)}>Keep it open</button>
        </>
      ) : (
        <>
          <button onClick={() => setSure(true)}>End this chat</button>
          <small>
            {installed()
              ? 'For a shared phone. If you close this app, the chat is gone too.'
              : 'For a shared phone or computer. In a new tab you start afresh: this chat is only here.'}
          </small>
        </>
      )}
    </div>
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
      setProblem(inWords(x))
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
            const { letters } = await (
              await fetch(`${base}/chat/${room}?after=${encodeURIComponent(after)}`, {
                signal: AbortSignal.timeout(10_000),
              })
            ).json()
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
const room = /^#video=([\w-]+)$/.exec(location.hash)?.[1]
/** Initials of the college stand in for a sign that nobody has uploaded. */
const sign = (name: string) =>
  name
    .split(/[\s,]+/)
    .filter((w) => /^\p{Lu}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
function Page() {
  const lang = useLang()
  const [college, setCollege] = useState<College | null>(null),
    [state, setState] = useState<'asking' | 'there' | 'gone'>('asking')
  const ask = () => {
    setState('asking')
    void askCollege().then(
      (c) => {
        officeKey = c.key
        setCollege(c)
        setState('there')
        document.title = c.college
      },
      () => setState('gone'),
    )
  }
  useEffect(ask, [])
  // A chat or a call that has begun goes on, also when the name of the college can't be read just now.
  const [begun, setBegun] = useState(kept.get('sent') === '1')
  return (
    <div className="student-page">
      <header className="collegeside">
        <div className="collegebar">
          <p className="mark">
            {college && <i aria-hidden="true">{sign(college.college)}</i>}
            <span translate="no">{college?.college}</span>
          </p>
          <span className="gap" />
          <button className="small" translate="no" onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}>
            {lang === 'hi' ? 'English' : 'हिंदी'}
          </button>
        </div>
        {!room && !begun && (
          <div className="collegewords">
            <h1>Ask us about admission</h1>
            <p className="lead">Choose how you want the answer. A counsellor writes or calls back.</p>
          </div>
        )}
        <Arches fit="xMidYMin slice" />
      </header>
      <main className="collegemain">
        {room ? (
          <Video room={room} />
        ) : begun || (state === 'there' && college) ? (
          <Enquiry
            courses={college?.courses ?? []}
            about={{ college: college?.college ?? '', contact: college?.contact ?? '' }}
            done={() => {
              setBegun(true)
              // The receipt stands on top, and a screen reader begins there.
              requestAnimationFrame(() => {
                scrollTo(0, 0)
                document.querySelector<HTMLElement>('.collegemain h1')?.focus()
              })
            }}
          />
        ) : state === 'asking' ? (
          <div className="opening2" role="status">
            <i />
            <p>Asking the office…</p>
          </div>
        ) : (
          <div className="notopen" role="alert">
            <h2>We can’t reach the office page just now</h2>
            <p>
              Nothing was sent. Check your connection and try again. If it stays like this, please call the college.
            </p>
            <button className="main" onClick={ask}>
              Try again
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
/** This page follows the device: somebody who asks one question shouldn't have to set anything. */
const dark = matchMedia('(prefers-color-scheme: dark)'),
  follow = () => (document.documentElement.dataset.look = dark.matches ? 'dark' : 'light')
follow()
dark.addEventListener('change', follow)
setLang(keptLang(), false)
createRoot(document.getElementById('root')!).render(<Page />)
