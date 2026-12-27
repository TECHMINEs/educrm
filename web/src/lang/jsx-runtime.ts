import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime'
import { say } from './lang.ts'

/**
 * Every fixed word of a screen passes through here on its way to React, and comes out in the chosen language.
 * So the screens are written in plain English, and hindi.ts holds the rest. What people wrote is marked translate="no" and stays as it is.
 */
const spoken = ['title', 'placeholder', 'aria-label', 'data-l'] as const
function turn(type: unknown, props: any) {
  if (!props || props.translate === 'no') return props
  let next = props
  const set = (key: string, value: unknown) => {
    if (next === props) next = { ...props }
    next[key] = value
  }
  const c = props.children
  if (typeof c === 'string') {
    const x = say(c)
    if (x !== c) set('children', x)
  } else if (Array.isArray(c) && c.some((x) => typeof x === 'string'))
    set(
      'children',
      c.map((x) => (typeof x === 'string' ? say(x) : x)),
    )
  for (const k of spoken)
    if (typeof props[k] === 'string') {
      const x = say(props[k])
      if (x !== props[k]) set(k, x)
    }
  return next
}
export const jsx = (type: any, props: any, key?: any) => reactJsx(type, turn(type, props), key)
export const jsxs = (type: any, props: any, key?: any) => reactJsxs(type, turn(type, props), key)
export const jsxDEV = (type: any, props: any, key?: any) =>
  (Array.isArray(props?.children) ? reactJsxs : reactJsx)(type, turn(type, props), key)
export { Fragment }
