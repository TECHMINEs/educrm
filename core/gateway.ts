import { day, startOfToday, type Office } from './office.ts'
import { channelNames, channels, type Channel } from './types.ts'

/** Who carries each channel. To change a provider, change its entry in core/channels and its name here. */
export const carriers: Record<Channel, string> = {
  whatsapp: 'Meta, WhatsApp Cloud API',
  call: 'Exotel, the office number in between',
  sms: 'MSG91, registered texts only',
  email: 'The college’s own mail server',
  webchat: 'EduCRM’s own page, through the letterbox',
  video: 'Straight from browser to browser',
  walkin: 'The front desk, in EduCRM itself',
}
/** `own`: nothing has to be connected. `practice`: made-up messages only. */
export type State = 'on' | 'off' | 'own' | 'practice'
export type Way = {
  channel: Channel
  name: string
  carrier: string
  state: State
  came: number
  /** Taken by a provider. What waits, is tried again or failed isn't in it, and costs nothing here. */
  went: number
  arrived: number
  pending: number
  lastIn: number | null
  lastOut: number | null
  failed: number
  /** What the provider said last, if the newest try failed. */
  trouble: string
  cost: number
}
/** Everything that comes and goes, for the last thirty days. Counts only, no names. */
export function gateway(o: Office) {
  const now = o.now(),
    from = startOfToday(now) - 29 * day,
    rows = new Map(
      o.db
        .all(
          `SELECT channel, sum(direction = 'in') AS came, sum(direction = 'out' AND (status IN ('sent','delivered','read') OR kind = 'visit')) AS went,
             sum(direction = 'out' AND status IN ('delivered','read')) AS arrived, sum(direction = 'out' AND status IN ('','held','queued','retry') AND kind NOT IN ('call','video')) AS pending,
             max(CASE WHEN direction = 'in' THEN at END) AS lastIn, max(CASE WHEN direction = 'out' AND status IN ('sent','delivered','read') THEN at END) AS lastOut,
             sum(direction = 'out' AND status = 'failed') AS failed,
             sum(CASE WHEN kind = 'call' THEN (coalesce(json_extract(extra, '$.seconds'), 0) + 59) / 60 ELSE 0 END) AS minutes
           FROM events WHERE at >= ? AND channel <> 'office' GROUP BY channel`,
          from,
        )
        .map((r) => [r.channel as Channel, r]),
    )
  // WhatsApp costs more when a student has been silent for a day.
  const late = o.db.get(
    `SELECT count(*) AS n FROM events e WHERE e.channel = 'whatsapp' AND e.direction = 'out' AND e.status IN ('sent','delivered','read') AND e.at >= ?
       AND NOT EXISTS (SELECT 1 FROM events i WHERE i.student_id = e.student_id AND i.channel = 'whatsapp' AND i.direction = 'in' AND i.at > e.at - ${day} AND i.at <= e.at
         AND coalesce(json_extract(i.extra, '$.parent'), 0) = coalesce(json_extract(e.extra, '$.parent'), 0))`,
    from,
  )!.n as number
  const list: Way[] = channels.map((channel) => {
    const r = rows.get(channel),
      went = (r?.went as number) ?? 0,
      price = o.settings.prices[channel],
      last = o.db.get(
        "SELECT o.problem, o.sent_at FROM outbox o JOIN events e ON e.id = o.event_id WHERE e.channel = ? AND e.status <> 'stopped' ORDER BY o.id DESC LIMIT 1",
        channel,
      ),
      own = channel === 'walkin' || channel === 'video'
    return {
      channel,
      name: channelNames[channel],
      carrier: carriers[channel],
      state: own ? 'own' : o.settings.practice ? 'practice' : (o.connected[channel] ?? 'off'),
      came: (r?.came as number) ?? 0,
      went,
      arrived: (r?.arrived as number) ?? 0,
      pending: (r?.pending as number) ?? 0,
      lastIn: (r?.lastIn as number) ?? null,
      lastOut: (r?.lastOut as number) ?? null,
      failed: (r?.failed as number) ?? 0,
      trouble: last && !last.sent_at && last.problem ? String(last.problem) : '',
      cost:
        channel === 'call'
          ? ((r?.minutes as number) ?? 0) * price
          : channel === 'whatsapp'
            ? late * o.settings.lateWhatsApp + (went - late) * price
            : went * price,
    }
  })
  const waits = o.db.get(
      "SELECT count(*) AS n, min(e.at) AS oldest FROM outbox o JOIN events e ON e.id = o.event_id WHERE o.sent_at IS NULL AND o.next_try > 0 AND e.status IN ('queued','retry')",
    )!,
    stuck = o.db.get("SELECT count(*) AS n FROM letters WHERE state = 'kept'")!.n as number
  const seats = o.db.get(
      "SELECT count(*) AS n FROM people WHERE role = 'counsellor' AND hidden = 0 AND left_at IS NULL",
    )!.n as number,
    cost = list.reduce((sum, w) => sum + w.cost, 0)
  return {
    list,
    cost: Math.round(cost),
    /** On the way and not taken by a provider yet. */
    waits: { n: waits.n as number, oldest: (waits.oldest as number) ?? null, stuck },
    seats,
    perSeat: seats ? Math.round(cost / seats) : 0,
    prices: o.settings.prices,
    letterbox: o.settings.practice ? null : { on: o.settings.outside, ...o.collected },
  }
}
