import { useSyncExternalStore } from 'react'
import { patterns, words } from './hindi.ts'

export type Lang = 'en' | 'hi'
let lang: Lang = 'en'
const listeners = new Set<() => void>()
/** For whoever adds a screen: in Hindi, window.untranslated lists the words that hindi.ts doesn't have yet. */
const missing = new Set<string>()
if (typeof window !== 'undefined') (window as any).untranslated = missing

export function setLang(to: Lang, keep = true) {
  lang = to
  document.documentElement.lang = to
  if (keep)
    try {
      localStorage.setItem('lang', to)
    } catch {
      /* not kept */
    }
  for (const l of listeners) l()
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
      listeners.add(f)
      return () => {
        listeners.delete(f)
      }
    },
    () => lang,
  )

export function say(text: string): string {
  if (lang === 'en' || !/[A-Za-z]{2}/.test(text)) return text
  const bare = text.trim(),
    found = words[bare]
  if (found !== undefined) return text.replace(bare, () => found)
  for (const [from, to] of patterns)
    if (from.test(bare))
      return text.replace(bare, () =>
        bare.replace(from, (...m) => to.replace(/\$(\d)/g, (_, n) => say(m[Number(n)] ?? ''))),
      )
  missing.add(bare)
  return text
}
