import { Icon } from './bits.tsx'

/** Somebody of the office, by the first letters of the name. A real office has no portraits, and nobody should have to upload one. */
export const Desk = ({ name, id, size = 36, away }: { name: string; id: number; size?: number; away?: boolean }) => (
  <span className={`deskof ${away ? 'away' : ''}`}>
    <Letters name={name} id={id} size={size} />
  </span>
)
/** A portrait of the training office, where nobody is real. The same person looks the same at the desk, in the team and beside a name. The portraits come from the model in tools/scene. */
export const Face = ({ id, size = 36, away }: { id: number; size?: number; away?: boolean }) => (
  <span
    className={`face ${away ? 'away' : ''}`}
    aria-hidden="true"
    style={{
      width: size,
      height: size,
      backgroundPosition: `${(id % 5) * 25}% ${(Math.floor((id % 20) / 5) * 100) / 3}%`,
    }}
  />
)

const hues = [155, 32, 225, 350, 275, 195]
/** A student has no picture here, so the first letters stand on coloured paper, with the channel of the last message. */
export function Letters({
  name,
  id,
  size = 36,
  channel,
}: {
  name: string
  id: number
  size?: number
  channel?: string | null
}) {
  const letters = name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .map((w) => w[0]!)
  return (
    <span
      className="letters"
      translate="no"
      aria-hidden="true"
      style={
        { '--h': hues[id % 6], width: size, height: size, fontSize: Math.round(size * 0.37) } as React.CSSProperties
      }
    >
      {((letters[0] ?? '?') + (letters.length > 1 ? letters.at(-1) : '')).toUpperCase()}
      {channel && (
        <i>
          <Icon name={channel} size={12} />
        </i>
      )}
    </span>
  )
}
