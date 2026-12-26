import { Icon } from './bits.tsx'

const skins = ['#8d5a3b', '#b07a52', '#74472a', '#c08a62'],
  clothes = ['#2f6f58', '#a9523b', '#44548a', '#7c5677', '#4d7f92']
/** Somebody of the office, drawn. The same person looks the same at the desk, in the team and beside a name. */
export function Bust({ id, x, y }: { id: number; x: number; y: number }) {
  const skin = skins[id % 4]!,
    cloth = clothes[(id * 3) % 5]!,
    long = id % 2 === 1
  return (
    <g>
      {long && <path d={`M${x - 15} ${y - 2}q-4 22 0 31h30q4 -9 0 -31z`} fill="#241812" />}
      <path d={`M${x - 26} ${y + 47}v-8q1 -15 16 -18h20q15 3 16 18v8z`} fill={cloth} />
      <path d={`M${x - 26} ${y + 47}v-8q1 -13 12 -17q-4 10 -3 25z`} fill="#000" opacity=".13" />
      <path d={`M${x - 5.5} ${y + 10}h11v11q-5.5 7 -11 0z`} fill={skin} />
      <path d={`M${x - 5.5} ${y + 13}q5.5 5 11 0v3q-5.5 5 -11 0z`} fill="#000" opacity=".16" />
      <path d={`M${x - 9} ${y + 21}l9 9l9 -9`} fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2.2" />
      <ellipse cx={x} cy={y} rx="12.4" ry="13.4" fill={skin} />
      <path
        d={
          long
            ? `M${x - 14} ${y + 4}q-3 -20 14 -20t14 20q-3 -12 -11 -14q-9 5 -17 14z`
            : `M${x - 13.4} ${y - 1}q-2 -16 13.4 -16t13.4 16q-2 -6 -6 -8q-10 3 -17 1q-3 2 -3.8 7z`
        }
        fill="#241812"
      />
    </g>
  )
}
export const Face = ({ id, size = 36, away }: { id: number; size?: number; away?: boolean }) => (
  <svg className={`face ${away ? 'away' : ''}`} width={size} height={size} viewBox="0 0 60 60" aria-hidden="true">
    <circle cx="30" cy="30" r="30" className="behind" />
    <clipPath id={`face${id}`}>
      <circle cx="30" cy="30" r="30" />
    </clipPath>
    <g clipPath={`url(#face${id})`}>
      <Bust id={id} x={30} y={26} />
    </g>
  </svg>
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
