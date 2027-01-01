import { useSyncExternalStore } from 'react'
import { Icon } from './bits.tsx'

/** Light or dark is the only thing besides the key that this browser remembers. */
export const setLook = (dark: boolean) => {
  const change = () => {
    document.documentElement.dataset.look = dark ? 'dark' : 'light'
  }
  // One soft change of the whole picture, where the browser can do that.
  if (
    document.startViewTransition &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    document.readyState === 'complete'
  )
    document.startViewTransition(change)
  else change()
  try {
    localStorage.setItem('look', dark ? 'dark' : 'light')
  } catch {
    /* not kept */
  }
}
try {
  setLook(localStorage.getItem('look') === 'dark')
} catch {
  /* stays light */
}

const dark = () => document.documentElement.dataset.look === 'dark'
export const useDark = () =>
  useSyncExternalStore((f) => {
    const o = new MutationObserver(f)
    o.observe(document.documentElement, { attributeFilter: ['data-look'] })
    return () => o.disconnect()
  }, dark)
/** One button for light and dark, in the office, before signing in and in training. */
export function LookButton() {
  const on = useDark(),
    words = on ? 'Light appearance' : 'Dark appearance'
  return (
    <button className="toolicon lookswitch" aria-label={words} title={words} onClick={() => setLook(!on)}>
      <Icon name={on ? 'sun' : 'moon'} size={18} />
    </button>
  )
}
/** By day or by night, for the pictures of the training office. */
export const useLight = (): 'day' | 'night' => (useDark() ? 'night' : 'day')
