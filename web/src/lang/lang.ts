import { useSyncExternalStore } from 'react'
import { patterns, words } from './hindi.ts'

export type Lang = 'en' | 'hi'
/** One state for the page. Vite's development server loads this file twice, once for the screens and once for the JSX runtime. */
type State = { lang: Lang; listeners: Set<() => void>; missing: Set<string> }
const state: State = ((globalThis as { educrmWords?: State }).educrmWords ??= {
  lang: 'en',
  listeners: new Set(),
  missing: new Set(),
})
/** For whoever adds a screen: in Hindi, `untranslated` in the console lists the words that hindi.ts doesn't have yet. */
;(globalThis as { untranslated?: Set<string> }).untranslated = state.missing

export function setLang(to: Lang, keep = true) {
  state.lang = to
  document.documentElement.lang = to
  if (keep)
    try {
      localStorage.setItem('lang', to)
    } catch {
      /* not kept */
    }
  for (const l of state.listeners) l()
}
export const keptLang = (): Lang => {
  try {
    return localStorage.getItem('lang') === 'hi' ? 'hi' : 'en'
  } catch {
    return 'en'
  }
}
export const useLang = () =>
  useSyncExternalStore(
    (f) => {
      state.listeners.add(f)
      return () => {
        state.listeners.delete(f)
      }
    },
    () => state.lang,
  )

/** The key beside the space bar has another name on a Mac. */
const mac = /Mac/.test(globalThis.navigator?.platform ?? '')
export const say = (text: string) => (mac ? inWords(text).replace(/^Ctrl(?= )|(?<= )Ctrl(?= )/, '⌘') : inWords(text))
function inWords(text: string): string {
  if (state.lang === 'en' || !/[A-Za-z]{2}/.test(text)) return text
  const bare = text.trim(),
    found = words[bare]
  if (found !== undefined) return text.replace(bare, () => found)
  for (const [from, to] of patterns)
    if (from.test(bare))
      return text.replace(bare, () =>
        bare.replace(from, (...m) => to.replace(/\$(\d)/g, (_, n) => inWords(m[Number(n)] ?? ''))),
      )
  state.missing.add(bare)
  return text
}
