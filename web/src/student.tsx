import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import type { Channel } from '../../core/types.ts'
import type { Short } from '../../core/short.ts'
import type { Me } from './app.tsx'
import { get, post, type Stopped } from './door.ts'
import {
  Dialog,
  Icon,
  Loading,
  act,
  channelName,
  clockTime,
  dayIn,
  dayOf,
  howLong,
  refresh,
  tell,
  topicName,
  useOffice,
  type Brief,
  useBusy,
  useCallNote,
} from './bits.tsx'
import { drafts, mayResume } from './drafts.ts'
import { Face, Letters } from './people.tsx'
import { languages } from './walkin.tsx'
import { did } from './try.tsx'
import { Papers, PhotoDialog, Voice } from './papers.tsx'
import { CostOfAYear, type Priced } from './slip.tsx'
import type { Prices } from '../../core/estimate.ts'
import type { Question } from '../../core/questions.ts'
import { VideoCall } from './video.tsx'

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
  answers: { topic: string; name: string; text: string }[]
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
  suggestions: { topic: string; name: string; sure: number; text: string; other: string; hindi: boolean }[]
  photos: { id: number; eventId: number; at: number; voice: boolean }[]
  papers: {
    kind: string
    done: boolean
    state: 'done' | 'review' | 'again' | 'missing'
    reason: string | null
    photo: number | null
    newest: number | null
    by: string | null
  }[]
  questions: Question[]
  fees: Prices
  /** Two appointments of this counsellor at the same time, for example after a student changed hands. */
  clash: { at: number; free: number[] } | null
  family: { id: number; mine: boolean; name: string; with: string }[]
  twins: Brief[]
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
    proposed: { at: number; agreed: boolean; lapsed: boolean } | null
  } | null
  quiet: boolean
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
  const [talk, setTalk] = useState<{ event: number; video: boolean; room?: string; from: number } | null>(null)
  const [ask, setAsk] = useState<'' | 'close' | 'privacy' | 'move' | 'edit' | 'join' | 'parent'>(''),
    [side, setSide] = useState(false),
    [photo, setPhoto] = useState(0),
    [draft, setDraft] = useState<Drafted | null>(null),
    [asked, setBrief] = useState<boolean | null>(null),
    [all, setAll] = useState(false)
  // A call that was left open, by looking at another student or by a reload, comes back where it was.
  const left = s?.events.find(
    (e) => e.extra.open && e.direction === 'out' && e.person === me.person.name && Date.now() - e.at < 3 * 36e5,
  )
  useEffect(() => {
    if (left && !talk) setTalk({ event: left.id, video: left.kind === 'video', from: left.at })
  }, [left?.id])
  // Somebody else took over while this file was open. What was begun here is shown once more, so that it isn't lost.
  const known = useRef('')
  if (s) known.current = s.name
  const lost = useRef('')
  // Shown this once, then gone: whoever has lost a file keeps nothing of it.
  if (!s && gone && (drafts.message(id) || drafts.note(id))) {
    lost.current = [drafts.message(id)?.text, drafts.note(id)].filter(Boolean).join('\n')
    drafts.forget(id)
  }
  if (!s && gone && known.current)
    return (
      <section className="student handed">
        <h2>
          <span translate="no">{known.current}</span> <span>is with someone else now</span>
        </h2>
        <p>The file was given away while you had it open. Whoever has it now sees everything that was said.</p>
        {lost.current && (
          <>
            <p>You had begun to write:</p>
            <blockquote translate="no">{lost.current}</blockquote>
          </>
        )}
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
    }, 'Kept free for a day. Now send the question')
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
          <b>{`Two appointments at ${clockTime(s.clash.at)}, ${dayOf(s.clash.at)}.`}</b>{' '}
          <span>{`${first} still counts on this one. Ask for another time, or give one of them to a colleague.`}</span>
        </p>
        <Slots day={s.clash.at} times={s.clash.free} pick={(at) => void suggestTime(0, at)} />
      </div>
    ),
    s.offer?.proposed && !talk && (
      <div className={`notice ${s.offer.proposed.agreed ? '' : 'quietly'}`}>
        <p>
          <b>{`${dayOf(s.offer.proposed.at)}, ${clockTime(s.offer.proposed.at)}?`}</b>{' '}
          <span>
            {s.offer.busy
              ? 'Somebody else has this time now. Please choose another.'
              : s.offer.proposed.agreed
                ? `${first} said yes.`
                : s.offer.proposed.lapsed
                  ? 'No answer for a day, so others can have this time again.'
                  : `Kept free for ${first} for a day. Not agreed yet.`}
          </span>
        </p>
        {!s.offer.busy && (
          <button
            className={s.offer.proposed.agreed ? 'main' : ''}
            onClick={() => {
              did('hour')
              void act1(
                'plan',
                { event: s.offer!.event, take: true, agreed: true },
                'It is in your plan. You will be reminded',
              )
            }}
          >
            {s.offer.proposed.agreed ? 'Plan it' : 'They said yes'}
          </button>
        )}
        <Slots day={s.offer.proposed.at} times={s.offer.free} pick={(at) => void suggestTime(s.offer!.event, at)} />
        <button onClick={() => void act1('plan', { event: s.offer!.event, take: false })}>Not needed</button>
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
    !s.ageKnown && s.stage !== 'Closed' && (
      <div className="notice quietly age">
        <p>
          <b>{`Is ${first} 18 or older?`}</b>{' '}
          <span>
            {s.ageAsked
              ? `Asked on ${s.ageAsked.channel} at ${clockTime(s.ageAsked.at)}. A clear answer there is noted by itself.`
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
          <span>{`It goes out ${dayIn(promised.goesAt!)} at ${clockTime(promised.goesAt!)}, unless you take it back.`}</span>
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
  // Somebody who gets a student from a colleague sees the case in short at once.
  const brief = asked ?? Boolean(s.newHere)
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
            {[s.course, s.city, s.language].filter(Boolean).join(', ')} <span className="ref">{s.ref}</span>{' '}
            <button className="link" onClick={() => setAsk('edit')}>
              Edit details
            </button>
          </p>
        </div>
        <div className="acts">
          {s.stage !== 'Closed' && (
            <Stages
              me={me}
              s={s}
              move={(stage) =>
                stage === 'Closed'
                  ? setAsk('close')
                  : void act1('stage', { stage }, `${s.name.split(' ')[0]} is now in ${stage}`)
              }
            />
          )}
          {s.short && s.short.messages > 3 && (
            <button
              className="square"
              aria-label="In short"
              aria-pressed={brief}
              title="In short: what this student asked and what is still open"
              onClick={() => setBrief(!brief)}
            >
              <Icon name="note" />
            </button>
          )}
          <button
            className="square"
            aria-label="Call"
            disabled={!way('call').ok || Boolean(talk)}
            title={way('call').why || 'Call. The office number rings you, then the student'}
            onClick={() => void call(false)}
          >
            <Icon name="call" />
          </button>
          <button
            className="square"
            aria-label="Video"
            disabled={!way('video').ok || Boolean(talk)}
            title={way('video').why || 'Video call'}
            onClick={() => void call(true)}
          >
            <Icon name="video" />
          </button>
          <button className="onlymedium" aria-pressed={side} onClick={() => setSide(!side)}>
            File
          </button>
        </div>
        {s.stage !== 'Closed' && (
          <i
            className="road"
            aria-hidden="true"
            style={{ '--p': (me.stages.indexOf(s.stage) + 1) / (me.stages.length - 1) } as React.CSSProperties}
          />
        )}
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
          {s.short && s.short.messages > 3 && brief && <InShort s={s} short={s.short} close={() => setBrief(false)} />}
          <Timeline
            s={s}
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
                done={async (outcome, note) => {
                  if (
                    await act1(
                      'endcall',
                      {
                        event: talk.event,
                        outcome,
                        note,
                        seconds: outcome === 'Talked' ? (Date.now() - talk.from) / 1000 : 0,
                      },
                      'Call saved',
                    )
                  )
                    setTalk(null)
                }}
              />
            )
          ) : (
            <Composer
              draft={draft}
              key={s.events.filter((e) => e.direction === 'in').at(-1)?.id ?? 0}
              s={s}
              send={async (channel, text, to, sheet, at, more) => {
                try {
                  await post(`/api/students/${id}/send`, { channel, text, to, sheet, at, ...more })
                  did('answer')
                  refresh()
                  return true
                } catch (e) {
                  if ((e as Stopped).code === 'private') did('poach')
                  tell((e as Error).message, 'bad')
                  return false
                }
              }}
              note={(text) => act1('note', { text }, 'Note saved')}
              next={next}
              openNext={openNext}
            />
          )}
        </div>
        <aside className="file">
          <NextStep s={s} save={(step, at, kind) => act1('next', { step, at, kind }, 'Next step saved')} />
          <Papers
            s={s}
            open={setPhoto}
            set={(kind, done, seen) => void act1('paper', { kind, done, seen })}
            ask={(text) => {
              setSide(false)
              setDraft({ text, n: Date.now() })
            }}
          />
          <section>
            <h2>Contact</h2>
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
        </aside>
      </div>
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
  other: Brief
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
                <Face id={p.id} away={!p.present} />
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

