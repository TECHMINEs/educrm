import { useState } from 'react'
import type { File } from './student.tsx'
import type { Me } from './app.tsx'
import { get, post } from './door.ts'
import { Icon, useBusy, useCallNote } from './bits.tsx'
import { nearLine, useCall, type Line, type Note } from './call.ts'

/** Through the office server and the letterbox, to a student anywhere. */
function farLine(student: number, event: number): Line {
  let on = true,
    from = 0
  return {
    say: (note) => {
      void post(`/api/students/${student}/greet`, { event, note }).catch(() => {})
    },
    close: () => {
      on = false
    },
    hear: (f) => {
      const ask = async () => {
        if (!on) return
        try {
          const r = await get<{ notes: Note[] }>(`/api/students/${student}/greet/${event}?from=${from}`)
          from += r.notes.length
          r.notes.forEach(f)
        } catch {
          /* asked again below */
        }
        setTimeout(ask, 1000)
      }
      void ask()
    },
  }
}
export function VideoCall({
  me,
  s,
  talk,
  done,
}: {
  me: Me
  s: File
  talk: { event: number; from: number }
  done: (outcome: string, note: string) => void
}) {
  useBusy(talk.from)
  const { mine, theirs, state } = useCall('office', () =>
      me.outside ? farLine(s.id, talk.event) : nearLine(String(talk.event)),
    ),
    [note, setNote] = useCallNote(talk.event),
    first = s.name.split(' ')[0]
  return (
    <div className="composer talking">
      <div className="screens">
        <video ref={theirs} autoPlay playsInline />
        <video ref={mine} autoPlay playsInline muted className="me" />
        {state !== 'on' && (
          <p>
            {state === 'blocked'
              ? 'This browser has no camera, or it was not allowed.'
              : state === 'over'
                ? `${first} has left the call.`
                : `Waiting for ${first} to join.${me.practice && !me.outside ? ' Press “Be the student” above, then join from the phone.' : ''}`}
          </p>
        )}
      </div>
      <textarea
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What did you talk about?"
        aria-label="Note about the video call"
      />
      <div className="outcomes">
        {['Talked', 'No answer', 'Call back later'].map((o) => (
          <button key={o} className={o === 'Talked' ? 'main' : ''} onClick={() => done(o, note)}>
            {o}
          </button>
        ))}
      </div>
    </div>
  )
}
export function StudentVideo({ line }: { line: number }) {
  const [joined, setJoined] = useState(false),
    { mine, theirs, state } = useCall('student', joined ? () => nearLine(String(line)) : null)
  if (!joined)
    return (
      <div className="phonewrite">
        <button className="marigold" onClick={() => setJoined(true)}>
          <Icon name="video" />
          Join the video call
        </button>
      </div>
    )
  return (
    <div className="screens small">
      <video ref={theirs} autoPlay playsInline muted />
      <video ref={mine} autoPlay playsInline muted className="me" />
      {state !== 'on' && (
        <p>
          {state === 'blocked' ? 'No camera, or not allowed.' : state === 'over' ? 'The call is over.' : 'Connecting…'}
        </p>
      )}
    </div>
  )
}
