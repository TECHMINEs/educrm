export type Role = 'counsellor' | 'lead' | 'manager'
export const channels = ['whatsapp', 'call', 'sms', 'email', 'webchat', 'video', 'walkin'] as const
export type Channel = (typeof channels)[number]
export const channelNames: Record<Channel, string> = {
  whatsapp: 'WhatsApp',
  call: 'Call',
  sms: 'SMS',
  email: 'Email',
  webchat: 'Web chat',
  video: 'Video',
  walkin: 'Walk-in',
}
export const stages = ['New', 'Contacted', 'Counselled', 'Applied', 'Documents', 'Offer', 'Enrolled', 'Closed'] as const
export type Stage = (typeof stages)[number]
export const closedReasons = [
  'Joined another college',
  'Fees too high',
  'Not eligible',
  'Can’t be reached',
  'Not interested',
  'Sent by mistake',
] as const

/** What the college needs before an offer. */
export const papers = ['Class 10 marksheet', 'Class 12 marksheet', 'Passport photo', 'ID card'] as const

export type Person = {
  id: number
  name: string
  role: Role
  team_id: number | null
  languages: string[]
  courses: string[]
  capacity: number
  present: number
}

/** The one shape that every channel is turned into before EduCRM looks at it. */
export type Envelope = {
  channel: Channel
  kind: 'message' | 'call' | 'visit' | 'video' | 'form'
  from: { phone?: string; email?: string; chat?: string }
  /** The provider's own number for this message. The same one never counts twice. */
  providerId?: string
  at?: number
  text?: string
  /** Photos that came with it. */
  photos?: { type: string; data: Uint8Array }[]
  /** Photos that the provider keeps until the office fetches them. */
  media?: string[]
  about?: {
    name?: string
    course?: string
    city?: string
    language?: string
    under18?: boolean
    parentPhone?: string
    /** Whether the provider made sure that the sender is who they say. Only email leaves this open. */
    verified?: boolean
    allowed?: Channel[]
    seconds?: number
    missed?: boolean
    /** The phone rings right now. How the call went comes later, with the same number. */
    ringing?: boolean
    source?: string
    /** Which version of the notice they read before they sent the form. */
    notice?: number
    /** A wish about their own data, pressed on the student's page. */
    asks?: 'copy' | 'correct' | 'delete' | 'nominate' | 'complaint'
  }
}
/** What goes out. The contact is filled in on the server, at the last moment. */
export type Outgoing = {
  channel: Channel
  to: string
  text: string
  ref: string
  link?: string
  desk?: string
  subject?: string
  late?: boolean
  video?: boolean
  /** One of the office's own files, such as the fee sheet. */
  file?: { name: string; type: string; data: Uint8Array }
  /** SMS: the registered text and what was filled in. */
  registered?: { id: string; values: string[] }
}
export type Status = {
  channel: Channel
  providerId: string
  status: 'sent' | 'delivered' | 'read' | 'failed'
  seconds?: number
}
