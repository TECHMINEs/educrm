import { useEffect, useRef, useState } from 'react'
import { go, useRoute, type Me } from './app.tsx'
import { get, post } from './door.ts'
import { Icon, channelName, refresh, tell } from './bits.tsx'
import type { Channel } from '../../core/types.ts'
import { did } from './try.tsx'
import { StudentVideo } from './video.tsx'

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
  photo: boolean
  text: string
}
const tryThese: Partial<Record<Channel, string[]>> = {
  whatsapp: ['BBA ki fees kitni hai?', 'call me on nine eight one zero zero one two three four five', 'STOP'],
  sms: ['Is hostel available?'],
  email: ['Please share the list of documents. My mail is tara@example.com'],
  webchat: ['12वीं में 92% हैं, छात्रवृत्ति मिलेगी?'],
}
export function Phone({ me, close }: { me: Me; close: () => void }) {
  const route = useRoute(),
    openId = Number(route.id) || 0
  const [who, setWho] = useState<{ id: number; name: string } | null>(null),
    [person, setPerson] = useState(newcomer),
    [channel, setChannel] = useState<Channel>('whatsapp'),
    [text, setText] = useState(''),
    [lines, setLines] = useState<Line[]>([]),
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
        if (on) setLines(r.messages)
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
  }, [id, me.person.id])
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
  const send = async (body: object) => {
    try {
      const r = await post('/api/practice', {
        channel,
        ...(who
          ? { student: who.id }
          : {
              phone: person.phone,
              ...(channel === 'email' ? { email: person.email } : {}),
              ...(channel === 'webchat' ? { chat: person.chat } : {}),
            }),
        about: who ? {} : { name: person.name, course: 'BBA', city: 'Gurgaon', language: 'Hindi' },
        ...body,
      })
      did('student')
      if ('text' in body) said.current.set(r.eventId, String(body.text))
      if (!who) setWent({ id: r.studentId, ownerId: r.ownerId, owner: r.owner, why: r.why })
      setText('')
      refresh()
    } catch (e) {
      tell((e as Error).message, 'bad')
    }
  }
  const shown = lines.filter((l) => l.channel === channel),
    call = lines.at(-1),
    video = [...lines].reverse().find((l) => l.kind === 'video' && !l.mine && Date.now() - l.at < 10 * 6e4)
  const see = async () => {
    if (!went) return
    if (me.person.role === 'counsellor' && went.ownerId && went.ownerId !== me.person.id) {
      await post('/api/login', { person: went.ownerId, password: 'practice' })
      go(`today/${went.id}`)
      location.hash = `#/today/${went.id}`
      dispatchEvent(new Event('educrm-switched'))
    } else go(`${me.person.role === 'counsellor' ? 'today' : 'students'}/${went.id}`)
  }
  return (
    <aside className="phonebox" aria-label="The student's phone">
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
        <div className="thread">
          {shown.length ? (
            shown.map((l) => (
              <p key={l.id} className={l.mine ? 'mine' : ''}>
                {l.parent && <small>To the parent</small>}
                {l.photo && (
                  <span className="sentphoto">
                    <Icon name="photo" size={26} />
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
        {channel === 'call' || channel === 'walkin' ? (
          <div className="phonewrite">
            <button
              className="main"
              onClick={() =>
                void send(
                  channel === 'call'
                    ? {
                        about: {
                          ...(who ? {} : { name: person.name, course: 'BBA', city: 'Gurgaon', language: 'Hindi' }),
                          missed: true,
                          seconds: 0,
                        },
                      }
                    : { text: 'Came to the front desk and asked about admission.' },
                )
              }
            >
              {channel === 'call' ? 'Ring the college' : 'Walk in'}
            </button>
          </div>
        ) : (
          <>
            <div className="tries">
              {tryThese[channel]?.map((t) => (
                <button key={t} onClick={() => setText(t)}>
                  {t}
                </button>
              ))}
              {channel === 'whatsapp' && (
                <button onClick={() => void send({ text: 'My marksheet', specimen: true })}>
                  <Icon name="photo" size={16} />
                  Send a photo of a marksheet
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
