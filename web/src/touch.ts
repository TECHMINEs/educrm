/** Whether the main way to press something here is a finger. */
export const finger = matchMedia('(pointer: coarse)').matches

/** Whether list and conversation take turns, because there is no room for both. The same limits stand in devices.css. */
export const oneAtATime = () => innerWidth <= 720 || (innerWidth <= 860 && innerHeight <= 500)

const writes = (e: Element | null): e is HTMLElement =>
  Boolean(e?.matches('textarea, input:not([type=checkbox], [type=radio], [type=range], [type=file])'))
let touched = false
/**
 * A finger on a button takes the cursor out of the field first. The keyboard goes, the page moves, and the press lands beside the button: “Send” has to be pressed twice.
 * So the field keeps its cursor until the press has arrived, and the keyboard closes after it.
 */
export function steadyPresses() {
  addEventListener('pointerdown', (e) => (touched = e.pointerType === 'touch'), true)
  addEventListener(
    'mousedown',
    (e) => {
      if (touched && writes(document.activeElement) && (e.target as Element).closest('button, a[href]'))
        e.preventDefault()
    },
    true,
  )
  addEventListener('click', (e) => {
    const field = document.activeElement,
      b = (e.target as Element).closest<HTMLButtonElement>('button, a[href]')
    // Ticking off what a reply answers is a part of writing it, and a form says itself what is missing.
    if (!touched || !b || !writes(field) || b.closest('.asks') || (b.type === 'submit' && b.form)) return
    setTimeout(() => {
      if (document.activeElement === field) field.blur()
    })
  })
}