function Timeline({
  s,
  save,
  see,
  takeBack,
  moveTo,
}: {
  s: File
  moveTo: (event: number, to: number) => void
  see: (photo: number) => void
  takeBack: (event: number) => void
  save: (found: number, whose: 'student' | 'parent') => void
}) {
  const list = useRef<HTMLOListElement>(null),
    atEnd = useRef(true),
    last = s.events.at(-1)?.id
  const down = () => {
    const l = list.current
    if (l) l.scrollTop = l.scrollHeight
    // On a low screen the timeline doesn't scroll by itself: it scrolls together with the rest of the middle.
    const middle = l?.closest('.middle')
    if (middle) middle.scrollTop = middle.scrollHeight
  }
  useEffect(() => {
    atEnd.current = true
    down()
  }, [last])
  // The answer box below grows and shrinks. The newest message stays in view, unless the reader has scrolled up.
  useEffect(() => {
    const watch = new ResizeObserver(() => {
      if (atEnd.current) down()
    })
    watch.observe(list.current!)
    return () => watch.disconnect()
  }, [])
  let day = '',
    before: File['events'][number] | null = null
  return (
    <ol
      ref={list}
      className="timeline"
      aria-label="Everything so far"
      tabIndex={0}
      onScroll={(e) => {
        const l = e.currentTarget
        atEnd.current = l.scrollHeight - l.scrollTop - l.clientHeight < 40
      }}
    >
      {s.events.map((e) => {
        const d = dayOf(e.at),
          newDay = d !== day
        day = d
        const found = s.found.filter((f) => f.event_id === e.id)
        // Several messages in a row from the same person need only one name.
        const same =
          !newDay &&
          before?.direction === e.direction &&
          before.channel === e.channel &&
          before.person === e.person &&
          before.kind === e.kind &&
          Boolean(before.extra.parent) === Boolean(e.extra.parent) &&
          e.at - before.at < 10 * 6e4
        before = e
        const who = e.direction === 'in' ? (e.extra.parent ? 'Parent' : s.name.split(' ')[0]) : e.person
        return (
          <li key={e.id} className={`${e.direction} ${e.kind}`}>
            {newDay && <p className="day">{d}</p>}
            {e.direction === 'office' && e.kind !== 'note' ? (
              <p className="line">
                <i>{e.text}</i>
                {e.person && <span>, {e.person}</span>}
                <time>{clockTime(e.at)}</time>
              </p>
            ) : (
              <div className="card">
                {!same && (
                  <p className="by">
                    <Icon name={e.kind === 'note' ? 'note' : e.channel} size={14} />
                    <b translate="no">{who ?? 'EduCRM'}</b>
                    <span>
                      {e.kind === 'note' ? 'Note, only for the office' : channelName[e.channel]}
                      {e.extra.parent && e.direction === 'out' ? ', to a parent' : ''}
                      {e.extra.auto !== undefined && <i className="auto">, by itself, the office was closed</i>}
                    </span>
                    <time>{clockTime(e.at)}</time>
                  </p>
                )}
                {(e.kind === 'call' || e.kind === 'video') && (
                  <p className="talk">
                    {e.extra.open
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
                              .join(', ')}
                  </p>
                )}
                {e.text && (
                  <>
                    <p className="text">
                      <Marked text={e.text} />
                    </p>
                    <InEnglish text={e.text} />
                  </>
                )}
                {s.photos
                  .filter((p) => p.eventId === e.id)
                  .map((p) => {
                    if (p.voice) return <Voice key={p.id} student={s.id} file={p.id} />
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
                {e.status === 'retry' && <p className="pending">Not delivered yet. It is tried again by itself.</p>}
                {e.direction === 'out' && ['delivered', 'read'].includes(e.status) && (
                  <p className="arrived">{e.status === 'read' ? 'Read' : 'Delivered'}</p>
                )}
                {e.status === 'failed' && (
                  <p className="problem">
                    Not delivered, after several tries.{' '}
                    {e.kind === 'call' ? 'Please call again.' : 'Please write on another channel.'}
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
                  <p className="pending">{`Somebody typed a contact of ${s.name.split(' ')[0]}. It may be someone else.`}</p>
                )}
              </div>
            )}
          </li>
        )
      })}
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
const Marked = ({ text }: { text: string }) => (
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

const tomorrowAtTen = () => {
  const india = 5.5 * 36e5
  return Math.floor((Date.now() + india) / 864e5) * 864e5 - india + 864e5 + 10 * 36e5
}
/** Put into the box by something else on this page. A message that was taken back brings its receiver, its way and its file with it. */
type Drafted = {
  text: string
  n: number
  back?: { channel: Channel; to: 'student' | 'parent'; sheet: number; estimate?: Priced }
}
/** Brings one message into view and marks it for a moment. */
function showMessage(event: number) {
  const l = document.querySelector<HTMLElement>(`[data-event="${event}"]`)
  l?.scrollIntoView({ block: 'center' })
  l?.classList.remove('here')
  requestAnimationFrame(() => l?.classList.add('here'))
}
/** Whoever answers with the keyboard finds the next student's box ready to write in. */
let byKeys = false
addEventListener('pointerdown', () => (byKeys = false))
function Composer({
  draft,
  s,
  send,
  note,
  next,
  openNext,
}: {
  draft: Drafted | null
  s: File
  send: (c: Channel, t: string, to: 'student' | 'parent', sheet: number, at: number, more: object) => Promise<boolean>
  note: (t: string) => Promise<boolean>
  next?: Brief
  openNext?: () => void
}) {
  const lastIn = s.events.filter((e) => e.direction === 'in').at(-1)
  const [kept] = useState(() => drafts.message(s.id)),
    fits = !kept || mayResume(kept, s.ways, s.parentWays)
  // Whoever wrote last gets the answer, unless the counsellor chooses otherwise or had begun to write to somebody.
  const [to, setTo] = useState<'student' | 'parent'>(kept ? kept.to : lastIn?.extra.parent ? 'parent' : 'student')
  const usable = to === 'parent' ? s.parentWays : s.ways.filter((w) => !['call', 'video'].includes(w.channel)),
    first = s.name.split(' ')[0]
  const start = usable.find((w) => w.ok && w.channel === lastIn?.channel) ?? usable.find((w) => w.ok)
  const [channel, choose] = useState<Channel | 'note'>(
      drafts.wasNote(s.id) ? 'note' : kept ? kept.channel : (start?.channel ?? 'note'),
    ),
    [message, setMessage] = useState(kept?.text ?? ''),
    [remark, setRemark] = useState(drafts.note(s.id)),
    [idea, setIdea] = useState(0),
    [busy, setBusy] = useState(false),
    [sheet, setSheet] = useState(kept?.sheet ?? 0),
    /** The moment it goes out, not the word "tomorrow": what was begun last night means the same this morning. */
    [later, setLater] = useState(kept?.later ?? 0),
    [paused, setPaused] = useState(!fits),
    [priced, setPriced] = useState<Priced | null>(kept?.priced ?? null),
    [costs, setCosts] = useState(false),
    /** What the office took this reply for, and what the counsellor says instead. */
    [heard, setHeard] = useState<{ text: string; ids: number[] } | null>(null),
    [mine, setMine] = useState<Record<string, boolean>>({})
  // Several questions are followed one by one. A single one is answered by any reply, as quickly as ever.
  const groups = [...new Set(s.questions.map((q) => q.topic))].map((topic) => ({
      topic,
      name: s.questions.find((q) => q.topic === topic)!.name,
      list: s.questions.filter((q) => q.topic === topic),
    })),
    several = groups.length > 1
  const isNote = channel === 'note',
    text = isNote ? remark : message,
    setText = isNote ? setRemark : setMessage
  const setChannel = (c: Channel | 'note') => {
    choose(c)
    drafts.showNote(s.id, c === 'note')
    if (c !== 'note') setPaused(false)
  }
  useEffect(() => {
    drafts.keepNote(s.id, remark)
  }, [remark])
  const wayOf = useRef<Channel | null>(kept?.channel ?? null)
  if (channel !== 'note') wayOf.current = channel
  useEffect(() => {
    if (wayOf.current) drafts.keepMessage(s.id, { text: message, to, channel: wayOf.current, sheet, later, priced })
  }, [message, to, channel, sheet, later, priced])
  // While somebody writes, the office says which questions the words are about. It is only ever a proposal.
  useEffect(() => {
    if (!several || isNote || !message.trim()) return setHeard(null)
    const t = setTimeout(() => {
      void post<{ covers: number[] }>(`/api/students/${s.id}/covers`, { text: message }).then(
        (r) => setHeard({ text: message, ids: r.covers }),
        () => {},
      )
    }, 250)
    return () => clearTimeout(t)
  }, [message, isNote, s.questions.length])
  const covered = (topic: string) =>
    mine[topic] ?? groups.find((g) => g.topic === topic)!.list.some((q) => heard?.ids.includes(q.id))
  // The way can close while somebody writes: a STOP, a wrong number, a parent who has to agree first.
  useEffect(() => {
    if (!isNote && (message || sheet) && !usable.find((w) => w.channel === channel)?.ok) setPaused(true)
  }, [s])
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (draft) {
      setMessage(draft.text)
      if (draft.back) {
        setTo(draft.back.to)
        setChannel(draft.back.channel)
        setSheet(draft.back.sheet)
        setPriced(draft.back.estimate ?? null)
        setLater(0)
      } else {
        // Free words can't go by SMS where only registered texts arrive.
        const free = usable.find((w) => w.ok && !(w.channel === 'sms' && s.smsTexts))
        if (free && (isNote || (channel === 'sms' && s.smsTexts)))
          setChannel(start && start.channel !== 'sms' ? start.channel : free.channel)
      }
      box.current?.focus()
    }
  }, [draft?.n])
  const choosePerson = (who: 'student' | 'parent') => {
    setTo(who)
    setPaused(false)
    if (!isNote) {
      const ways = who === 'parent' ? s.parentWays : s.ways.filter((w) => !['call', 'video'].includes(w.channel))
      if (!ways.find((w) => w.channel === channel)?.ok) setChannel(ways.find((w) => w.ok)?.channel ?? 'note')
    }
  }
  // An SMS is one of the registered texts, so the words can be chosen but not changed.
  const fixed = channel === 'sms' ? s.smsTexts : null,
    choices = fixed ?? s.answers
  useEffect(() => {
    if (fixed && message && !paused && !fixed.some((t) => t.text === message)) setMessage('')
  }, [channel])
  // With several questions open, each has its place in the row, also when there is no approved answer for it.
  const ideas: { topic: string; name: string; text: string; other: string; hindi: boolean }[] = several
      ? [
          ...groups.map((g) => ({
            text: '',
            other: '',
            hindi: false,
            ...s.suggestions.find((x) => x.topic === g.topic),
            topic: g.topic,
            name: g.name,
          })),
          ...s.suggestions.filter((x) => !groups.some((g) => g.topic === x.topic)),
        ]
      : s.suggestions,
    at = Math.min(idea, Math.max(0, ideas.length - 1)),
    source = several ? groups.find((g) => g.topic === ideas[at]?.topic)?.list : undefined
  const way = usable.find((w) => w.channel === channel),
    suggestion = fixed
      ? (fixed.find((t) => t.topic && t.topic === ideas[at]?.topic) ??
        (several ? { topic: '', name: '', text: '' } : fixed[0]))
      : ideas[at]
  useEffect(() => {
    if (byKeys) box.current?.focus()
  }, [])
  // The office has every approved answer in both languages, so this is no machine translation.
  const spoken = !fixed && ideas[at]?.other ? ideas[at]! : null,
    [turned, setTurned] = useState(false),
    shown = turned && spoken ? spoken.other : (suggestion?.text ?? '')
  const answered = !s.waitingSince && s.events.filter((e) => e.direction !== 'office').at(-1)?.direction === 'out'
  const offers = !text && !paused && channel !== 'note' && Boolean(suggestion) && Boolean(s.waitingSince || s.quiet),
    onward = !text && !sheet && answered && Boolean(next && openNext)
  /** The next question that this reply doesn't answer yet, if there is an approved answer for it. */
  const more =
    several && !fixed
      ? ideas.find((x) => x.text && groups.some((g) => g.topic === x.topic) && !covered(x.topic))
      : undefined
  const settled = (question: number) => act(() => post(`/api/students/${s.id}/settled`, { question }), 'Settled')
  const take = () => {
    setText(shown)
    box.current?.focus()
  }
  /** One pair of keys for the whole list: it takes the answer, sends it, and opens the next student. */
  const step = () => (offers && !sheet && shown ? take() : onward ? openNext!() : void go())
  const go = async () => {
    if ((!text.trim() && (isNote || !sheet)) || busy || (paused && !isNote)) return
    // A time that has passed while the draft lay here is no time any more.
    if (!isNote && later && later < Date.now()) {
      setLater(0)
      tell('The time you had chosen has passed. Choose again when it should go.', 'bad')
      return
    }
    setBusy(true)
    if (channel === 'note') {
      if (await note(remark)) setRemark('')
    } else if (
      await send(channel, message, to, sheet, later, {
        // Until the office has read the last words, it decides by itself when the message arrives there.
        ...(several && (Object.keys(mine).length || heard?.text === message)
          ? { covers: groups.filter((g) => covered(g.topic)).flatMap((g) => g.list.map((q) => q.id)) }
          : {}),
        // A cost that was rewritten is no longer the office's figure.
        ...(priced && message.includes(priced.total.toLocaleString('en-IN')) ? { estimate: priced } : {}),
      })
    ) {
      if (several) did('several')
      setMine({})
      setHeard(null)
      setPriced(null)
      setIdea(0)
      setMessage('')
      setSheet(0)
      setLater(0)
      drafts.forget(s.id)
      drafts.keepNote(s.id, remark)
    }
    setBusy(false)
  }
  return (
    <div className="composer">
      {paused && !isNote && (
        <div className="notice pausedraft" role="alert">
          <p>
            <b>Draft paused. Confirm who should receive it.</b>{' '}
            <span>{`It was for ${to === 'parent' ? `${first}’s parent` : first} on ${channelName[channel as Channel]}${way?.why ? `: ${way.why}` : ''}.`}</span>
          </p>
          <button
            onClick={() => {
              setMessage('')
              setSheet(0)
              setLater(0)
              setChannel(start?.channel ?? 'note')
            }}
          >
            Throw it away
          </button>
        </div>
      )}
      {!text && answered && next && openNext && (
        <button className="main nextone" onClick={openNext}>
          {`Next: ${next.name}${next.waitingSince ? `, waiting ${howLong(Date.now() - next.waitingSince)}` : ''}`}
        </button>
      )}
      {costs && !isNote && !fixed && (
        <CostOfAYear
          fees={s.fees}
          course={s.course}
          room={s.questions.some((q) => q.topic === 'hostel') || s.topic === 'hostel'}
          hindi={s.language === 'Hindi'}
          first={first?.startsWith('New') ? '' : (first ?? '')}
          close={() => setCosts(false)}
          put={(t, p) => {
            setMessage((old) => (old.trim() ? `${old.trim()}\n\n${t.replace(/^[^,\n]{0,40}, /, '')}` : t))
            setPriced(p)
            setCosts(false)
            box.current?.focus()
          }}
        />
      )}
      {offers && !costs && suggestion && (
        <div className={`idea ${several ? 'several' : ''}`}>
          <p>
            <b className={several ? 'howmany' : undefined}>
              {several
                ? `${groups.length} questions open`
                : s.quiet
                  ? 'Gone quiet. Pick up the thread'
                  : 'Suggested answer'}
            </b>
            {ideas.length > 1 &&
              ideas.map((x, i) =>
                x.topic === 'again' ? null : fixed && !several && !fixed.some((t) => t.topic === x.topic) ? null : (
                  <button key={x.topic} className="chip" aria-pressed={i === at} onClick={() => setIdea(i)}>
                    {x.name}
                  </button>
                ),
              )}
            {spoken && (
              <button className="link" translate="no" onClick={() => setTurned(!turned)}>
                {spoken.hindi !== turned ? 'Show in English' : 'हिंदी में दिखाएँ'}
              </button>
            )}
          </p>
          {source && (
            <div className="sources">
              {source.map((q) => (
                <p key={q.id}>
                  <button className="link" title="Show it in the conversation" onClick={() => showMessage(q.event)}>
                    <q translate="no">{q.text}</q>
                  </button>{' '}
                  <small>
                    <i>{channelName[q.channel]}</i>, {clockTime(q.at)}
                  </small>{' '}
                  <button className="link quietlink" onClick={() => void settled(q.id)}>
                    Already answered
                  </button>
                </p>
              ))}
            </div>
          )}
          {shown ? (
            <p className="says" translate="no">
              {shown}
            </p>
          ) : (
            <p className="says">There is no approved answer for this. Please write it yourself.</p>
          )}
          <span className="does">
            {['fees', 'hostel', 'scholarship'].includes(suggestion.topic) && !fixed && !costs && (
              <button className="light" onClick={() => setCosts(true)}>
                Cost of a year
              </button>
            )}
            {shown && (
              <button className="light" onClick={take}>
                Insert reply
              </button>
            )}
          </span>
        </div>
      )}
      {several && !isNote && Boolean(message.trim()) && !paused && (
        <div className="covers" role="group" aria-label="This reply answers">
          <b>This reply answers</b>
          {groups.map((g) => (
            <button
              key={g.topic}
              className="chip"
              aria-pressed={covered(g.topic)}
              onClick={() => setMine((m) => ({ ...m, [g.topic]: !covered(g.topic) }))}
            >
              {covered(g.topic) && <Icon name="check" size={14} />}
              {g.name}
            </button>
          ))}
          {more && (
            <button
              className="link"
              onClick={() => {
                setMessage(
                  `${message.trim()}\n\n${more.text.replace(/^[^,]{0,40}, /, '').replace(/^./u, (x) => x.toUpperCase())}`,
                )
                setMine((m) => ({ ...m, [more.topic]: true }))
                box.current?.focus()
              }}
            >
              {`Add the answer to ${more.name}`}
            </button>
          )}
        </div>
      )}
      <div className={`write ${isNote ? 'isnote' : ''}`}>
        {sheet > 0 && !isNote && (
          <p className="attached">
            <Icon name="note" size={16} />
            <b translate="no">{s.sheets.find((f) => f.id === sheet)?.name}</b>
            <button className="link" onClick={() => setSheet(0)}>
              Remove
            </button>
          </p>
        )}
        <textarea
          ref={box}
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.repeat) return
            e.preventDefault()
            byKeys = true
            step()
          }}
          aria-label="Your message"
          readOnly={Boolean(fixed)}
          placeholder={
            channel === 'note'
              ? 'A note that only the office can read'
              : fixed
                ? fixed.length
                  ? 'Choose a registered SMS text'
                  : 'No SMS text is registered yet'
                : `Write to ${to === 'parent' ? `${first}’s parent` : first} on ${channelName[channel]}`
          }
        />
        <div className="below2">
          {s.parentWays.length > 0 && !isNote && (
            <select
              className="pull to"
              aria-label="To"
              value={to}
              onChange={(e) => choosePerson(e.target.value as 'student')}
            >
              <option value="student">{`To ${first}`}</option>
              <option value="parent">To the parent</option>
            </select>
          )}
          <select
            className="pull by2"
            aria-label="Send by"
            value={channel}
            onChange={(e) => setChannel(e.target.value as Channel | 'note')}
          >
            {usable.map((w) => (
              <option key={w.channel} value={w.channel} disabled={!w.ok}>
                {w.ok ? w.name : `${w.name}: ${w.why}`}
              </option>
            ))}
            <option value="note">Note for the office</option>
          </select>
          <small>
            {offers
              ? 'Ctrl and Enter takes this answer.'
              : onward
                ? 'Ctrl and Enter opens the next student.'
                : channel === 'note'
                  ? 'Numbers in notes are hidden too.'
                  : way?.price
                    ? `Costs about ${Math.round(way.price * 100)} paise to send. Ctrl and Enter sends.`
                    : 'Free to send. Ctrl and Enter sends.'}
          </small>
          {channel !== 'note' && choices.length > 0 && (
            <select
              className="pull"
              aria-label="Approved answers"
              value=""
              onChange={(e) => {
                if (e.target.value === 'cost') return setCosts(true)
                setText(choices[Number(e.target.value)]?.text ?? '')
                box.current?.focus()
              }}
            >
              <option value="" disabled>
                {fixed ? 'SMS texts' : 'Answers'}
              </option>
              {!fixed && <option value="cost">Cost of a year</option>}
              {choices.map((a, i) => (
                <option key={a.text} value={i}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
          {channel !== 'note' && (
            <select
              className={`pull ${later ? 'chosen' : ''}`}
              aria-label="Send when"
              value={later ? 'later' : ''}
              onChange={(e) => setLater(e.target.value === 'later' ? tomorrowAtTen() : 0)}
            >
              <option value="">Now</option>
              <option value="later">{later ? `${dayOf(later)}, ${clockTime(later)}` : 'Tomorrow, 10 AM'}</option>
            </select>
          )}
          {(channel === 'whatsapp' || channel === 'email') && s.sheets.length > 0 && (
            <select
              className="pull"
              aria-label="Send a file of the office"
              value=""
              onChange={(e) => setSheet(Number(e.target.value))}
            >
              <option value="" disabled>
                Files
              </option>
              {s.sheets.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}
          <button
            className="main"
            disabled={(!text.trim() && !(sheet && !isNote)) || busy || (paused && !isNote)}
            onClick={() => void go()}
          >
            {channel === 'note' ? 'Save note' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Talking({
  s,
  event,
  from,
  done,
}: {
  s: File
  event: number
  from: number
  done: (outcome: string, note: string) => void
}) {
  useBusy(from)
  const [note, setNote] = useCallNote(event),
    [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const sec = Math.floor((Date.now() - from) / 1000)
  return (
    <div className="composer talking">
      <p className="ring">
        <Icon name="call" />
        <b>{sec < 3 ? 'Your desk phone is ringing' : `Calling ${s.name.split(' ')[0]}`}</b>
        <time>
          {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}
        </time>
      </p>
      <p>Pick up your desk phone. The student sees only the office number, and you don’t see theirs.</p>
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
          <button key={o} className={o === 'Talked' ? 'main' : ''} onClick={() => done(o, note)}>
            {o}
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
  const still = short.asked.filter((a) => a.open),
    done = short.asked.filter((a) => !a.open)
  return (
    <section className="inshort" aria-label="In short">
      <header>
        <h2>In short</h2>
        <small>{`${short.messages} messages and calls since ${dayIn(short.since)}`}</small>
        <span className="ways">
          {short.channels.map((c) => (
            <Icon key={c} name={c} size={16} />
          ))}
        </span>
        <button className="plain square" aria-label="Close" onClick={close}>
          <Icon name="x" size={16} />
        </button>
      </header>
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
