export const university = 'Université Constantine 2 – Abdelhamid Mehri'
export const eventTypes = ['Flagship event', 'Workshop', 'Community'] as const
export const eventColors = { 'Flagship event': 'event-code', Workshop: 'event-ai', Community: 'event-open' } as const
export type Department = {
  cover?: string;
  id: string; slug: string; name: string; tag: string; icon: 'code' | 'spark' | 'people'; color: string
  description: string; tracks: { name: string; description: string }[]
}
export type ClubEvent = {
  website?: string; details?: string;
  id: string; date: string; type: typeof eventTypes[number]; title: string; description: string
  place: string; time: string; color: string; department: string
  status: 'Draft' | 'Published' | 'Archived'; registrationOpen: boolean; photos: { src: string; alt: string }[]
}

export const departments: Department[] = [
  {
    id: '01', slug: 'it', name: 'IT', tag: 'BUILD', icon: 'code', color: 'from-[#6B0ACB] to-[#3f05a3]',
    description: 'Build software, explore artificial intelligence, and learn how to keep digital systems secure.',
    tracks: [
      { name: 'Web', description: 'Build accessible websites and full-stack applications.' },
      { name: 'Mobile', description: 'Design and develop apps for phones and tablets.' },
      { name: 'Artificial Intelligence (IA)', description: 'Explore data and machine learning through hands-on projects.' },
      { name: 'Cybersecurity', description: 'Learn secure development and how to protect digital systems.' },
    ],
  },
  {
    id: '02', slug: 'media', name: 'Media', tag: 'CREATE', icon: 'spark', color: 'from-[#D517DB] to-[#8b0cbf]',
    description: 'Shape the club’s visual identity and tell the stories behind its people, projects, and events.',
    tracks: [
      { name: 'Design', description: 'Create visual identities, campaign graphics, and interfaces.' },
      { name: 'Social Media Management', description: 'Plan content and connect with the SCC community online.' },
      { name: 'Filmmaking', description: 'Produce videos, from the first storyboard to the final edit.' },
    ],
  },
  {
    id: '03', slug: 'er', name: 'External Relations', tag: 'CONNECT', icon: 'people', color: 'from-[#0310FF] to-[#4b32ca]',
    description: 'Represent SCC on campus and build relationships with clubs, partners, and sponsors.',
    tracks: [],
  },
]

export const events: ClubEvent[] = ([
  { id: 'code-night-4', date: '2027-04-18', type: 'Flagship event', title: 'Code Night 4.0', description: 'Spend a night building with other students. Form a team, pick a challenge, and present a working prototype in the morning.', place: 'Innovation Hub', time: '18:00 – 08:00', color: 'event-code', department: 'it' },
  { id: 'designing-with-ai', date: '2027-05-03', type: 'Workshop', title: 'Designing with AI', description: 'Try AI-assisted design from early sketches to a prototype in a hands-on workshop. Bring a laptop and a project idea.', place: 'Lab 02', time: '14:00 – 17:00', color: 'event-ai', department: 'media' },
  { id: 'scc-open-day', date: '2027-05-16', type: 'Community', title: 'SCC Open Day', description: 'Meet all three departments, try live demos, and ask current members what it’s like to join SCC.', place: 'Main Auditorium', time: '10:00 – 16:00', color: 'event-open', department: 'er' },
  { id: 'code-night-3', date: '2026-04-18', type: 'Flagship event', title: 'Code Night 3.0', description: 'Student teams spent the night prototyping solutions and wrapped up with demos and feedback from their peers.', place: 'Innovation Hub', time: '18:00 – 08:00', color: 'event-code', department: 'it' },
  { id: 'design-sprint', date: '2026-03-07', type: 'Workshop', title: 'Design Sprint', description: 'A practical introduction to mapping a user journey, sketching ideas, and testing a first prototype.', place: 'Lab 02', time: '14:00 – 17:00', color: 'event-ai', department: 'media' },
  { id: 'campus-club-meetup', date: '2025-11-12', type: 'Community', title: 'Campus Club Meetup', description: 'An afternoon of introductions between student organizations, with time to share projects and plan collaborations.', place: 'Main Auditorium', time: '13:00 – 16:00', color: 'event-open', department: 'er' },
] satisfies Omit<ClubEvent, 'status' | 'registrationOpen' | 'photos'>[]).map((event, index) => ({
  ...event, status: index < 3 ? 'Published' : 'Archived', registrationOpen: index < 3, photos: [],
}))

export function eventDate(event: ClubEvent, options: Intl.DateTimeFormatOptions = { dateStyle: 'long' }) {
  return new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(new Date(event.date))
}

export function isUpcoming(event: ClubEvent) {
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return event.date >= today
}

export function canRegister(event: ClubEvent) {
  return event.status === 'Published' && isUpcoming(event) && event.registrationOpen
}

export function listEvents(upcoming: boolean, source: ClubEvent[] = events) {
  return source.filter(event => event.status !== 'Draft' && (event.status === 'Published' && isUpcoming(event)) === upcoming)
    .sort((a, b) => upcoming ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date))
}
