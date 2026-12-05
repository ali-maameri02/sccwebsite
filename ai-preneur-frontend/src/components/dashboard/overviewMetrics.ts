import type { EventInfo, Stats } from '../../event'

export type OverviewMetric = { key: string; value: number | string }

const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0 ? value : undefined
const validDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function overviewMetrics(stats: Stats) {
  const registered = count(stats.registered)
  const attendees = count(stats.attendees)
  const checkins = count(stats.checkins)
  const cancelled = count(stats.cancelled)
  const confirmedAttendees = count(stats.confirmed_attendees)
  const warnings: string[] = []

  if (registered === undefined) warnings.push(stats.registered === undefined ? 'missing-registered' : 'invalid-registered')
  if (attendees === undefined) warnings.push(stats.attendees === undefined ? 'missing-attendees' : 'invalid-attendees')
  if (checkins === undefined) warnings.push(stats.checkins === undefined ? 'missing-checkins' : 'invalid-checkins')
  if (cancelled === undefined) warnings.push(stats.cancelled === undefined ? 'missing-cancelled' : 'invalid-cancelled')
  if (confirmedAttendees === undefined) warnings.push(stats.confirmed_attendees === undefined ? 'missing-confirmed-attendees' : 'invalid-confirmed-attendees')
  if (registered !== undefined && confirmedAttendees !== undefined && confirmedAttendees > registered) warnings.push('confirmed-attendees-exceed-registrations')
  if (attendees !== undefined && checkins !== undefined && attendees > checkins) warnings.push('attendees-exceed-checkins')

  const days = Array.isArray(stats.by_day) ? stats.by_day : []
  if (!Array.isArray(stats.by_day)) warnings.push('missing-daily-data')
  const seenDays = new Set<string>()
  let dailyTotal = 0
  for (const row of days) {
    if (!row || !validDate(row.day) || count(row.total) === undefined || seenDays.has(row.day)) {
      warnings.push('invalid-daily-data')
      continue
    }
    seenDays.add(row.day)
    dailyTotal += row.total
  }
  if (checkins !== undefined && (days.length > 0 || checkins > 0) && dailyTotal !== checkins) warnings.push('daily-total-mismatch')

  const rate = registered === undefined || registered === 0 || confirmedAttendees === undefined
    ? undefined
    : (confirmedAttendees / registered) * 100

  return {
    registered, attendees, checkins, cancelled, confirmedAttendees, rate,
    days: days.filter(row => validDate(row?.day) && count(row.total) !== undefined),
    warnings: [...new Set(warnings)],
  }
}

export function capacityMetrics(event: EventInfo, registered?: number) {
  const capacity = count(event.capacity)
  if (capacity === undefined) return { capacity: undefined, utilization: undefined }
  if (capacity === 0) return { capacity: 0, utilization: undefined }
  if (registered === undefined) return { capacity, utilization: undefined }
  if (registered > capacity) return { capacity, utilization: (registered / capacity) * 100, inconsistent: true }
  return { capacity, utilization: (registered / capacity) * 100, inconsistent: false }
}
