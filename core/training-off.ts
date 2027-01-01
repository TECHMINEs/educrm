import { Refused } from './office.ts'

/**
 * The app for an office is packed with this file in the place of everything that only training needs: made-up people, simulated answers and
 * simulated attacks. The names are the same. Nothing calls them in a real office, and if something did, it would be refused.
 */
const not = (): never => {
  throw new Refused(404, 'nothing', 'Nothing is here.')
}
export const attacks: { id: string }[] = [],
  runAttack = not,
  practiceMoment = not,
  specimen = '',
  specimenVoice = '',
  seed = not,
  otherSide = not,
  practicePassword = ''
