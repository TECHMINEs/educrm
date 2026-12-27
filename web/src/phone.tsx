import { useEffect, useRef, useState } from 'react'
import { go, useRoute, type Me } from './app.tsx'
import { get, post } from './door.ts'
import { Icon, channelName, refresh, tell } from './bits.tsx'
import { useLight } from './building.tsx'
import { papers, type Channel } from '../../core/types.ts'
import { languages } from './walkin.tsx'
import { did } from './try.tsx'
import { StudentVideo } from './video.tsx'
import { NoticeText } from './notice.tsx'
import { StandingCard } from './standing.tsx'
import type { Standing } from '../../core/standing.ts'
import { version } from '../../core/notice.ts'

/** Practice only: the student's side. One made-up student who can write on every channel. */
const names = ['Tara Menon', 'Kabir Bedi', 'Naina Sood', 'Arnav Lal', 'Mehak Suri']
const newcomer = () => {
  const n = Math.floor(Math.random() * 1e5)
  return {
    name: names[n % names.length]!,
    phone: `+9198003${String(n).padStart(5, '0')}`,
    email: `student${n}@example.com`,
    chat: `practice-${n}`,
  }
}
type Line = {
  id: number
  at: number
  channel: Channel
  kind: string
  mine: boolean
  parent: boolean
  photo: string
  sheet: string
  text: string
}
const tryThese: Partial<Record<Channel, string[]>> = {
  whatsapp: ['BBA ki fees kitni hai?', 'call me on nine eight one zero zero one two three four five', 'STOP'],
  sms: ['Is hostel available?'],
  email: ['Please share the list of documents. My mail is tara@example.com'],
  webchat: ['12वीं में 92% हैं, छात्रवृत्ति मिलेगी?'],
}
export function Phone({ me, close, seen }: { me: Me; close: () => void; seen: () => void }) {
  const route = useRoute(),
    openId = Number(route.id) || 0
  const [who, setWho] = useState<{ id: number; name: string } | null>(null),
    [person, setPerson] = useState(newcomer),
    [channel, setChannel] = useState<Channel>('whatsapp'),
    [doc, setDoc] = useState<string>(papers[0]),
    [text, setText] = useState(''),
    [lines, setLines] = useState<Line[]>([]),
    [sent, setSent] = useState(0),
    [standing, setStanding] = useState<Standing | null>(null),
    [went, setWent] = useState<{ id: number; ownerId: number | null; owner: string | null; why: string } | null>(null)
  const said = useRef(new Map<number, string>()),
    end = useRef<HTMLDivElement>(null),
    id = who?.id ?? went?.id ?? 0
  useEffect(() => {
    if (!id) {
      setLines([])
      return
    }
    let on = true
    const load = async () => {
      try {
        const r = await get(`/api/practice/${id}`)
        if (on) {
          setLines(r.messages)
          setStanding(r.standing)
        }
      } catch {
        /* signed out for a moment */
      }
    }
    void load()
    const t = setInterval(load, 1200)
    return () => {
      on = false
      clearInterval(t)
    }
  }, [id, me.person.id, sent])
  useEffect(() => {
    if (!standing) return
    const current = standing.papers.find((p) => p.kind === doc)
    if (current?.done) {
      const next = standing.papers.find((p) => p.state === 'again') ?? standing.papers.find((p) => !p.done)
      if (next) setDoc(next.kind)
    }
  }, [standing, doc])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [lines.length, channel])
  const be = (id: number, name: string) => {
    setWho({ id, name })
    setWent(null)
  }
  useEffect(() => {
    const f = (e: any) => be(e.detail.id, e.detail.name)
    addEventListener('educrm-video', f)
    return () => removeEventListener('educrm-video', f)
  }, [])
  const busy = useRef(false)
  const send = async (body: object) => {
    if (busy.current) return
    busy.current = true
    try {
      const r = await post('/api/practice', {
        channel,
        ...(who
          ? { student: who.id }
          : went
            ? { student: went.id, email: person.email, chat: person.chat }
            : {
                phone: person.phone,
                ...(channel === 'email' ? { email: person.email } : {}),
                ...(channel === 'webchat' ? { chat: person.chat } : {}),
              }),
        about: id ? {} : { name: person.name, course: 'BBA', city: 'Gurgaon', language: 'Hindi' },
        ...body,
      })
      did('student')
      if ('text' in body) said.current.set(r.eventId, String(body.text))
      if (!who) setWent({ id: r.studentId, ownerId: r.ownerId, owner: r.owner, why: r.why })
      setText('')
      setSent((n) => n + 1)
      refresh()
    } catch (e) {
      tell((e as Error).message, 'bad')
    }
    busy.current = false
  }
  const [rings, setRings] = useState(false),
    [connected, setConnected] = useState(false),
    ringTimer = useRef<number>(0),
    activeCall = useRef('')
  useEffect(() => {
    const picked = (e: Event) => {
      const detail = (e as CustomEvent<{ studentId?: number; call?: string }>).detail
      if ((detail?.call && detail.call === activeCall.current) || (detail?.studentId && detail.studentId === id)) {
        clearTimeout(ringTimer.current)
        setRings(false)
        setConnected(true)
      }
    }
    const ended = (e: Event) => {
      const detail = (e as CustomEvent<{ studentId?: number }>).detail
      if (!detail?.studentId || detail.studentId === id) {
        clearTimeout(ringTimer.current)
        setRings(false)
        setConnected(false)
      }
    }
    addEventListener('educrm-call-answered', picked)
    addEventListener('educrm-call-ended', ended)
    return () => {
      removeEventListener('educrm-call-answered', picked)
      removeEventListener('educrm-call-ended', ended)
      clearTimeout(ringTimer.current)
    }
  }, [id])
  const ring = async () => {
    const providerId = `ring-${Date.now()}`,
      about = id ? {} : { name: person.name, course: 'BBA', city: 'Gurgaon', language: 'Hindi' }
    activeCall.current = providerId
    setConnected(false)
    setRings(true)
    await send({ providerId, about: { ...about, ringing: true } })
    clearTimeout(ringTimer.current)
    ringTimer.current = window.setTimeout(() => {
      setRings(false)
      void post('/api/practice', {
        channel: 'call',
        phone: person.phone,
        ...(who ? { student: who.id } : {}),
        providerId,
        about: { seconds: 0 },
        over: true,
      }).then(refresh, () => {})
    }, 40_000)
  }
  const form = async (f: {
    name: string
    course: string
    language: string
    question: string
    under18: boolean
    allowed: Channel[]
  }) => {
    setPerson({ ...person, name: f.name })
    await send({
      form: true,
      phone: person.phone,
      email: person.email,
      text: f.question,
      about: {
        name: f.name,
        course: f.course,
        city: 'Gurgaon',
        language: f.language,
        under18: f.under18,
        ...(f.under18 ? { parentPhone: person.phone.replace('+9198003', '+9198004') } : {}),
        allowed: f.allowed,
        source: 'Website form',
        notice: version,
      },
    })
  }
  // The parent holds a phone of their own. Here, one button is enough.
  const parentAsked = lines.filter((l) => l.parent).at(-1)
  const shown = lines.filter((l) => l.channel === channel),
    call = lines.at(-1),
    video = [...lines].reverse().find((l) => l.kind === 'video' && !l.mine && Date.now() - l.at < 10 * 6e4)
  const see = async () => {
    if (!went) return
    seen()
    if (me.person.role === 'counsellor' && went.ownerId && went.ownerId !== me.person.id) {
      await post('/api/login', { person: went.ownerId, password: 'practice' })
      go(`today/${went.id}`)
      location.hash = `#/today/${went.id}`
      dispatchEvent(new Event('educrm-switched'))
    } else go(`${me.person.role === 'counsellor' ? 'today' : 'students'}/${went.id}`)
  }
  return (
    <aside className="phonebox" data-light={useLight()} aria-label="The student's phone">
      <div className="phone">
        <header>
          <b>{who?.name ?? person.name}</b>
          <small>{who ? 'a student in the CRM' : went ? 'now known to the office' : 'a new student'}</small>
        </header>
        <div className="apps" role="group" aria-label="Channel">
          {(['whatsapp', 'sms', 'email', 'webchat', 'call', 'walkin'] as Channel[]).map((c) => (
            <button key={c} aria-pressed={c === channel} onClick={() => setChannel(c)} title={channelName[c]}>
              <Icon name={c} />
              <span>{channelName[c]}</span>
            </button>
          ))}
        </div>
        {channel === 'webchat' && id > 0 && standing && (
          <StandingCard key={id} s={standing} send={(kind) => send({ text: kind, specimen: true })} />
        )}
        <div className="thread">
          {channel === 'webchat' && !id ? (
            <Form me={me} name={person.name} send={form} />
          ) : shown.length ? (
            shown.map((l) => (
              <p key={l.id} className={l.mine ? 'mine' : ''}>
                {l.parent && <small>{l.mine ? 'The parent' : 'To the parent'}</small>}
                {l.sheet && (
                  <span className="sentphoto">
                    <Icon name="note" size={20} /> {l.sheet}
                  </span>
                )}
                {l.photo && (
                  <span className="sentphoto">
                    <Icon name={l.photo === 'audio' ? 'voice' : 'photo'} size={26} />
                  </span>
                )}
                {l.kind === 'call'
                  ? l.mine
                    ? 'You called the college'
                    : 'The college called'
                  : l.kind === 'visit'
                    ? 'You walked in'
                    : (said.current.get(l.id) ?? l.text)}
              </p>
            ))
          ) : (
            <p className="hint">
              {channel === 'call'
                ? 'Ring the college. If nobody picks up, it lands with your counsellor as a missed call.'
                : channel === 'walkin'
                  ? 'Go to the front desk in person.'
                  : `Write to the college on ${channelName[channel]}. Any words will do.`}
            </p>
          )}
          <div ref={end} />
        </div>
        {video && !call?.mine && <StudentVideo line={video.id} />}
        {parentAsked && !parentAsked.mine && channel === 'whatsapp' && (
          <div className="phonewrite">
            <button className="marigold" onClick={() => void send({ student: id, parent: true, text: 'Yes' })}>
              Answer “Yes” as the parent
            </button>
          </div>
        )}
        {lines.at(-1)?.kind === 'askage' && lines.at(-1)!.channel === channel && (
          <div className="tries">
            <button onClick={() => void send({ text: 'Yes' })}>Yes</button>
            <button onClick={() => void send({ text: 'No, I am 17' })}>No, I am 17</button>
          </div>
        )}
        {channel === 'call' && connected && (
          <p className="callnotice" role="status">
            <Icon name="voice" size={16} />
            <span>Connected · Office notice: “This call is being recorded.”</span>
          </p>
        )}
        {channel === 'webchat' && !id ? null : channel === 'call' || channel === 'walkin' ? (
          <div className="phonewrite">
            {channel === 'call' && (rings || connected) ? (
              <button
                className="main"
                onClick={() => {
                  clearTimeout(ringTimer.current)
                  if (connected) dispatchEvent(new CustomEvent('educrm-student-hungup', { detail: { studentId: id } }))
                  setRings(false)
                  setConnected(false)
                }}
              >
                {connected ? 'Hang up' : 'Cancel call'}
              </button>
            ) : (
              <button
                className="main"
                onClick={() =>
                  void (channel === 'call'
                    ? ring()
                    : send({ text: 'Came to the front desk and asked about admission.' }))
                }
              >
                {channel === 'call' ? 'Ring the college' : 'Walk in'}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="tries">
              {tryThese[channel]?.map((t) => (
                <button key={t} onClick={() => setText(t)}>
                  {t}
                </button>
              ))}
              {(channel === 'whatsapp' || channel === 'email') && (
                <div className="docpick">
                  <select aria-label="Document to send" value={doc} onChange={(e) => setDoc(e.target.value)}>
                    {papers.map((kind) => {
                      const state = standing?.papers.find((p) => p.kind === kind)?.state
                      const note =
                        state === 'done'
                          ? ' · in order'
                          : state === 'review'
                            ? ' · sent'
                            : state === 'again'
                              ? ' · send again'
                              : ''
                      return (
                        <option key={kind} value={kind}>
                          {`${kind}${note}`}
                        </option>
                      )
                    })}
                  </select>
                  <button type="button" onClick={() => void send({ text: doc, specimen: true })}>
                    <Icon name="photo" size={16} />
                    Send photo
                  </button>
                </div>
              )}
              {channel === 'whatsapp' && (
                <button onClick={() => void send({ text: 'Sent a voice message', specimen: 'voice' })}>
                  <Icon name="voice" size={16} />
                  Send a voice message
                </button>
              )}
            </div>
            <form
              className="phonewrite"
              onSubmit={(e) => {
                e.preventDefault()
                if (text.trim()) void send({ text })
              }}
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                aria-label="Message to the college"
                placeholder="Message"
              />
              <button className="main square" aria-label="Send" disabled={!text.trim()}>
                <Icon name="next" />
              </button>
            </form>
          </>
        )}
      </div>
      {went && !who && (
        <p className="went">
          {went.owner ? (
            <>
              Went to <b>{went.owner}</b>: {went.why.split(',').slice(0, 2).join(',')}.
            </>
          ) : (
            'Nobody has room.'
          )}{' '}
          <button className="link" onClick={() => void see()}>
            See it in the CRM
          </button>
        </p>
      )}
      <div className="row">
        <button
          className="small"
          onClick={() => {
            setWho(null)
            setWent(null)
            setPerson(newcomer())
          }}
        >
          Another new student
        </button>
        {openId > 0 && openId !== id && (
          <button
            className="small"
            onClick={async () => {
              try {
                const s = await get(`/api/students/${openId}`)
                be(openId, s.name)
              } catch (e) {
                tell((e as Error).message, 'bad')
              }
            }}
          >
            Be the one on the screen
          </button>
        )}
        <button className="small" onClick={close}>
          Close
        </button>
      </div>
    </aside>
  )
}

/** The form on the college's website, small. The real one is letterbox/page. */
function Form({
  me,
  name,
  send,
}: {
  me: Me
  name: string
  send: (f: {
    name: string
    course: string
    language: string
    question: string
    under18: boolean
    allowed: Channel[]
  }) => Promise<void>
}) {
  const [f, set] = useState({
    name,
    course: 'BBA',
    language: 'Hindi',
    question: 'Is there a scholarship for 92%?',
    under18: null as boolean | null,
    allowed: [] as Channel[],
  })
  const put = (x: Partial<typeof f>) => set((o) => ({ ...o, ...x }))
  return (
    <form
      className="miniform"
      onSubmit={(e) => {
        e.preventDefault()
        void send({ ...f, under18: f.under18 === true })
      }}
    >
      <b>Ask us about admission</b>
      <label>
        Your name
        <input required value={f.name} onChange={(e) => put({ name: e.target.value })} />
      </label>
      <div>
        <label>
          Course
          <select value={f.course} onChange={(e) => put({ course: e.target.value })}>
            {me.courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label>
          I speak
          <select value={f.language} onChange={(e) => put({ language: e.target.value })}>
            {languages.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Your question
        <textarea required rows={2} value={f.question} onChange={(e) => put({ question: e.target.value })} />
      </label>
      <fieldset>
        <legend>You may answer me by</legend>
        {(['whatsapp', 'webchat', 'call', 'sms', 'email'] as Channel[]).map((c) => (
          <label key={c} className="tick">
            <input
              type="checkbox"
              checked={f.allowed.includes(c)}
              onChange={(e) =>
                put({ allowed: e.target.checked ? [...f.allowed, c] : f.allowed.filter((x) => x !== c) })
              }
            />
            {channelName[c]}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>How old are you?</legend>
        {(
          [
            [false, '18 or older'],
            [true, 'Under 18'],
          ] as const
        ).map(([k, t]) => (
          <label key={t} className="tick">
            <input type="radio" name="age" required checked={f.under18 === k} onChange={() => put({ under18: k })} />
            {t}
          </label>
        ))}
      </fieldset>
      <details>
        <summary>What happens with your data</summary>
        <NoticeText about={{ college: me.college, contact: me.contact }} lang="en" />
      </details>
      {!f.allowed.length && <small>Choose at least one way for the answer.</small>}
      <button className="main" disabled={!f.allowed.length}>
        I agree, send my question
      </button>
      <small>Locked in this browser. Only the office can open it.</small>
    </form>
  )
}
