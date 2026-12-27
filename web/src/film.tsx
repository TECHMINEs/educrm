import { useEffect, useRef, useState } from 'react'
import { Icon } from './bits.tsx'
import dayFilm from './scene/day.mp4'
import dayStill from './scene/day.webp'
import nightFilm from './scene/night.mp4'
import nightStill from './scene/night.webp'
import type { Light } from './scenery.tsx'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** The film is fetched once and kept as long as the page is open. A blob also plays where a server can't send parts of a file. */
const kept: Record<string, Promise<string>> = {}
const load = (address: string) =>
  (kept[address] ??= fetch(address)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
    .then((b) => URL.createObjectURL(new Blob([b], { type: 'video/mp4' }))))
/** One clock for the page: when the start page is drawn anew, the film goes on where it was. */
let began = 0
const length = 12

/**
 * The office of the first page. A message flies from its channel into the letterbox, is locked, passes the gate and the server and lands on one desk;
 * the answer flies back. A stranger's phone is turned away. The model it was filmed from is tools/scene/film/main.swift.
 */
export function OfficeFilm({ light }: { light: Light }) {
  const dark = light === 'night' || light === 'dusk',
    film = useRef<HTMLVideoElement>(null),
    [address, setAddress] = useState(''),
    [runs, setRuns] = useState(false),
    [held, setHeld] = useState(false)
  useEffect(() => {
    setAddress('')
    setRuns(false)
    if (calm()) return
    let here = true
    // First the page, then the film: the still picture is there from the beginning.
    const t = setTimeout(
      () =>
        void load(dark ? nightFilm : dayFilm).then(
          (a) => here && setAddress(a),
          () => {},
        ),
      150,
    )
    return () => {
      here = false
      clearTimeout(t)
    }
  }, [dark])
  useEffect(() => {
    const v = film.current
    if (!v || !address) return
    v.muted = true
    const start = () => {
      began ||= performance.now()
      v.currentTime = ((performance.now() - began) / 1000) % length
      v.play().then(
        () => setRuns(true),
        () => {},
      )
    }
    if (v.readyState >= 1) start()
    else v.addEventListener('loadedmetadata', start, { once: true })
    return () => v.removeEventListener('loadedmetadata', start)
  }, [address])
  return (
    <div className="officefilm">
      <img
        src={dark ? nightStill : dayStill}
        width="1600"
        height="1120"
        alt="Top-down view of an admissions office. Messages from seven channels arrive via an encrypted relay, pass the office gateway, and land on a counsellor’s desk."
      />
      {address && (
        <video ref={film} src={address} data-runs={runs || undefined} loop muted playsInline aria-hidden="true" />
      )}
      {runs && (
        <button
          className="hold"
          aria-label={held ? 'Let the picture move' : 'Hold the picture still'}
          title={held ? 'Let the picture move' : 'Hold the picture still'}
          onClick={() => {
            if (held) void film.current?.play()
            else film.current?.pause()
            setHeld(!held)
          }}
        >
          <Icon name={held ? 'play' : 'hold'} size={16} />
        </button>
      )}
    </div>
  )
}
/** The story of one student has a place of its own: on the scene in which it happens, with the button that every film has. */
export function StoryButton({ go, soon }: { go: () => void; soon?: string }) {
  return (
    <button className="playstory" onClick={go}>
      <i aria-hidden="true">
        <Icon name="play" size={22} />
      </i>
      <span>
        <b>Follow one student</b>
        <small>{soon ?? 'One-minute interactive walkthrough'}</small>
      </span>
    </button>
  )
}
