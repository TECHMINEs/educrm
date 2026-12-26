import { useState } from 'react'
import { standingSteps, type Standing } from '../../core/standing.ts'

/** This part also runs on the student's page on the internet, so it uses nothing of the office's own screens. */
const india = (at: number, how: Intl.DateTimeFormatOptions) =>
    new Date(at).toLocaleString(document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata',
      ...how,
    }),
  moment = (at: number) =>
    `${india(at, { weekday: 'long', day: 'numeric', month: 'short' })}, ${india(at, { hour: 'numeric', minute: '2-digit' })}`

/** Where a student stands, on their own page: five steps, the appointment, and a button for each missing document. */
export function StandingCard({
  s,
  at,
  send,
}: {
  s: Standing
  /** When the office sent this. */
  at?: number
  send: (kind: string, file: File) => Promise<void>
}) {
  const [busy, setBusy] = useState(''),
    [sent, setSent] = useState<string[]>([]),
    [problem, setProblem] = useState('')
  const missing = s.papers.filter((p) => !p.done),
    wanted = s.step >= 1 && s.step <= 2
  if (s.ended)
    return (
      <section className="standing" aria-label="Where you stand">
        <p>The office has closed this enquiry. If you still have a question, just write here.</p>
      </section>
    )
  return (
    <section className="standing" aria-label="Where you stand">
      <ol>
        {standingSteps.map((x, i) => (
          <li
            key={x}
            className={i < s.step ? 'done' : i === s.step ? 'now' : ''}
            aria-current={i === s.step ? 'step' : undefined}
          >
            {x}
          </li>
        ))}
      </ol>
      {s.appointment && (
        <p className="appointment">
          <span>{s.appointment.what === 'call' ? 'We will call you' : 'We expect you on the campus'}</span>{' '}
          <b translate="no">{moment(s.appointment.at)}</b>
        </p>
      )}
      {wanted && (
        <>
          <p>
            {missing.length
              ? `${s.papers.length - missing.length} of ${s.papers.length} documents are in order.`
              : 'All documents are in order.'}
          </p>
          {missing.length > 0 && (
            <ul>
              {missing.map((p) => (
                <li key={p.kind}>
                  <span>{p.kind}</span>
                  {sent.includes(p.kind) ? (
                    <em>Sent. We check it</em>
                  ) : (
                    <label className="small">
                      {busy === p.kind ? 'Sending…' : 'Send a photo'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={Boolean(busy)}
                        aria-label={p.kind}
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          if (!file) return
                          setBusy(p.kind)
                          setProblem('')
                          try {
                            await send(p.kind, file)
                            setSent((x) => [...x, p.kind])
                          } catch (x) {
                            setProblem((x as Error).message)
                          }
                          setBusy('')
                        }}
                      />
                    </label>
                  )}
                </li>
              ))}
            </ul>
          )}
          {missing.length > 0 && <small>Locked in this browser. Nobody on the way can open it, only our office.</small>}
        </>
      )}
      {problem && <p className="problem">{problem}</p>}
      {at && <small translate="no">{moment(at)}</small>}
    </section>
  )
}

/** Small enough to travel, large enough to read: 1,600 points on the longer side. Place and camera are left out with the original. */
export async function small(file: File): Promise<Uint8Array> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error('This picture can’t be opened. Please take a photo.')
  })
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height)),
    canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  for (const quality of [0.82, 0.65, 0.45]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality))
    if (blob && blob.size < 700_000) return new Uint8Array(await blob.arrayBuffer())
  }
  throw new Error('This picture is too large. Please take a photo from a little further away.')
}
