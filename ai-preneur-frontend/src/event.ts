import { api } from './api'

export const eventApi = <T>(path: string, method?: string, payload?: unknown) => api<T>(`ai-preneur/${path}`, method, payload)

export type OrganizationLogo = { name: string; logo: string }

export type EventInfo = {
  name: string; venue: string; starts_on: string; ends_on: string; registration_open: boolean
  registration_available: boolean; registration_deadline: string; capacity: number
  hackathon_cover: string
  partner_logos: OrganizationLogo[]
  guest_clubs: OrganizationLogo[]
  participating_clubs: OrganizationLogo[]
  max_clubs: number; members_per_club: number; hackathon_per_club: number
}
export type Stats = { registered: number; attendees: number; confirmed_attendees: number; by_day: { day: string; total: number }[]; cancelled?: number; checkins?: number }
export type ProgramItem = { id: number; day: string; time: string; end: string; type: string; title: string; desc: string; speaker: string; speakers: number[]; room: string; published: boolean }
export type Speaker = { id: number; initials: string; photo: string; linkedin: string; instagram: string; facebook: string; github: string; x: string; website: string; name: string; role: string; org: string; kind: string; bio: string; session: string; time: string; position: number; published: boolean }
export type Pass = { code: string; name: string; status: 'confirmed' | 'cancelled' }
export type CheckInResult = { day: string; checked_at: string; duplicate: boolean }
export type Access = { authenticated: boolean; can_manage: boolean }

export const formatDay = (date: string, language = 'en-GB') => new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
}).format(new Date(date + 'T12:00:00Z'))

export function eventDays(event: EventInfo) {
  const days: string[] = []
  const current = new Date(event.starts_on + 'T12:00:00Z')
  const end = new Date(event.ends_on + 'T12:00:00Z')
  while (current <= end) {
    days.push(current.toISOString().slice(0, 10))
    current.setUTCDate(current.getUTCDate() + 1)
  }
  return days
}

export function eventDates(event: EventInfo, language = 'en-GB') {
  const end = formatDay(event.ends_on, language)
  if (event.starts_on === event.ends_on) return end
  if (event.starts_on.slice(0, 7) === event.ends_on.slice(0, 7)) {
    const startDay = new Intl.NumberFormat(language).format(Number(event.starts_on.slice(8)))
    return `${startDay}–${end}`
  }
  return `${formatDay(event.starts_on, language)} — ${end}`
}

export function fields(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form)) as Record<string, string>
}
