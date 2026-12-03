export type ReceptionParticipant = { id: number; code: string; name: string; organization: string; club: string; status: 'confirmed' | 'cancelled'; checkins: string[] }
export type ParticipantSearchRow = ReceptionParticipant & { email?: string }
export type ParticipantSearchPage = { items: ParticipantSearchRow[]; total: number }
export type RecentAttendance = { registration__name: string; registration__code: string; day: string; checked_at: string }
export const isRegistrationUUID = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

export function algiersDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const part = (type: string) => parts.find(item => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
export const isEventDay = (day: string, event: { starts_on: string; ends_on: string }) => !!day && day >= event.starts_on && day <= event.ends_on

// An explicit generation fence prevents late reads from replacing a newer preview.
export class ReceptionFence {
  private version = 0
  next() { return ++this.version }
  current(version: number) { return this.version === version }
}
export class ReceptionLock {
  busy = false
  acquire() { if (this.busy) return false; this.busy = true; return true }
  release() { this.busy = false }
}
export class LookupInterrupted extends Error {}

export async function findReceptionParticipant(query: string, fetchPage: (page: number) => Promise<ParticipantSearchPage>, current = () => true, byEmail = false): Promise<ReceptionParticipant | undefined> {
  let seen = 0
  for (let page = 1; page <= 100; page++) {
    if (!current()) throw new LookupInterrupted()
    const data = await fetchPage(page)
    if (!current()) throw new LookupInterrupted()
    if (!Array.isArray(data.items) || !Number.isInteger(data.total) || data.total < 0) throw new Error('Participant lookup returned incomplete data.')
    const matches = data.items.filter(row => (byEmail ? row.email : row.code)?.toLowerCase() === query.toLowerCase())
    if (matches.length > 1) throw new Error('Participant lookup returned incomplete data.')
    if (matches.length) {
      const row = matches[0]
      if (!isRegistrationUUID(row.code) || !Array.isArray(row.checkins) || !row.name || !['confirmed', 'cancelled'].includes(row.status)) throw new Error('Participant lookup returned incomplete data.')
      // Discard contact information, student IDs and other unnecessary API fields.
      return { id: row.id, code: row.code, name: row.name, organization: row.organization, club: row.club, status: row.status, checkins: row.checkins }
    }
    seen += data.items.length
    if (seen >= data.total) return undefined
    if (!data.items.length) throw new Error('Participant lookup returned incomplete data.')
  }
  throw new Error('Participant lookup is incomplete. Use Participants search to continue.')
}
