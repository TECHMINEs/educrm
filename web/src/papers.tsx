import { useEffect, useRef, useState } from 'react'
import { get } from './door.ts'
import { Dialog, Icon, clockTime, dayOf, tell } from './bits.tsx'
import type { File } from './student.tsx'
import { reasons, type Reason } from '../../core/again.ts'

/** Draws the picture together with the code of this screen. The picture itself is never a file on this computer. */
function Picture({ student, photo }: { student: number; photo: number }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [ready, setReady] = useState(false)
  useEffect(() => {
    let on = true
    get<{ type: string; data: string; code: string }>(`/api/students/${student}/photos/${photo}`).then(
      async (p) => {
        const image = new Image()
        image.src = `data:${p.type};base64,${p.data.replaceAll('-', '+').replaceAll('_', '/')}`
        await image.decode()
        const c = canvas.current
        if (!on || !c) return
        const scale = Math.min(1, 1600 / Math.max(image.width, image.height)),
          g = c.getContext('2d')!
        c.width = image.width * scale
        c.height = image.height * scale
        g.drawImage(image, 0, 0, c.width, c.height)
        g.font = `600 ${Math.round(c.width / 22)}px monospace`
        g.fillStyle = 'rgba(23,33,28,.13)'
        g.rotate(-0.3)
        for (let y = 0; y < c.height * 1.6; y += c.width / 4)
          for (let x = -c.height; x < c.width * 1.2; x += c.width / 2.4) g.fillText(p.code, x, y)
        setReady(true)
      },
      (e) => tell((e as Error).message, 'bad'),
    )
    return () => {
      on = false
    }
  }, [student, photo])
  return (
    <canvas
      ref={canvas}
      className={`picture ${ready ? '' : 'wait'}`}
      role="img"
      aria-label="Photo from the student"
      onContextMenu={(e) => e.preventDefault()}
      draggable={false}
    />
  )
}
export function PhotoDialog({
  s,
  photo,
  close,
  accept,
  again,
}: {
  s: File
  photo: number
  close: () => void
  accept: (kind: string, photo: number) => Promise<boolean>
  again: (kind: string, reason: Reason, photo: number) => Promise<boolean>
}) {
  const p = s.photos.find((x) => x.id === photo),
    [kind, setKind] = useState(
      (s.papers.find((k) => k.newest === photo) ?? s.papers.find((k) => !k.done) ?? s.papers[0]!).kind,
    )
  return (
    <Dialog title={`Photo from ${s.name.split(' ')[0]}`} close={close} wide>
      <p className="hint">
        {p && `${dayOf(p.at)}, ${clockTime(p.at)}. `}This look is in the log. If it shows a phone number, it can’t be
        hidden in a picture.
      </p>
      <Picture student={s.id} photo={photo} />
      <div className="accept">
        <b>This is the</b>
        {s.papers.map((k) => (
          <button
            key={k.kind}
            aria-pressed={k.photo === photo}
            onClick={async () => {
              if (await accept(k.kind, photo)) close()
            }}
          >
            {k.kind}
          </button>
        ))}
      </div>
      <div className="accept unusable">
        <b>Not usable yet? Ask again for the</b>
        <select aria-label="Which document" value={kind} onChange={(e) => setKind(e.target.value)}>
          {s.papers.map((k) => (
            <option key={k.kind}>{k.kind}</option>
          ))}
        </select>
        {(Object.keys(reasons) as Reason[]).map((r) => (
          <button
            key={r}
            onClick={async () => {
              if (await again(kind, r, photo)) close()
            }}
          >
            {reasons[r].name}
          </button>
        ))}
      </div>
    </Dialog>
  )
}
export function Papers({
  s,
  set,
  open,
  ask,
}: {
  s: File
  set: (kind: string, done: boolean, seen: number | null) => void
  open: (photo: number) => void
  ask: (text: string) => void
}) {
  const missing = s.papers.filter((p) => !p.done),
    list = missing.map((p) => p.kind)
  const words = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]
  return (
    <section className="papers">
      <h2>
        Documents <small>{`${s.papers.length - missing.length} of ${s.papers.length}`}</small>
      </h2>
      {s.papers.length > 0 && (
        <div className="paper-count" aria-hidden="true">
          {s.papers.map((p) => (
            <i key={p.kind} data-received={p.done || undefined} />
          ))}
        </div>
      )}
      <ul>
        {s.papers.map((p) => (
          <li key={p.kind}>
            <label className="tick">
              <input type="checkbox" checked={p.done} onChange={(e) => set(p.kind, e.target.checked, p.newest)} />
              <span>
                {p.kind}
                {p.needsReview && <small className="look">A newer photo came in, please check</small>}
                {p.state === 'review' && <small className="look">Received, please check</small>}
                {p.state === 'again' && <small>{`Asked again: ${reasons[p.reason as Reason].name}`}</small>}
              </span>
            </label>
            {p.photo && (
              <button
                className="plain square"
                aria-label={`See the ${p.kind}`}
                title="See the photo"
                onClick={() => open(p.needsReview ? p.newest! : p.photo!)}
              >
                <Icon name="eye" size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {missing.length > 0 && s.stage !== 'Closed' && (
        <button
          className="small"
          onClick={() =>
            ask(
              `Hi ${s.name.split(' ')[0]}, we still need your ${words}. A clear photo sent here is enough for now. Please bring the originals when you join.`,
            )
          }
        >
          Ask for what is missing
        </button>
      )}
    </section>
  )
}

/** Plays from memory. Like every look at a photo, listening is in the log. */
export function Voice({ student, file, label = 'Voice message' }: { student: number; file: number; label?: string }) {
  const [source, setSource] = useState('')
  const load = async () => {
    try {
      const f = await get<{ type: string; data: string }>(`/api/students/${student}/photos/${file}`)
      setSource(`data:${f.type};base64,${f.data.replaceAll('-', '+').replaceAll('_', '/')}`)
    } catch (e) {
      tell((e as Error).message, 'bad')
    }
  }
  if (!source)
    return (
      <button className="photo" onClick={() => void load()}>
        <Icon name="voice" />
        {label}
        <span>{label === 'Call recording' ? 'Play (logged)' : 'Listen'}</span>
      </button>
    )
  return (
    <audio
      className="voice"
      src={source}
      autoPlay
      controls
      controlsList="nodownload noplaybackrate"
      onContextMenu={(e) => e.preventDefault()}
    />
  )
}
