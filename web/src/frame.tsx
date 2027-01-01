import { useEffect, useState, type ReactNode } from 'react'
import { Icon, count, useOutside } from './bits.tsx'
import { keysOn, setKeys } from './keys.ts'
import { setLang, useLang } from './lang/lang.ts'
import { LookButton } from './look.tsx'
import { Brand, Mark } from './mark.tsx'
import { Letters } from './people.tsx'
import { roleName, type Me } from './app.tsx'

/** Chrome and Edge offer to open the office in a window of its own. It is the same page from the same server: nothing is stored for later. */
let installer: { prompt: () => Promise<unknown> } | null = null
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installer = e as unknown as typeof installer
})
addEventListener('appinstalled', () => {
  installer = null
})

export type Item = { page: string; name: string; icon: string; mark?: number }
export type Shelf = { name: string; items: Item[] }

/** The rail on the left: where somebody is, everything that they may open, and at its foot who they are. On a phone the first four stand at the bottom. */
export function Rail({ me, shelves, here, account }: { me: Me; shelves: Shelf[]; here: string; account: ReactNode }) {
  const [open, setOpen] = useState(false),
    all = shelves.flatMap((s) => s.items),
    first = all.slice(0, 4)
  useEffect(() => {
    setOpen(false)
    // In a low window the rail scrolls. The page that is open is always in sight.
    document.querySelector('.rail nav a[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [here])
  useEffect(() => {
    if (!open) return
    const away = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    addEventListener('keydown', away)
    return () => removeEventListener('keydown', away)
  }, [open])
  const link = (i: Item) => (
    <a key={i.page} href={`#/${i.page}`} title={i.name} aria-current={i.page === here ? 'page' : undefined}>
      <Icon name={i.icon} size={19} />
      <span>{i.name}</span>
      {Boolean(i.mark) && <b aria-label={`${i.mark} waiting`}>{count(i.mark!)}</b>}
    </a>
  )
  return (
    <>
      <aside className="rail" data-open={open || undefined}>
        <Brand />
        <p className="institution" title={me.college}>
          {me.college}
        </p>
        <nav aria-label="Pages">
          {shelves.map((s) => (
            <div key={s.name} className="shelf" role="group" aria-label={s.name}>
              {shelves.length > 1 && <h2>{s.name}</h2>}
              {s.items.map(link)}
            </div>
          ))}
        </nav>
        {account}
      </aside>
      {open && <button className="railveil" aria-label="Close the menu" onClick={() => setOpen(false)} />}
      <nav className="dock" aria-label="Main pages">
        {first.map(link)}
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="more" size={19} />
          <span>More</span>
        </button>
      </nav>
    </>
  )
}

function Speak() {
  const lang = useLang()
  return (
    <button
      className="toolicon speak"
      translate="no"
      aria-label={lang === 'hi' ? 'English' : 'हिंदी में'}
      title={lang === 'hi' ? 'English' : 'हिंदी में'}
      onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}
    >
      {lang === 'hi' ? 'EN' : 'हिं'}
    </button>
  )
}
/** One line over the page: find anything, where this computer stands, and the way out, always in the same place. */
export function Topline({
  me,
  find,
  walkIn,
  lock,
}: {
  me: Me
  find: () => void
  walkIn: () => void
  lock: () => void
}) {
  return (
    <header className="topline">
      <span className="phonebrand">
        <Mark size={26} />
      </span>
      <button className="findbox" onClick={find}>
        <Icon name="search" size={17} />
        <span>Find a student or an action</span>
        <kbd aria-hidden="true">/</kbd>
      </button>
      <span className="gap" />
      <p className="station" title="Registered, and on the office network">
        <i aria-hidden="true" />
        <span translate="no">{me.device}</span>
      </p>
      {me.person.role !== 'manager' && <Speak />}
      <LookButton />
      <button className="toolbutton" onClick={lock} aria-label="Lock" title="Lock this computer">
        <Icon name="lock" size={17} />
        <span className="word">Lock</span>
      </button>
      <button className="toolbutton walkinbutton" onClick={walkIn} aria-label="Walk-in">
        <Icon name="plus" size={17} />
        <span className="word">Walk-in</span>
      </button>
    </header>
  )
}
/** What belongs to the person and not to the work: who sits here, at which computer, light or dark, the password. */
export function Account({ me, change }: { me: Me; change: () => void }) {
  const [open, setOpen] = useState(false),
    [keys, putKeys] = useState(keysOn),
    box = useOutside(open, () => setOpen(false))
  return (
    <div className="account" ref={box}>
      <button aria-expanded={open} aria-haspopup="true" title="Your desk" onClick={() => setOpen(!open)}>
        <Letters name={me.person.name} id={me.person.id} size={36} />
        <span>
          <b translate="no">{me.person.name}</b>
          <small>
            <i>{roleName[me.person.role]}</i>
            {me.team && <i translate="no">{`, ${me.team}`}</i>}
          </small>
        </span>
        <Icon name="down" size={14} />
      </button>
      {open && (
        <div className="panel">
          <p className="whois">
            <Letters name={me.person.name} id={me.person.id} size={40} />
            <b translate="no">{me.person.name}</b>
            <span>
              <i>{roleName[me.person.role]}</i>
              {me.team && (
                <>
                  , <i>{me.team}</i>
                </>
              )}
            </span>
          </p>
          <p className="where">
            <Icon name="shield" />
            <span>
              <b translate="no">{me.device}</b> <span>Registered, and on the office network</span>
            </span>
          </p>
          <label className="tick keyson">
            <input
              type="checkbox"
              checked={keys}
              onChange={(e) => {
                setKeys(e.target.checked)
                putKeys(e.target.checked)
              }}
            />
            <span>
              Letters as shortcuts <small>J and K: next and last student. R: write. /: find</small>
            </span>
          </label>
          {installer && (
            <button
              onClick={() => {
                setOpen(false)
                void installer?.prompt()
              }}
            >
              <Icon name="computer" />
              Own window on this computer
            </button>
          )}
          {!me.practice && (
            <button
              onClick={() => {
                setOpen(false)
                change()
              }}
            >
              <Icon name="key" />
              New password
            </button>
          )}
        </div>
      )}
    </div>
  )
}
