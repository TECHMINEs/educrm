/** Single letters as shortcuts. Whoever speaks to the computer, or rests a hand on the keys, can switch them off; this browser remembers it. */
export const keysOn = () => {
  try {
    return localStorage.getItem('keys') !== 'off'
  } catch {
    return true
  }
}
export const setKeys = (on: boolean) => {
  try {
    localStorage.setItem('keys', on ? 'on' : 'off')
  } catch {
    /* not kept */
  }
}
