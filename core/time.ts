/** Units of time. They stand alone, so that every other file can use them while it is being loaded. */
export const minute = 60_000,
  hour = 60 * minute,
  day = 24 * hour
/** Midnight in India. */
export const startOfToday = (at: number) => Math.floor((at + 5.5 * hour) / day) * day - 5.5 * hour
