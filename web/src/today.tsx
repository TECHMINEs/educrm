import { useEffect, useState } from 'react'
import { go, type Me } from './app.tsx'
import { Empty, Icon, Loading, Waiting, channelName, clockTime, dayOf, some, topicName, useOffice, type Brief } from './bits.tsx'
import { Student } from './student.tsx'

type Queue = { waiting: Brief[]; waitingCount: number; due: Brief[]; dueCount: number; open: number; enrolled: number }
export const about = (s: Brief) => [s.course, s.city].filter(Boolean).join(', ') || s.ref

/** The counsellor's whole day: who waits longest is on top, and after each answer the next one is a click away. */
export function Today({ me, id, openWalkIn }: { me: Me; id: string; openWalkIn: () => void }) {
  const { data, problem } = useOffice<Queue>('/api/queue')
  const [chosen, setChosen] = useState<number | null>(Number(id) || null)
  useEffect(() => { if (id) setChosen(Number(id)) }, [id])
  useEffect(() => { if (data && !chosen) { const s = data.waiting.find((x) => !x.needsParent) ?? data.waiting[0] ?? data.due[0]; if (s && innerWidth > 900) setChosen(s.id) } }, [data, chosen])
  if (!data) return <Loading problem={problem} />
  const next = data.waiting.find((s) => s.id !== chosen && !s.needsParent) ?? data.due.find((s) => s.id !== chosen)
  const open = (n: number | null) => { setChosen(n); go(n ? `today/${n}` : 'today') }
  const row = (s: Brief, due?: boolean) => <li key={s.id}><button aria-current={s.id === chosen} onClick={() => open(s.id)}>
    <span className="chan"><Icon name={s.lastChannel ?? 'office'} /></span>
    <span className="who2"><b>{s.name}</b><small>{about(s)}</small><small className="topic">{due ? s.nextStep : s.needsParent ? 'A parent has to agree first' : s.lastChannel === 'call' ? 'Missed call' : s.topic ? `${channelName[s.lastChannel ?? 'office']}: ${topicName[s.topic] ?? s.topic}` : channelName[s.lastChannel ?? 'office']}</small></span>
    {due ? <span className="due">{dayOf(s.nextAt!) === 'Today' ? clockTime(s.nextAt!) : dayOf(s.nextAt!)}</span> : <Waiting since={s.waitingSince!} />}
  </button></li>
  return <div className={`today ${chosen ? 'chosen' : ''}`}>
    <section className="queue" aria-label="Students waiting">
      <header><h1>{data.waitingCount ? `${some(data.waitingCount, 'student')} waiting` : 'Nobody is waiting'}</h1><button className="main" onClick={openWalkIn}><Icon name="plus" />Walk-in</button></header>
      {data.waiting.length ? <ul>{data.waiting.map((s) => row(s))}</ul> : <Empty>Everyone has an answer. Good work.</Empty>}
      {data.waitingCount > data.waiting.length && <p className="more">{some(data.waitingCount - data.waiting.length, 'more student')} after these.</p>}
      {data.due.length > 0 && <><h2>Planned for today <small>{data.dueCount}</small></h2><ul>{data.due.map((s) => row(s, true))}</ul></>}
    </section>
    {chosen ? <Student key={chosen} me={me} id={chosen} next={next} openNext={next ? () => open(next.id) : undefined} back={() => open(null)} /> : <section className="student nobody"><Empty>Choose a student on the left.</Empty></section>}
  </div>
}
