import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { moveOn } from './lists.tsx'
import type { Channel } from '../../core/types.ts'
import type { Short } from '../../core/short.ts'
import type { Me } from './app.tsx'
import { get, post, type Stopped } from './door.ts'
import {
  Dialog,
  Icon,
  Loading,
  Tile,
  act,
  channelName,
  clockTime,
  dateOf,
  dayIn,
  dayOf,
  howLong,
  refresh,
  some,
  tell,
  topicName,
  useOffice,
  type Brief,
  useBusy,
  useCallNote,
} from './bits.tsx'
import { drafts } from './drafts.ts'
import { NextLine, type Why } from './why.tsx'
import { ApplicationView, Applications, Choose, type Application } from './applications.tsx'
import { Composer, place, type Drafted, type Mark } from './composer.tsx'
import { Desk } from './people.tsx'
import { languages } from './walkin.tsx'
import { did } from './did.ts'
import { Papers, PhotoDialog, Voice } from './papers.tsx'
import type { Prices } from '../../core/estimate.ts'
import type { Question } from '../../core/questions.ts'
import { VideoCall } from './video.tsx'
import { CallRecorder, type CallRecorderHandle } from './recorder.tsx'

type Event = {
  id: number
  at: number
  channel: Channel | 'office'
  direction: 'in' | 'out' | 'office'
  kind: string
  person: string | null
  text: string
  extra: any
  status: string
  goesAt: number | null
  problem: string | null
  /** Nobody knows whether it arrived. */
  unsure?: boolean
}
type Contact = {
  id: number
  kind: 'phone' | 'email' | 'chat'
  whose: 'student' | 'parent'
  shown: string
  checked: boolean
  wrong: boolean
}
export type File = Brief & {
  ageKnown: boolean
  ageAsked: { at: number; channel: string } | null
  ageAskedBefore: number | null
  answers: { topic: string; name: string; text: string; mark?: string }[]
  /** What each approved answer rests on now. One that was put into the box earlier can have changed since. */
  marks: Record<string, string>
  /** The registered SMS texts, filled in. null: any words may go out. */
  smsTexts: { topic: string; name: string; text: string }[] | null
  sheets: { id: number; name: string }[]
  parentWays: { channel: Channel; name: string; ok: boolean; why: string; price: number }[]
  owner: string | null
  givenWhy: string
  closedReason: string | null
  under18: boolean
  parentOkAt: number | null
  parentSaidAt: number | null
  parentChecked: string | null
  contacts: Contact[]
  consents: Record<string, { allowed: boolean; at: number; how: string }>
  events: Event[]
  found: { id: number; event_id: number; kind: string }[]
  ways: { channel: Channel; name: string; ok: boolean; why: string; price: number }[]
  suggestions: {
    topic: string
    name: string
    sure: number
    text: string
    other: string
    hindi: boolean
    /** The courses that the answer speaks of. */
    courses?: string[]
    mark?: string
  }[]
  photos: { id: number; eventId: number; at: number; voice: boolean }[]
  papers: {
    needsReview: boolean
    kind: string
    done: boolean
    state: 'done' | 'review' | 'again' | 'missing'
    reason: string | null
    photo: number | null
    newest: number | null
    by: string | null
  }[]
  questions: Question[]
  /** Messages whose questions have had their answer. */
  settled: number[]
  /** There is more before the part that is shown. */
  more: boolean
  fees: Prices
  /** Two appointments of this counsellor at the same time, for example after a student changed hands. */
  clash: { at: number; free: number[]; closed?: boolean; off?: boolean } | null
  family: { id: number; mine: boolean; name: string; with: string }[]
  twins: { id: number; ref: string; name: string }[]
  newHere: boolean
  short: Short | null
  offer: {
    what: 'call' | 'visit' | 'send' | 'find' | 'write'
    at: number
    said: string
    event: number
    ours: boolean
    busy: boolean
    closed: boolean
    free: number[]
    proposed: {
      at: number
      state: 'draft' | 'going' | 'offered' | 'agreed' | 'declined' | 'check' | 'lapsed'
    } | null
  } | null
  quiet: boolean
  why: Why | null
  /** null: this office applies nowhere else. */
  applications: Application[] | null
  usual: { from: number; to: number } | null
}

export function Student({
  me,
  id,
  next,
  openNext,
  back,
}: {
  me: Me
  id: number
  next?: Brief
  openNext?: () => void
  back?: () => void
}) {
  // One look at a file is one entry in the log, however often the page refreshes itself.
  const view = useMemo(() => Math.random().toString(36).slice(2, 12), [id])
  const { data: s, problem, gone } = useOffice<File>(`/api/students/${id}?view=${view}`)
  const [talk, setTalk] = useState<{
    event: number
    video: boolean
    incoming?: boolean
    room?: string
    from: number
  } | null>(null)
  const [ask, setAsk] = useState<'' | 'close' | 'privacy' | 'move' | 'edit' | 'join' | 'parent' | 'universities'>(''),
    [side, setSide] = useState(false),
    [part, setPart] = useState<'plan' | 'contact'>('plan'),
    [photo, setPhoto] = useState(0),
    [draft, setDraft] = useState<Drafted | null>(null),
    [asked, setBrief] = useState<boolean | null>(null),
    /** The messages that the chosen question came from. */
    [lit, light] = useState<Mark[]>([]),
    [older, setOlder] = useState<{ events: Event[]; more: boolean } | null>(null),
    [all, setAll] = useState(false),
    /** The application that lies open. */
    [application, setApplication] = useState(0)
  const passed = useRef(new Map<number, Event>()),
    shortButton = useRef<HTMLButtonElement>(null)
  // In a small window the file lies over the conversation. Escape puts it away.
  useEffect(() => {
    if (!side) return
    const away = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setSide(false)
    }
    addEventListener('keydown', away)
    return () => removeEventListener('keydown', away)
  }, [side])
  // A call that was left open, by looking at another student, picking up, or a reload, comes back where it was.
  const left = s?.events.find(
    (e) =>
      e.extra.open &&
      ((e.direction === 'out' && e.person === me.person.name) ||
        (e.direction === 'in' && e.extra.answeredBy === me.person.id)) &&
      Date.now() - (e.extra.answeredAt ?? e.at) < 3 * 36e5,
  )
  useEffect(() => {
    if (left && !talk)
      setTalk({
        event: left.id,
        video: left.kind === 'video',
        incoming: left.direction === 'in',
        from: left.extra.answeredAt ?? left.at,
      })
  }, [left?.id])
  // Whoever comes from a list of things to do lands at the thing itself.
  const here = Boolean(s)
  useEffect(() => {
    const look = () => {
      if (!here || lookAt.id !== id) return
      const { event, papers } = lookAt
      lookAt.id = 0
      if (papers) setSide(true)
      if (event) setTimeout(() => showMessage(event), 60)
    }
    look()
    // The file can be open already, behind the list.
    addEventListener('educrm-look', look)
    return () => removeEventListener('educrm-look', look)
  }, [here, id])
  // Somebody else took over while this file was open. From that moment on, nothing of it stays on this desk: no name, no draft, no note.
  const had = useRef(false),
    unsent = useRef(false)
  if (s) had.current = true
  if (!s && gone && had.current) {
    if (drafts.message(id) || drafts.note(id)) unsent.current = true
    drafts.forget(id)
    passed.current.clear()
  }
  if (!s && gone && had.current)
    return (
      <section className="student handed" role="status" tabIndex={-1} ref={(e) => void e?.focus()}>
        <h2>This file has been reassigned</h2>
        <p>
          {unsent.current
            ? 'What you had begun to write was cleared from this desk. Whoever has the file now sees everything that was said.'
            : 'Whoever has it now sees everything that was said.'}
        </p>
        {(openNext || back) && (
          <button className="main" onClick={() => (openNext ?? back)!()}>
            {openNext ? 'Next student' : 'Back to the list'}
          </button>
        )}
      </section>
    )
  if (!s)
    return (
      <section className="student">
        <Loading problem={problem} />
      </section>
    )
  // The office sends the last entries. When a new one arrives, the first of them drops out, and it must not fall into a gap behind the older ones.
  const from = s.events[0]
  if (older) for (const e of s.events) passed.current.set(e.id, e)
  const further =
    older && from
      ? [
          ...older.events,
          ...[...passed.current.values()].filter(
            (e) => (e.at - from.at || e.id - from.id) < 0 && !older.events.some((o) => o.id === e.id),
          ),
        ].sort((a, b) => a.at - b.at || a.id - b.id)
      : []
  const act1 = (path: string, body: object, done?: string) => act(() => post(`/api/students/${id}/${path}`, body), done)
  const call = async (video: boolean) => {
    try {
      const r = await post(`/api/students/${id}/call`, { video })
      setTalk({ event: r.eventId, video, room: r.room, from: Date.now() })
      if (video) dispatchEvent(new CustomEvent('educrm-video', { detail: { id, name: s!.name } }))
      refresh()
    } catch (e) {
      tell((e as Error).message, 'bad')
    }
  }
  const unchecked = s.contacts.filter((c) => !c.checked && !c.wrong)
  // They wrote STOP and then wrote again. Rules can't tell a question from a complaint, so a person does.
  const again = [...s.events]
      .reverse()
      .find((e) => e.extra.afterStop && !s.ways.find((w) => w.channel === e.channel)?.ok && !s.needsParent),
    promised = s.events.find((e) => e.status === 'held' && e.person !== me.person.name && (e.goesAt ?? 0) > Date.now())
  const settle = (theirs: boolean) =>
    act(
      async () => {
        for (const c of unchecked) await post(`/api/students/${id}/check`, { contact: c.id, theirs })
      },
      theirs ? 'Good, you can answer there now' : 'Removed',
    )
  const way = (c: Channel) => s.ways.find((w) => w.channel === c)!
  const first = s.name.split(' ')[0]!
  // One question at a time: what blocks everything first, small things last.
  /** Keeps the time free and writes the question for it. Sending stays with the counsellor. */
  const suggestTime = (event: number, at: number) =>
    act(async () => {
      const r = await post(`/api/students/${id}/propose`, { event, at })
      setDraft({ text: r.text, n: Date.now() })
    }, 'Now send the question below')
  const questions: ReactNode[] = [
    s.needsParent && (
      <div className="notice">
        <p>
          <b>{`${s.name.split(' ')[0]} is under 18.`}</b>{' '}
          {s.parentSaidAt
            ? 'The parent’s phone said yes. Check once that it is an adult and the parent.'
            : 'A parent has to agree before you write or call.'}
        </p>
        {s.parentSaidAt ? (
          <button className="main" onClick={() => setAsk('parent')}>
            Check who said yes
          </button>
        ) : s.contacts.some((c) => c.whose === 'parent') ? (
          <button onClick={() => void act1('parent', {}, 'The parent was asked on WhatsApp')}>Ask the parent</button>
        ) : (
          <>
            <button onClick={() => void act1('parent', { number: true }, 'Asked for a parent’s number')}>
              Ask for a parent’s number
            </button>
            <button onClick={() => setAsk('edit')}>I have it</button>
          </>
        )}
        {!s.parentSaidAt && <button onClick={() => setAsk('parent')}>The parent is here</button>}
      </div>
    ),
    unchecked.length > 0 && (
      <div className="notice">
        <p>
          <b>{`Is this really ${s.name.split(' ')[0]}?`}</b>{' '}
          <span>{`Anyone could have typed ${unchecked.map((c) => (c.kind === 'email' ? 'the email address' : c.kind === 'phone' ? 'the phone number' : 'in the web chat')).join(' and ')}. Call and ask once.`}</span>
        </p>
        <button onClick={() => void settle(true)}>Yes, it is</button>
        <button onClick={() => void settle(false)}>No</button>
      </div>
    ),
    again && (
      <div className="notice">
        <p>
          <b>{`STOP on ${channelName[again.channel]}, and then a new message.`}</b> Is it a question? Then you may
          answer it, for one day. Nothing else goes there.
        </p>
        <button
          onClick={() => void act1('permit', { channel: again.channel, how: 'question' }, 'You can answer for one day')}
        >
          Yes, answer it
        </button>
      </div>
    ),
    s.clash && (
      <div className="notice">
        <p>
          <b>
            {s.clash.closed
              ? `The office is closed ${dayOf(s.clash.at)} at ${clockTime(s.clash.at)}.`
              : s.clash.off
                ? `${s.owner?.split(' ')[0]} has a day off ${dayOf(s.clash.at)}, and ${first} counts on ${clockTime(s.clash.at)}.`
                : `Two appointments at ${clockTime(s.clash.at)}, ${dayOf(s.clash.at)}.`}
          </b>{' '}
          <span>
            {s.clash.closed
              ? `${first} still counts on this appointment. Ask for another time.`
              : `${first} still counts on this one. Ask for another time, or give one of them to a colleague.`}
          </span>
        </p>
        <Slots day={s.clash.at} times={s.clash.free} pick={(at) => void suggestTime(0, at)} />
      </div>
    ),
    s.offer?.proposed && !talk && (
      <div className={`notice ${['agreed', 'declined', 'check'].includes(s.offer.proposed.state) ? '' : 'quietly'}`}>
        <Icon name="clock" />
        <p>
          <b>{`${dayOf(s.offer.proposed.at)}, ${clockTime(s.offer.proposed.at)}?`}</b>{' '}
          <span>
            {s.offer.busy
              ? 'Somebody else has this time now. Please choose another.'
              : {
                  draft: 'Not sent yet. Send the question below.',
                  going: 'The question is on its way.',
                  offered: `Offered to ${first}. Kept free for a day, no answer yet.`,
                  agreed: `${first} said yes.`,
                  declined: `${first} can’t then.`,
                  check: 'There is a reply, but no clear yes. Please read it.',
                  lapsed: 'No longer kept free, so others can have this time.',
                }[s.offer.proposed.state]}
          </span>
        </p>
        {!s.offer.busy && s.offer.proposed.state === 'agreed' && (
          <button
            className="main"
            onClick={() => {
              did('hour')
              void act1(
                'plan',
                { event: s.offer!.event, take: true, agreed: 'reply', at: s.offer!.proposed!.at },
                'It is in your plan. You will be reminded',
              )
            }}
          >
            Plan it
          </button>
        )}
        {!s.offer.busy && s.offer.proposed.state !== 'agreed' && (
          <button
            title="Your name and timestamp are recorded in the audit log"
            onClick={() => {
              did('hour')
              const unsent = s.offer!.proposed!.state === 'draft'
              void act1(
                'plan',
                { event: s.offer!.event, take: true, agreed: 'call', at: s.offer!.proposed!.at },
                'It is in your plan. You will be reminded',
              ).then((ok) => {
                // The question has its answer already, so it needn't go out any more.
                if (ok && unsent) setDraft({ text: '', n: Date.now() })
              })
            }}
          >
            Agreed on the phone
          </button>
        )}
        <Slots day={s.offer.proposed.at} times={s.offer.free} pick={(at) => void suggestTime(s.offer!.event, at)} />
        <button className="quiet" onClick={() => void act1('plan', { event: s.offer!.event, take: false })}>
          Not needed
        </button>
      </div>
    ),
    s.offer && !s.offer.proposed && (s.offer.busy || s.offer.closed) && !talk && (
      <div className="notice quietly">
        <p>
          <b>{s.offer.what === 'visit' ? `${first} wants to come.` : `${first} wants a call.`}</b>{' '}
          <q translate="no">{s.offer.said}</q>
        </p>
        <span className="slots">
          <span className="day">{dayOf(s.offer.at)}</span>
          <s>{`${clockTime(s.offer.at)}, ${s.offer.busy ? 'taken' : 'closed'}`}</s>
          <Slots day={s.offer.at} times={s.offer.free} pick={(at) => void suggestTime(s.offer!.event, at)} />
        </span>
        <button onClick={() => void act1('plan', { event: s.offer!.event, take: false })}>Not needed</button>
      </div>
    ),
    s.offer && !s.offer.proposed && !s.offer.busy && !s.offer.closed && !talk && (
      <div className="notice quietly promise">
        <p>
          <b>
            {s.offer.ours
              ? 'A promise.'
              : s.offer.what === 'visit'
                ? `${s.name.split(' ')[0]} wants to come.`
                : `${s.name.split(' ')[0]} wants a call.`}
          </b>{' '}
          <q translate="no">{s.offer.said}</q>
        </p>
        <button
          className="main"
          onClick={() => {
            did('promise')
            void act1('plan', { event: s.offer!.event, take: true }, 'It is in your plan. You will be reminded')
          }}
        >
          {`Plan it: ${dayOf(s.offer.at)}, ${clockTime(s.offer.at)}`}
        </button>
        <button onClick={() => void act1('plan', { event: s.offer!.event, take: false })}>Not needed</button>
      </div>
    ),
    // What blocks an answer stands above. Then comes the one thing that this student needs now, and after it what can wait.
    s.stage !== 'Closed' && !talk
      ? NextLine({
          s,
          call: () => void call(false),
          write: (d) => {
            setSide(false)
            setDraft({ ...d, n: Date.now() })
          },
          show: showMessage,
          application: setApplication,
          plan: (step, at) => act1('next', { step, at, kind: null }, step ? 'You will be reminded' : 'Done'),
          side: () => {
            setSide(true)
            requestAnimationFrame(() => document.querySelector<HTMLElement>('.nextstep button')?.click())
          },
        })
      : null,
    !s.ageKnown && s.stage !== 'Closed' && (
      <div className="notice quietly age">
        <p>
          <b>{`Is ${first} 18 or older?`}</b>{' '}
          <span>
            {s.ageAsked
              ? `Asked on ${s.ageAsked.channel} at ${clockTime(s.ageAsked.at)}. A clear reply there is recorded automatically.`
              : s.ageAskedBefore
                ? `No clear answer since ${dayOf(s.ageAskedBefore)}. You can ask again.`
                : 'Under 18, a parent has to agree first.'}
          </span>
        </p>
        {!s.ageAsked && (
          <button className="main" onClick={() => void act1('age', {}, `${first} was asked`)}>
            {`Ask ${first}`}
          </button>
        )}
        <span className="record">
          <small>Record an answer:</small>
          <button onClick={() => void act1('edit', { under18: false }, 'Noted')}>18 or older</button>
          <button onClick={() => void act1('edit', { under18: true }, 'Noted. A parent has to agree now')}>
            Under 18
          </button>
        </span>
      </div>
    ),
    s.twins.length > 0 && (
      <div className="notice">
        <p>
          <b>Same person twice?</b> {s.twins[0]!.name} ({s.twins[0]!.ref}) has the same name, course and city.
        </p>
        <button onClick={() => setAsk('join')}>Join the files</button>
      </div>
    ),
    promised && (
      <div className="notice quietly">
        <p>
          <b>{`${promised.person} promised a message.`}</b>{' '}
          <span>{`Scheduled to send ${dayIn(promised.goesAt!)} at ${clockTime(promised.goesAt!)}. You can still cancel it.`}</span>
        </p>
        <button
          onClick={() =>
            void act(async () => {
              const r = await post(`/api/students/${id}/takeback`, { event: promised.id })
              setDraft({
                text: r.text,
                n: Date.now(),
                back: { channel: r.channel, to: r.to, sheet: r.sheet, estimate: r.estimate },
              })
            }, 'Taken back. Nothing was sent')
          }
        >
          Take it back
        </button>
      </div>
    ),
  ].filter(Boolean)
  // Somebody who gets a student from a colleague sees the case in short at once, if there is anything to shorten. The button opens it in any case.
  const brief = Boolean(s.short) && (asked ?? (s.newHere && s.short!.messages > 3))
  return (
    <section className="student" aria-label={s.name}>
      <header className="head">
        {back && (
          <button className="plain square onlysmall" aria-label="Back to the list" onClick={back}>
            <Icon name="back" />
          </button>
        )}
        <div className="whoisit">
          <h1 translate="no">{s.name}</h1>
          <p>
            <span className="facts">{[s.course, s.city, s.language].filter(Boolean).join(', ')}</span>{' '}
            <span className="ref">{s.ref}</span>
          </p>
        </div>
        <div className="acts">
          {s.stage !== 'Closed' && (
            <Stages me={me} s={s} move={(stage) => (stage === 'Closed' ? setAsk('close') : moveOn(id, stage))} />
          )}
          {s.short && (
            <button
              ref={shortButton}
              className="square"
              aria-label="In short"
              aria-pressed={brief}
              title="In short: what this student asked and what is still open"
              onClick={() => {
                // Where the window is narrow, both would lie over each other.
                setSide(false)
                setBrief(!brief)
              }}
            >
              <Icon name="note" />
              <span className="word">In short</span>
            </button>
          )}
          <button
            className="square"
            aria-label="Call"
            disabled={!way('call').ok || Boolean(talk) || s.stage === 'Closed'}
            title={way('call').why || 'Call. The office number rings you, then the student'}
            onClick={() => void call(false)}
          >
            <Icon name="call" />
            <span className="word">Call</span>
          </button>
          <button
            className="square"
            aria-label="Video"
            disabled={!way('video').ok || Boolean(talk) || s.stage === 'Closed'}
            title={way('video').why || 'Video call'}
            onClick={() => void call(true)}
          >
            <Icon name="video" />
            <span className="word">Video</span>
          </button>
          <button
            className="onlymedium"
            aria-pressed={side}
            title="Next step, documents, contact, permissions"
            onClick={() => {
              setBrief(false)
              setSide(!side)
            }}
          >
            Details
          </button>
        </div>
      </header>
      {s.stage === 'Closed' && (
        <p className="closed">
          {`Closed: ${s.closedReason}`}{' '}
          <button
            className="small"
            onClick={() => void act1('stage', { stage: 'Contacted' }, `${first} is now in Contacted`)}
          >
            Open again
          </button>
        </p>
      )}
      <div className={`two ${side ? 'side' : ''}`}>
        <div className="middle">
          {questions.slice(0, all ? undefined : 1).map((q, i) => (
            <Fragment key={i}>{q}</Fragment>
          ))}
          {questions.length > 1 && (
            <button className="link morequestions" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Only the first' : `${questions.length - 1} more to settle`}
            </button>
          )}
          {s.short && brief && (
            <InShort
              s={s}
              short={s.short}
              close={() => {
                setBrief(false)
                shortButton.current?.focus()
              }}
            />
          )}
          <Timeline
            s={s}
            lit={lit}
            older={further}
            readOn={
              (older ? older.more : s.more)
                ? () =>
                    void act(async () => {
                      const from = (older?.events[0] ?? s.events[0])!.id,
                        r = await get<{ events: Event[]; more: boolean }>(`/api/students/${id}/earlier/${from}`)
                      setOlder({ events: [...r.events, ...(older?.events ?? [])], more: r.more })
                    })
                : undefined
            }
            see={setPhoto}
            takeBack={(event) =>
              void act(async () => {
                const r = await post(`/api/students/${id}/takeback`, { event })
                setDraft({
                  text: r.text,
                  n: Date.now(),
                  back: { channel: r.channel, to: r.to, sheet: r.sheet, estimate: r.estimate },
                })
              }, 'Taken back. Nothing was sent')
            }
            moveTo={(event, to) => act1('movemessage', { event, to }, 'Moved to the other file')}
            save={(found, whose) => act1('contact', { found, whose }, 'Saved, without showing it')}
          />
          {talk ? (
            talk.video ? (
              <VideoCall
                me={me}
                s={s}
                talk={talk}
                done={async (outcome, note) => {
                  if (
                    await act1(
                      'endcall',
                      { event: talk.event, outcome, note, seconds: (Date.now() - talk.from) / 1000 },
                      'Video call saved',
                    )
                  )
                    setTalk(null)
                }}
              />
            ) : (
              <Talking
                event={talk.event}
                s={s}
                from={talk.from}
                incoming={Boolean(talk.incoming)}
                done={async (outcome, note, recordingConsent) => {
                  if (
                    await act1(
                      'endcall',
                      {
                        event: talk.event,
                        outcome,
                        note,
                        seconds: outcome === 'Talked' ? (Date.now() - talk.from) / 1000 : 0,
                        ...(recordingConsent ? { recordingConsent } : {}),
                      },
                      'Call saved',
                    )
                  ) {
                    dispatchEvent(new CustomEvent('educrm-call-ended', { detail: { studentId: id } }))
                    setTalk(null)
                  }
                }}
              />
            )
          ) : (
            <Composer
              draft={draft}
              used={() => setDraft(null)}
              key={`${s.events.filter((e) => e.direction === 'in').at(-1)?.id ?? 0}.${s.stage === 'Closed'}`}
              s={s}
              send={async (channel, text, to, sheet, at, more) => {
                try {
                  const r = await post<{ eventId: number; covers: number[]; unlinked: boolean }>(
                    `/api/students/${id}/send`,
                    {
                      channel,
                      text,
                      to,
                      sheet,
                      at,
                      ...more,
                    },
                  )
                  did('answer')
                  if (r.unlinked)
                    tell(
                      'Sent. The time in it is not the one that was kept free, so a yes has to be planned by hand.',
                      'bad',
                    )
                  refresh()
                  return r
                } catch (e) {
                  // The office words this answer differently by now. The new one is fetched, and the box says what changed.
                  if ((e as Stopped).code === 'answer') {
                    if (/university/.test((e as Error).message)) tell((e as Error).message, 'bad')
                    refresh()
                    return null
                  }
                  if ((e as Stopped).code === 'private') did('poach')
                  tell((e as Error).message, 'bad')
                  return null
                }
              }}
              light={light}
              showMessage={showMessage}
              note={(text) => act1('note', { text }, 'Note saved')}
              next={next}
              openNext={openNext}
            />
          )}
        </div>
        <aside className="file">
          <div className="filetabs" role="group" aria-label="About this student">
            <button aria-pressed={part === 'plan'} onClick={() => setPart('plan')}>
              Plan
            </button>
            <button aria-pressed={part === 'contact'} onClick={() => setPart('contact')}>
              Contact
            </button>
          </div>
          <div hidden={part !== 'plan'}>
            <Track stage={s.stage} />
            <NextStep s={s} save={(step, at, kind) => act1('next', { step, at, kind }, 'Next step saved')} />
            {s.applications && <Applications s={s} open={setApplication} choose={() => setAsk('universities')} />}
            <Papers
              s={s}
              open={setPhoto}
              set={(kind, done, seen) => void act1('paper', { kind, done, seen })}
              ask={(text) => {
                setSide(false)
                setDraft({ text, n: Date.now() })
              }}
            />
          </div>
          <div hidden={part !== 'contact'}>
            <section>
              <h2>
                Contact{' '}
                <button className="link" onClick={() => setAsk('edit')}>
                  Edit details
                </button>
              </h2>
              <ul className="contacts">
                {s.contacts.map((c) => (
                  <ContactRow key={c.id} c={c} s={s} />
                ))}
              </ul>
              {s.family.map((f) => (
                <p key={f.id} className="kin">
                  {f.mine ? (
                    <>
                      <span>Same phone or address as</span>{' '}
                      <a href={`#/${me.person.role === 'counsellor' ? 'today' : 'students'}/${f.id}`} translate="no">
                        {f.name}
                      </a>
                    </>
                  ) : (
                    <span>{`Another student has the same phone or address${f.with ? `, with ${f.with}` : ''}.`}</span>
                  )}
                </p>
              ))}
            </section>
            <section>
              <h2>May we write or call?</h2>
              {s.ways.every((w) => !w.ok && w.why === s.ways[0]!.why) ? (
                <p>{`Not yet. ${s.ways[0]!.why}.`}</p>
              ) : (
                <ul className="consents">
                  {s.ways.map((w) => (
                    <li key={w.channel} className={w.ok ? 'yes' : 'no'}>
                      <Icon name={w.channel} size={16} />
                      {w.name}
                      <span>{w.ok ? 'Yes' : w.why}</span>
                      {!w.ok && /^(?:Said no|Hasn't agreed)/.test(w.why) && (
                        <Agreed
                          me={me}
                          s={s}
                          way={w}
                          save={(how) => act1('permit', { channel: w.channel, how }, 'Written down')}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h2>Counsellor</h2>
              <p>{s.owner ?? 'Nobody yet'}</p>
              <small>{s.givenWhy}</small>
              {me.person.role !== 'counsellor' && (
                <button className="small" onClick={() => setAsk('move')}>
                  Give to someone else
                </button>
              )}
            </section>
            <section>
              <h2>Came from</h2>
              <p>
                {s.source}
                <span>, {dayOf(s.createdAt)}</span>
              </p>
              <button className="small quiet" onClick={() => setAsk('privacy')}>
                Student asks about their data
              </button>
            </section>
          </div>
        </aside>
      </div>
      {ask === 'universities' && (
        <Choose
          s={s}
          close={() => setAsk('')}
          write={(text, took) => {
            setSide(false)
            setDraft({ text, took, n: Date.now() })
          }}
        />
      )}
      {(s.applications ?? [])
        .filter((a) => a.id === application)
        .map((a) => (
          <ApplicationView key={`${a.id}.${a.state}`} s={s} a={a} close={() => setApplication(0)} />
        ))}
      {ask === 'close' && (
        <Dialog title={`Close the file of ${s.name}`} close={() => setAsk('')}>
          <p>Why? This helps the college see what to improve.</p>
          <div className="choose">
            {me.closedReasons.map((r) => (
              <button
                key={r}
                onClick={async () => {
                  if (await act1('stage', { stage: 'Closed', reason: r }, 'File closed')) setAsk('')
                }}
              >
                {r}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {ask === 'privacy' && (
        <Dialog title="What does the student ask for?" close={() => setAsk('')}>
          <p>The manager gets the request. The law gives the office 90 days at most.</p>
          <div className="choose">
            {(
              [
                ['copy', 'A copy of their data'],
                ['correct', 'A correction'],
                ['delete', 'Deletion'],
                ['nominate', 'Somebody else acts for them'],
                ['complaint', 'A complaint'],
              ] as const
            ).map(([k, t]) => (
              <button
                key={k}
                onClick={async () => {
                  if (await act1('privacy', { kind: k }, 'Passed to the manager')) setAsk('')
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {photo > 0 && (
        <PhotoDialog
          s={s}
          photo={photo}
          close={() => setPhoto(0)}
          accept={(kind, p) => act1('paper', { kind, photo: p }, `${kind} is in order`)}
          again={async (kind, reason, p) =>
            act(async () => {
              const r = await post(`/api/students/${id}/again`, { kind, reason, photo: p })
              setDraft({ text: r.text, n: Date.now() })
              did('paper')
            }, 'Their page asks for it again. You can send this too')
          }
        />
      )}
      {ask === 'parent' && (
        <Dialog title="Who said yes?" close={() => setAsk('')}>
          <p>
            {s.parentSaidAt
              ? 'A yes came from the parent’s phone. The law wants to know that this is an adult and the parent. Look at an ID once, and keep no copy of it.'
              : 'The parent stands in front of you and says yes. Look at an ID once, and keep no copy of it.'}
          </p>
          <div className="choose">
            {(s.parentSaidAt
              ? ['Showed an ID on video', 'DigiLocker document', 'Showed an ID at the desk']
              : ['Showed an ID at the desk']
            ).map((how) => (
              <button
                key={how}
                onClick={async () => {
                  if (await act1('parentcheck', { how }, 'Noted. You can write to the student now')) setAsk('')
                }}
              >
                {how}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {ask === 'edit' && <Edit me={me} s={s} close={() => setAsk('')} save={(b) => act1('edit', b, 'Details saved')} />}
      {ask === 'join' && s.twins[0] && (
        <Join
          s={s}
          other={s.twins[0]}
          close={() => setAsk('')}
          join={(other) => act1('join', { other }, 'The two files are one now')}
        />
      )}
      {ask === 'move' && (
        <Move
          s={s}
          close={() => setAsk('')}
          give={async (person) => {
            if (await act1('assign', { person }, 'Given')) setAsk('')
          }}
        />
      )}
    </section>
  )
}

/** Two files of one person: first what it settles, then the button. */
function Join({
  s,
  other,
  close,
  join,
}: {
  s: File
  other: { id: number; ref: string }
  close: () => void
  join: (other: number) => Promise<boolean>
}) {
  const [look, setLook] = useState<{ say: string[]; needsLead: boolean } | null>(null)
  useEffect(() => {
    void post(`/api/students/${s.id}/join`, { other: other.id, trial: true }).then(setLook, (e) => {
      tell((e as Error).message, 'bad')
      close()
    })
  }, [])
  return (
    <Dialog title="Join these two files?" close={close}>
      <p>{`${other.ref} goes into ${s.ref}: all messages, contacts and documents. This can’t be taken apart again.`}</p>
      {look && (
        <ul className="settles">
          {look.say.map((x) => (
            <li key={x} translate="no">
              {x}
            </li>
          ))}
        </ul>
      )}
      {look?.needsLead && (
        <p className="problem">One file says 18 or older, the other under 18. Your team lead has to join them.</p>
      )}
      <button
        className="main"
        disabled={!look || look.needsLead}
        onClick={async () => {
          if (await join(other.id)) close()
        }}
      >
        Join them
      </button>
    </Dialog>
  )
}
function Edit({ me, s, close, save }: { me: Me; s: File; close: () => void; save: (b: object) => Promise<boolean> }) {
  const [f, set] = useState({
      name: s.name,
      course: s.course,
      city: s.city,
      language: s.language,
      under18: s.ageKnown ? s.under18 : (null as boolean | null),
      parentPhone: '',
    }),
    put = (x: Partial<typeof f>) => set((o) => ({ ...o, ...x }))
  const locked = s.under18 && me.person.role === 'counsellor'
  return (
    <Dialog title="Edit details" close={close}>
      <form
        className="grid"
        onSubmit={async (e) => {
          e.preventDefault()
          const { under18, parentPhone, ...rest } = f
          if (
            await save({ ...rest, ...(under18 === null ? {} : { under18 }), ...(parentPhone ? { parentPhone } : {}) })
          )
            close()
        }}
      >
        <label>
          Name
          <input required value={f.name} onChange={(e) => put({ name: e.target.value })} />
        </label>
        <label>
          Course
          <select value={f.course} onChange={(e) => put({ course: e.target.value })}>
            {!me.courses.includes(f.course) && <option value={f.course}>{f.course || 'Not known yet'}</option>}
            {me.courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label>
          City
          <input value={f.city} onChange={(e) => put({ city: e.target.value })} />
        </label>
        <label>
          Likes to speak
          <select value={f.language} onChange={(e) => put({ language: e.target.value })}>
            {languages.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Age
          <select
            disabled={locked}
            value={f.under18 === null ? '' : f.under18 ? 'minor' : 'adult'}
            onChange={(e) => put({ under18: e.target.value === '' ? null : e.target.value === 'minor' })}
          >
            <option value="">Not known yet</option>
            <option value="adult">18 or older</option>
            <option value="minor">Under 18</option>
          </select>
        </label>
        <label>
          A parent’s phone
          <input
            inputMode="tel"
            placeholder={s.contacts.some((c) => c.whose === 'parent') ? 'One is saved already' : '10 digits'}
            value={f.parentPhone}
            onChange={(e) => put({ parentPhone: e.target.value })}
          />
        </label>
        {locked && <p className="hint">Only your team lead can take back “under 18”.</p>}
        <button className="main">Save</button>
      </form>
    </Dialog>
  )
}

function Move({ s, close, give }: { s: File; close: () => void; give: (id: number) => void }) {
  const { data } = useOffice<{
    people: {
      id: number
      name: string
      languages: string[]
      courses: string[]
      open: number
      capacity: number
      present: boolean
    }[]
  }>('/api/team')
  return (
    <Dialog title={`Give ${s.name} to`} close={close}>
      <p>{`Speaks ${s.language}, asks about ${s.course || 'no course yet'}.`}</p>
      {!data ? (
        <Loading />
      ) : (
        <div className="choose people">
          {data.people
            .filter((p) => p.id !== s.ownerId)
            .sort(
              (a, b) =>
                Number(b.present) - Number(a.present) ||
                Number(b.languages.includes(s.language)) - Number(a.languages.includes(s.language)) ||
                a.open / a.capacity - b.open / b.capacity,
            )
            .map((p) => (
              <button key={p.id} disabled={!p.present} onClick={() => give(p.id)}>
                <Desk name={p.name} id={p.id} away={!p.present} />
                <b>{p.name}</b>
                <span>{p.present ? `${p.languages.join(', ')}, ${p.open} of ${p.capacity}` : 'Away today'}</span>
              </button>
            ))}
        </div>
      )}
    </Dialog>
  )
}

function Stages({ me, s, move }: { me: Me; s: File; move: (stage: string) => void }) {
  const list = me.stages.filter((x) => x !== 'Closed'),
    at = list.indexOf(s.stage)
  return (
    <select className="stagepick" aria-label="Stage" value={s.stage} onChange={(e) => move(e.target.value)}>
      {list.map((x, i) => (
        <option key={x} value={x} disabled={i === 0 && at > 0}>
          {x}
        </option>
      ))}
      <option value="Closed">Close the file</option>
    </select>
  )
}

/** Where somebody wants to look in the file that opens next. */
export const lookAt = { id: 0, event: 0, papers: false }
/** Brings a message into view and marks it for a moment, so that the eye finds it. */
const showMessage = (event: number) => {
  const li = document.querySelector(`.timeline [data-event="${event}"]`)
  if (!li) return tell('This message is further back. Press “Earlier messages”.')
  li.scrollIntoView({ block: 'center' })
  for (const x of document.querySelectorAll('.timeline .here')) x.classList.remove('here')
  requestAnimationFrame(() => li.classList.add('here'))
}
function Timeline({
  s,
  lit,
  older,
  readOn,
  save,
  see,
  takeBack,
  moveTo,
}: {
  s: File
  lit: Mark[]
  older: Event[]
  readOn?: () => void
  moveTo: (event: number, to: number) => void
  see: (photo: number) => void
  takeBack: (event: number) => void
  save: (found: number, whose: 'student' | 'parent') => void
}) {
  const [unfolded, unfold] = useState(false),
    [unseen, setUnseen] = useState(0)
  const list = useRef<HTMLOListElement>(null),
    atEnd = useRef(true),
    /** The next movement is this program's own and not the reader's. */
    own = useRef(false),
    seenLast = useRef<number | undefined>(s.events.at(-1)?.id),
    last = s.events.at(-1)?.id
  const down = () => {
    const l = list.current
    own.current = true
    setUnseen(0)
    if (l) l.scrollTop = l.scrollHeight
    // On a low screen the timeline doesn't scroll by itself: it scrolls together with the rest of the middle.
    const middle = l?.closest('.middle')
    // Whoever has just got this student reads the case in short first.
    if (!middle || middle.querySelector('.inshort')) return
    middle.scrollTop = middle.scrollHeight
    // The question that is being answered is seen whole or not at all. On a phone held sideways there is room for one message, and that is the one. The desks of the story show the newest.
    const low = l && l.clientHeight <= 220 && l.scrollHeight > l.clientHeight + 4
    if (lit[0] && document.documentElement.dataset.seat === undefined) place(lit[0].event, !low)
  }
  useEffect(() => {
    const newest = s.events.at(-1)
    if (atEnd.current || seenLast.current === undefined) {
      down()
    } else if (last !== undefined && last !== seenLast.current && newest?.direction === 'in') {
      setUnseen((n) => n + 1)
    }
    seenLast.current = last
  }, [last])
  useEffect(() => {
    if (atEnd.current) down()
  }, [lit[0]?.event])
  const latest = useRef(down)
  latest.current = down
  // The answer box below grows and shrinks. The newest message stays in view, unless the reader has scrolled up.
  useEffect(() => {
    const watch = new ResizeObserver(() => {
      if (atEnd.current) latest.current()
    })
    watch.observe(list.current!)
    return () => watch.disconnect()
  }, [])
  // Beside each question stands how far its answer is.
  const asks = new Map<number, 'open' | 'going' | 'done'>(s.settled.map((id) => [id, 'done']))
  for (const q of s.questions) if (asks.get(q.event) !== 'open') asks.set(q.event, q.pending ? 'going' : 'open')
  let day = '',
    before: File['events'][number] | null = null
  // What the office itself wrote down stands between the messages. Of several lines in a row the newest is enough; the others are one press away.
  const everything = [...older, ...s.events],
    ofOffice = (e?: Event) => Boolean(e && e.direction === 'office' && e.kind !== 'note'),
    folded = (i: number) =>
      ofOffice(everything[i]) &&
      ofOffice(everything[i + 1]) &&
      dayOf(everything[i]!.at) === dayOf(everything[i + 1]!.at),
    foldedBefore = (i: number) => {
      let n = 0
      while (folded(i - 1 - n)) n++
      return n
    }
  return (
    <ol
      ref={list}
      className="timeline"
      aria-label="Everything so far"
      tabIndex={0}
      onScroll={(e) => {
        const l = e.currentTarget
        if (own.current) {
          own.current = false
          return
        }
        atEnd.current = l.scrollHeight - l.scrollTop - l.clientHeight < 40
        if (atEnd.current && unseen) setUnseen(0)
      }}
    >
      {readOn && (
        <li className="office">
          <button className="small" onClick={readOn}>
            Earlier messages
          </button>
        </li>
      )}
      {everything.map((e, i) => {
        if (!unfolded && folded(i)) return null
        const d = dayOf(e.at),
          newDay = d !== day
        day = d
        const found = s.found.filter((f) => f.event_id === e.id)
        // Several messages in a row from the same person need only one name. A question keeps its own line, because that says whether it is still open.
        const same =
          !newDay &&
          !asks.has(e.id) &&
          before?.direction === e.direction &&
          before.channel === e.channel &&
          before.person === e.person &&
          before.kind === e.kind &&
          Boolean(before.extra.parent) === Boolean(e.extra.parent) &&
          e.at - before.at < 10 * 6e4
        before = e
        const who = e.direction === 'in' ? (e.extra.parent ? 'Parent' : s.name.split(' ')[0]) : e.person
        return (
          <li
            key={e.id}
            data-event={e.id}
            className={`${e.direction} ${e.kind} ${same ? 'same' : ''} ${lit.some((m) => m.event === e.id) ? 'lit' : ''}`}
          >
            {newDay && (
              <p className="day">
                <span>{d}</span>
              </p>
            )}
            {e.direction === 'office' && e.kind !== 'note' ? (
              <p className="line">
                <i>{e.text}</i>
                {e.person && <span>, {e.person}</span>}
                <time>{clockTime(e.at)}</time>
                {!unfolded && foldedBefore(i) > 0 && (
                  <button className="link" onClick={() => unfold(true)}>
                    {`${foldedBefore(i)} more`}
                  </button>
                )}
              </p>
            ) : (
              <div className="entry">
                {e.direction === 'in' && (same ? <span className="tile empty" /> : <Tile channel={e.channel} />)}
                <div className="card">
                  {!same && (
                    <p className="by">
                      {e.kind === 'note' && <Icon name="note" size={14} />}
                      {e.direction === 'in' ? <b>{channelName[e.channel]}</b> : <b translate="no">{who ?? 'EduCRM'}</b>}
                      <span>
                        {e.kind === 'note'
                          ? 'Note, only for the office'
                          : e.direction === 'in'
                            ? e.extra.parent && 'from the parent'
                            : channelName[e.channel]}
                        {e.extra.parent && e.direction === 'out' ? ', to a parent' : ''}
                        {e.extra.auto !== undefined && <i className="auto">, auto-reply (office closed)</i>}
                      </span>
                      <time>{clockTime(e.at)}</time>
                      {asks.has(e.id) && (
                        <em className={asks.get(e.id)}>
                          {{ open: 'Open', going: 'Answer on its way', done: 'Answered' }[asks.get(e.id)!]}
                        </em>
                      )}
                    </p>
                  )}
                  {(e.kind === 'call' || e.kind === 'video') && (
                    <p className="talk">
                      {[
                        e.extra.open
                          ? 'Not finished yet'
                          : e.extra.ringing && Date.now() - e.at < 45_000
                            ? 'Ringing now'
                            : e.extra.missed
                              ? 'Missed call'
                              : [
                                  e.extra.outcome ?? (e.direction === 'in' ? 'Called us' : ''),
                                  e.extra.seconds ? howLong(Math.max(6e4, e.extra.seconds * 1000)) : '',
                                ]
                                  .filter(Boolean)
                                  .join(', '),
                        e.kind === 'call' && e.extra.recorded
                          ? 'Recorded'
                          : e.kind === 'call' &&
                              (e.extra.recordingConsent === 'opt-out' || e.extra.recordingConsent === 'minor') &&
                              !['No answer', 'Wrong number'].includes(e.extra.outcome)
                            ? 'Not recorded'
                            : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  {e.text && (
                    <>
                      <p className="text">
                        <Marked
                          text={e.text}
                          words={lit.filter((m) => m.event === e.id && m.part).map((m) => m.part)}
                        />
                      </p>
                      <InEnglish text={e.text} />
                    </>
                  )}
                  {s.photos
                    .filter((p) => p.eventId === e.id)
                    .map((p) => {
                      if (p.voice)
                        return (
                          <Voice
                            key={p.id}
                            student={s.id}
                            file={p.id}
                            label={e.kind === 'call' ? 'Call recording' : 'Voice message'}
                          />
                        )
                      const as = s.papers.find((k) => k.photo === p.id && k.state !== 'missing')
                      return (
                        <button key={p.id} className="photo" onClick={() => see(p.id)}>
                          <Icon name="photo" />
                          {as ? as.kind : 'Photo'}
                          <span>
                            {as?.done ? 'In order' : as?.state === 'again' ? 'Asked for again' : 'Open and check'}
                          </span>
                        </button>
                      )
                    })}
                  {found.map((f) => (
                    <p key={f.id} className="foundone">
                      <Icon name="lock" size={16} />
                      {f.kind === 'phone' ? 'A phone number' : 'An email address'} is in this message. Save it as{' '}
                      <button className="link" onClick={() => save(f.id, 'student')}>
                        the student’s
                      </button>{' '}
                      or{' '}
                      <button className="link" onClick={() => save(f.id, 'parent')}>
                        a parent’s
                      </button>
                      .
                    </p>
                  ))}
                  {e.extra.sheet && (
                    <p className="attached">
                      <Icon name="note" size={16} />
                      <b translate="no">{e.extra.sheet.name}</b>
                    </p>
                  )}
                  {e.status === 'held' && (
                    <p className="pending">
                      <i>
                        {e.goesAt && e.goesAt - Date.now() > 60_000
                          ? `Goes out ${dayIn(e.goesAt)} at ${clockTime(e.goesAt)}.`
                          : 'Goes out in a few seconds.'}
                      </i>{' '}
                      <button className="link" onClick={() => takeBack(e.id)}>
                        Take it back
                      </button>
                    </p>
                  )}
                  {e.status === 'stopped' && <p className="problem">{`Not sent. ${e.problem}.`}</p>}
                  {e.status === 'queued' && <p className="pending">On its way.</p>}
                  {e.status === 'retry' && <p className="pending">Not delivered yet — retrying automatically.</p>}
                  {e.direction === 'out' && ['delivered', 'read'].includes(e.status) && (
                    <p className="arrived">{e.status === 'read' ? 'Read' : 'Delivered'}</p>
                  )}
                  {e.status === 'failed' && (
                    <p className="problem">
                      {e.problem ? (
                        `${e.problem}.`
                      ) : (
                        <>
                          Not delivered, after several tries.{' '}
                          {e.kind === 'call' ? 'Please call again.' : 'Please write on another channel.'}
                        </>
                      )}
                    </p>
                  )}
                  {e.direction === 'in' && e.extra.wish && (
                    <p className="pending">Read this first: it says how or when to reach them.</p>
                  )}
                  {e.direction === 'in' && e.extra.shared && s.family.length > 0 && (
                    <p className="foundone">
                      <Icon name="call" size={16} />
                      <span>This phone belongs to more than one student. Is it about</span>{' '}
                      {s.family.map((f, i) => (
                        <button key={f.id} className="link" onClick={() => moveTo(e.id, f.id)}>
                          {f.mine ? f.name.split(' ')[0] : i ? 'another one' : 'the other one'}
                        </button>
                      ))}
                      ?
                    </p>
                  )}
                  {e.direction === 'in' && e.extra.claims && e.channel === 'webchat' && (
                    <p className="pending">{`Someone entered ${s.name.split(' ')[0]}’s contact details on a web form — verify before sharing private info.`}</p>
                  )}
                </div>
              </div>
            )}
          </li>
        )
      })}
      {unseen > 0 && (
        <li className="office jumpnew">
          <button
            className="small main"
            onClick={() => {
              atEnd.current = true
              down()
            }}
          >
            {`${some(unseen, 'new message')} · Jump to latest`}
          </button>
        </li>
      )}
    </ol>
  )
}
/** Chrome and Edge can translate on the computer itself. The words go nowhere; only the language pack is fetched, once. */
type OnThisComputer = {
  availability: (o: object) => Promise<string>
  create: (o: object) => Promise<{ translate: (t: string) => Promise<string> }>
}
const pair = { sourceLanguage: 'hi', targetLanguage: 'en' }
let translator: Promise<{ translate: (t: string) => Promise<string> }> | undefined
function InEnglish({ text }: { text: string }) {
  const [said, setSaid] = useState(''),
    tool = (window as { Translator?: OnThisComputer }).Translator
  if (!tool || !/\p{Script=Devanagari}{3}/u.test(text) || document.documentElement.lang === 'hi') return null
  if (said)
    return (
      <p className="inenglish" translate="no">
        {said}
      </p>
    )
  return (
    <button
      className="link inenglish"
      title="Translated on this computer. Nothing is sent anywhere."
      onClick={() => {
        translator ??= tool.create(pair)
        translator
          .then((t) => t.translate(text))
          .then(setSaid, () => {
            translator = undefined
            tell('This browser can’t translate here.', 'bad')
          })
      }}
    >
      In English
    </button>
  )
}
const Hidden = ({ text }: { text: string }) => (
  <>
    {text.split(/(\[[^\]]*hidden\])/).map((p, i) =>
      /hidden\]$/.test(p) ? (
        <mark key={i}>{p.slice(1, -1)}</mark>
      ) : (
        <bdi key={i} translate="no">
          {p}
        </bdi>
      ),
    )}
  </>
)
/** A message, with the words marked that ask what is being answered just now. */
const Marked = ({ text, words = [] }: { text: string; words?: string[] }) => {
  const at = words
    .map((w) => ({ from: text.indexOf(w), to: text.indexOf(w) + w.length }))
    .filter((x) => x.from >= 0)
    .sort((a, b) => a.from - b.from)
    .filter((x, i, all) => !i || x.from >= all[i - 1]!.to)
  return (
    <>
      {at.map((x, i) => (
        <Fragment key={x.from}>
          <Hidden text={text.slice(i ? at[i - 1]!.to : 0, x.from)} />
          <span className="asked">
            <Hidden text={text.slice(x.from, x.to)} />
          </span>
        </Fragment>
      ))}
      <Hidden text={text.slice(at.at(-1)?.to ?? 0)} />
    </>
  )
}

function Talking({
  s,
  event,
  from,
  incoming,
  done,
}: {
  s: File
  event: number
  from: number
  incoming: boolean
  done: (outcome: string, note: string, recordingConsent?: 'announced' | 'opt-out' | 'minor') => Promise<void>
}) {
  useBusy(from)
  const [note, setNote] = useCallNote(event),
    noteRef = useRef(note),
    uploadedRef = useRef(false),
    [hungUp, setHungUp] = useState(false),
    [saving, setSaving] = useState(false),
    [, tick] = useState(0),
    rec = useRef<CallRecorderHandle>(null)
  noteRef.current = note
  useEffect(() => {
    const onHungUp = (e: globalThis.Event) => {
      const detail = (e as CustomEvent<{ studentId?: number }>).detail
      if (!detail?.studentId || detail.studentId === s.id) setHungUp(true)
    }
    addEventListener('educrm-student-hungup', onHungUp)
    return () => removeEventListener('educrm-student-hungup', onHungUp)
  }, [s.id])
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const sec = Math.floor((Date.now() - from) / 1000),
    first = s.name.split(' ')[0]!
  const finish = async (outcome: string) => {
    if (saving) return
    setSaving(true)
    try {
      const noTalk = outcome === 'No answer' || outcome === 'Wrong number'
      const rawConsent = rec.current?.consent()
      const audio = noTalk || uploadedRef.current ? null : await rec.current?.flush()
      if (audio) {
        await post(`/api/students/${s.id}/recording`, {
          event,
          data: audio.data,
          seconds: audio.seconds,
        })
        uploadedRef.current = true
      }
      const consent =
        rawConsent === 'opt-out' || rawConsent === 'minor'
          ? rawConsent
          : !noTalk && (uploadedRef.current || audio)
            ? 'announced'
            : undefined
      await done(outcome, note, consent)
    } catch (e) {
      tell((e as Error).message, 'bad')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="composer talking">
      <p className="ring">
        <Icon name="call" />
        <b>{incoming ? `On a call with ${first}` : sec < 3 ? 'Your desk phone is ringing' : `Calling ${first}`}</b>
        <time>
          {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}
        </time>
      </p>
      <p>
        {hungUp
          ? 'The student hung up. Finish your note and save.'
          : incoming
            ? 'The student sees only the office number, and you don’t see theirs.'
            : 'Pick up your desk phone. The student sees only the office number, and you don’t see theirs.'}
      </p>
      <CallRecorder
        ref={rec}
        firstName={first}
        language={s.language}
        minorBlocked={s.under18 && !s.parentOkAt}
        incoming={incoming}
        onTranscript={(words) => {
          const old = noteRef.current.trim()
          const next = old ? `${old} ${words}` : words
          noteRef.current = next
          setNote(next)
        }}
      />
      <textarea
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What did you talk about?"
        aria-label="Note about the call"
      />
      <p className="how">How did it go?</p>
      <div className="outcomes">
        {['Talked', 'No answer', 'Call back later', 'Wrong number'].map((o) => (
          <button key={o} disabled={saving} className={o === 'Talked' ? 'main' : ''} onClick={() => void finish(o)}>
            {saving && o === 'Talked' ? 'Saving…' : o}
          </button>
        ))}
      </div>
    </div>
  )
}

function NextStep({
  s,
  save,
}: {
  s: File
  save: (step: string, at: number | null, kind: 'call' | 'visit' | null) => Promise<boolean>
}) {
  const [tellThem, setTell] = useState(false)
  const [edit, setEdit] = useState(false),
    [step, setStep] = useState(s.nextStep),
    [when, setWhen] = useState(1),
    [exact, setExact] = useState('')
  const at = () => {
    if (when < 0) return new Date(`${exact}:00+05:30`).getTime() || null
    const india = 5.5 * 36e5,
      d = Math.floor((Date.now() + india) / 864e5) * 864e5 - india
    return d + when * 864e5 + 11 * 36e5
  }
  // "Call after coaching" can be a reminder for oneself, or a time that both know. Only the second is shown to the student.
  const appointment = /\b(?:call|phone)\b|फ़ोन|फोन|कॉल/i.test(step)
    ? 'call'
    : /\b(?:visit|campus)\b|कैंपस/i.test(step)
      ? 'visit'
      : null
  if (!edit)
    return (
      <section className="nextstep">
        <h2>Next step</h2>
        {s.nextStep ? (
          <p>
            <b>{s.nextStep}</b>
            {s.nextAt && (
              <span className={s.nextAt < Date.now() ? 'due late' : 'due'}>
                {dayOf(s.nextAt)}, {clockTime(s.nextAt)}
              </span>
            )}
          </p>
        ) : (
          <p>Nothing planned.</p>
        )}
        <div className="row">
          <button
            className="small"
            onClick={() => {
              setStep(s.nextStep)
              setEdit(true)
            }}
          >
            {s.nextStep ? 'Change' : 'Plan something'}
          </button>
          {s.nextStep && (
            <button className="small" onClick={() => void save('', null, null)}>
              <Icon name="check" size={16} />
              Done
            </button>
          )}
        </div>
      </section>
    )
  return (
    <section className="nextstep">
      <h2>Next step</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save(step, at(), tellThem ? appointment : null).then((ok) => ok && setEdit(false))
        }}
      >
        <input
          autoFocus
          value={step}
          onChange={(e) => setStep(e.target.value)}
          aria-label="Next step"
          placeholder="Send fee sheet"
          list="steps"
        />
        <datalist id="steps">
          {['Campus visit', 'Send fee sheet', 'Call after coaching', 'Ask for marksheet', 'Talk to parents'].map(
            (x) => (
              <option key={x} value={x} />
            ),
          )}
        </datalist>
        <select value={when} aria-label="When" onChange={(e) => setWhen(Number(e.target.value))}>
          <option value={0}>Today</option>
          <option value={1}>Tomorrow</option>
          <option value={2}>In 2 days</option>
          <option value={7}>In a week</option>
          <option value={-1}>Day and time</option>
        </select>
        {when < 0 && (
          <input
            type="datetime-local"
            required
            aria-label="Day and time"
            value={exact}
            onChange={(e) => setExact(e.target.value)}
          />
        )}
        {appointment && (
          <label className="tick">
            <input type="checkbox" checked={tellThem} onChange={(e) => setTell(e.target.checked)} />
            {`${s.name.split(' ')[0]} knows this time`}
          </label>
        )}
        <div className="row">
          <button className="small main" disabled={!step.trim()}>
            Save
          </button>
          <button type="button" className="small" onClick={() => setEdit(false)}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  )
}

const hourOf = (h: number) => `${((h + 11) % 12) + 1} ${h % 24 < 12 ? 'AM' : 'PM'}`
/** The case in a few lines. It stands open for whoever has never written to this student, and one press away for everybody else. */
/** Times that really are free. Whose the others are, nobody learns here. */
function Slots({ times, day, pick }: { times: number[]; day: number; pick: (at: number) => void }) {
  return (
    <>
      {times.map((t) => (
        <button key={t} className="slot" onClick={() => pick(t)}>
          {dayOf(t) === dayOf(day) ? clockTime(t) : `${dayOf(t)}, ${clockTime(t)}`}
        </button>
      ))}
    </>
  )
}
function InShort({ s, short, close }: { s: File; short: Short; close: () => void }) {
  /** The way this student took through the channels, in the order in which it happened, by day. */
  const days: { day: string; steps: Event[] }[] = []
  for (const e of s.events) {
    if (e.direction === 'office' || e.status === 'stopped') continue
    const day = dateOf(e.at)
    if (days.at(-1)?.day !== day) days.push({ day, steps: [] })
    days.at(-1)!.steps.push(e)
  }
  const path = useRef<HTMLOListElement>(null)
  const whole = useRef<HTMLElement>(null)
  // On a phone the whole column scrolls, and somebody who reads the latest message is far below the place where this opens.
  useEffect(() => {
    // In newer browsers this call gives back a promise, and an effect may only give back a way to end it.
    whole.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  // The latest day is what somebody looks for first. Earlier ones are to the left.
  useEffect(() => {
    if (path.current) path.current.scrollLeft = path.current.scrollWidth
  }, [s.id, s.events.length])
  const still = short.asked.filter((a) => a.open),
    done = short.asked.filter((a) => !a.open)
  return (
    <section className="inshort" ref={whole} aria-label="In short">
      <header>
        <h2>In short</h2>
        <small>{`${short.messages} messages and calls since ${dayIn(short.since)}`}</small>
        <span className="key" aria-hidden="true">
          <i className="in" /> <span>Student</span> <i className="out" /> <span>Office</span>
        </span>
        <button className="plain square" aria-label="Close" onClick={close}>
          <Icon name="x" size={16} />
        </button>
      </header>
      <ol className="path" ref={path} aria-label="Everything that happened, by day">
        {days.map((d) => (
          <li key={d.day}>
            <span>
              {d.steps.map((e) => {
                const label = `${channelName[e.channel as Channel]} from the ${e.direction === 'in' ? 'student' : 'office'}, ${d.day}, ${clockTime(e.at)}`
                return (
                  <button
                    key={e.id}
                    className={e.direction}
                    data-channel={e.channel}
                    title={label}
                    aria-label={label}
                    onClick={() => showMessage(e.id)}
                  >
                    <Icon name={e.channel} size={15} />
                  </button>
                )
              })}
            </span>
            <small>{d.day}</small>
          </li>
        ))}
      </ol>
      <dl>
        {still.length > 0 && (
          <div className="open">
            <dt>Still open</dt>
            <dd>
              {still.map((a, i) => (
                <span key={a.name}>
                  {i > 0 && ', '}
                  <i>{a.name}</i>
                </span>
              ))}
            </dd>
          </div>
        )}
        {done.length > 0 && (
          <div>
            <dt>Answered</dt>
            <dd>
              {done.map((a, i) => (
                <span key={a.name}>
                  {i > 0 && ', '}
                  <i>{a.name}</i>
                </span>
              ))}
            </dd>
          </div>
        )}
        {short.note && (
          <div>
            <dt>Last note</dt>
            <dd translate="no">
              {short.note.text}
              {short.note.person && <small>{` ${short.note.person}, ${dayOf(short.note.at)}`}</small>}
            </dd>
          </div>
        )}
        {short.wish && (
          <div>
            <dt>Their wish</dt>
            <dd translate="no">“{short.wish.text}”</dd>
          </div>
        )}
        {s.usual && (
          <div>
            <dt>Usually writes</dt>
            <dd>{`between ${hourOf(s.usual.from)} and ${hourOf(s.usual.to)}`}</dd>
          </div>
        )}
        {short.missing.length > 0 && (
          <div>
            <dt>Missing</dt>
            <dd>
              {short.missing.map((m, i) => (
                <span key={m}>
                  {i > 0 && ', '}
                  <i>{m}</i>
                </span>
              ))}
            </dd>
          </div>
        )}
        {s.nextStep && (
          <div>
            <dt>Next step</dt>
            <dd translate="no">
              {s.nextStep}
              {s.nextAt && <small>{` ${dayOf(s.nextAt)}, ${clockTime(s.nextAt)}`}</small>}
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}

/** What somebody agreed to on the phone or at the desk. After a written STOP, a counsellor alone can't undo it. */
function Agreed({
  me,
  s,
  way,
  save,
}: {
  me: Me
  s: File
  way: { channel: Channel; name: string }
  save: (how: 'phone' | 'desk') => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  if (me.person.role === 'counsellor' && /^Wrote /.test(s.consents[way.channel]?.how ?? '')) return null
  return (
    <>
      <button className="link" onClick={() => setOpen(true)}>
        Agreed?
      </button>
      {open && (
        <Dialog title={`${s.name.split(' ')[0]} agreed to ${way.name}`} close={() => setOpen(false)}>
          <p>How did they say so? It stands in the file with your name.</p>
          <div className="choose">
            {(
              [
                ['phone', 'On the phone'],
                ['desk', 'At the desk'],
              ] as const
            ).map(([how, text]) => (
              <button key={how} onClick={async () => (await save(how)) && setOpen(false)}>
                {text}
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  )
}

/** Nobody sees a full number, and nobody needs to: what the student says on the phone is typed here, and the office tells whether it is the same. */
function ContactRow({ c, s }: { c: Contact; s: File }) {
  const [open, setOpen] = useState(false),
    [value, setValue] = useState(''),
    [other, setOther] = useState(false),
    first = s.name.split(' ')[0],
    phone = c.kind === 'phone'
  const close = () => {
    setOpen(false)
    setValue('')
    setOther(false)
  }
  const compare = async () => {
    try {
      const { same } = await post(`/api/students/${s.id}/compare`, { contact: c.id, value })
      if (!same) return setOther(true)
      close()
      tell('Yes, it is the same one')
    } catch (e) {
      tell((e as Error).message, 'bad')
    }
  }
  const keep = async (instead: boolean) => {
    if (
      await act(
        () =>
          post(`/api/students/${s.id}/newcontact`, {
            kind: c.kind,
            whose: c.whose,
            value,
            ...(instead ? { instead: c.id } : {}),
          }),
        instead ? 'Replaced' : 'Added',
      )
    )
      close()
  }
  return (
    <li className={c.wrong ? 'wrong' : ''}>
      <Icon name={phone ? 'call' : c.kind === 'email' ? 'email' : 'webchat'} size={16} />
      <div>
        <p>{c.shown}</p>
        <small>{c.wrong ? 'Wrong number, not used' : c.whose === 'parent' ? 'Parent' : 'Student'}</small>
      </div>
      {c.kind !== 'chat' && (
        <button
          className="plain square"
          aria-label="Compare or change"
          title="Compare or change"
          onClick={() => setOpen(true)}
        >
          <Icon name="check" size={16} />
        </button>
      )}
      {open && (
        <Dialog title={phone ? 'Is this their number?' : 'Is this their address?'} close={close}>
          <p>{`Nobody can open the full ${phone ? 'number' : 'address'}, not even the manager. Ask ${c.whose === 'parent' ? 'the parent' : first} for it and type what you hear.`}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void compare()
            }}
          >
            <input
              autoFocus
              autoComplete="off"
              inputMode={phone ? 'tel' : 'email'}
              value={value}
              onChange={(e) => {
                setValue(e.target.value)
                setOther(false)
              }}
              aria-label={phone ? 'The number they say' : 'The address they say'}
            />
            {!other && (
              <button className="main" disabled={value.trim().length < 6}>
                Compare
              </button>
            )}
          </form>
          {other && (
            <>
              <p role="status">
                <b>This is a different one.</b> Is it new?
              </p>
              <div className="choose">
                <button onClick={() => void keep(true)}>Yes, use only the new one</button>
                {!c.wrong && <button onClick={() => void keep(false)}>Yes, keep both</button>}
              </div>
            </>
          )}
        </Dialog>
      )}
    </li>
  )
}
export { topicName }

const track = ['New', 'Contacted', 'Counselled', 'Applied', 'Documents', 'Offer', 'Enrolled']
/** How far this student has come, in one glance. The stage itself is changed at the top. */
function Track({ stage }: { stage: string }) {
  const at = track.indexOf(stage)
  if (at < 0) return null
  return (
    <section className="stagetrack">
      <h2>
        Stage <small>{stage}</small>
      </h2>
      <p className="steps7" aria-hidden="true">
        {track.map((x, i) => (
          <i key={x} className={i <= at ? 'done' : ''} />
        ))}
      </p>
      {at < track.length - 1 && <p className="nextstage">{`Next: ${track[at + 1]}`}</p>}
    </section>
  )
}
