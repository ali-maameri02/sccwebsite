import type { EventInfo, ProgramItem, Stats } from '../event'
import { programEndKind } from './programSchedule'

export type StatisticsState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: Stats; updatedAt: Date }

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

export function participationMetrics(stats?: Stats) {
  const registered = count(stats?.registered)
  const attendees = count(stats?.attendees)
  const confirmed = count(stats?.confirmed_attendees)
  // Keep the API's confirmed-registration numerator, rather than all attendees.
  const rate = registered !== null && registered > 0 && confirmed !== null ? Math.round(confirmed / registered * 100) : null
  return { registered, attendees, rate }
}

export function dailyAttendance(stats: Stats | undefined, date: string) {
  if (!Array.isArray(stats?.by_day) || !stats.by_day.every(row => typeof row.day === 'string' && count(row.total) !== null)) return null
  // The endpoint aggregates check-ins, so dates without a row have zero check-ins.
  return stats.by_day.find(row => row.day === date)?.total ?? 0
}

export function attendanceProgress(total: number | null, registered: number | null) {
  if (total === null || registered === null) return null
  if (registered === 0) return total === 0 ? 0 : null
  return Math.min(100, total / registered * 100)
}

function sessionWindow(item: ProgramItem) {
  if (!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(item.time?.trim() ?? '') || programEndKind(item.time) !== 'end') return null
  const clock = item.time.trim().split(':').map((part, index) => index === 0 ? part.padStart(2, '0') : part).join(':')
  // All event times are Africa/Algiers (UTC+01:00).
  const start = Date.parse(`${item.day}T${clock}+01:00`)
  if (!Number.isFinite(start)) return null
  let end: number | null = null
  if (programEndKind(item.end ?? '') === 'end') {
    end = Date.parse(`${item.day}T${item.end.trim().split(':').map((part, index) => index === 0 ? part.padStart(2, '0') : part).join(':')}+01:00`)
    if (end < start) end += 86_400_000
  } else if (programEndKind(item.end ?? '') === 'duration') {
    let minutes = 0
    for (const part of item.end.matchAll(/(\d+(?:[.,]\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|days?|d)/gi)) {
      const multiplier = part[2][0].toLowerCase() === 'd' ? 1440 : part[2][0].toLowerCase() === 'h' ? 60 : 1
      minutes += Number(part[1].replace(',', '.')) * multiplier
    }
    end = start + minutes * 60_000
  }
  return { item, start, end: end !== null && Number.isFinite(end) ? end : null }
}

export function eventSessionState(event: EventInfo | undefined, program: ProgramItem[], now: Date) {
  const windows = program.map(sessionWindow).filter((row): row is NonNullable<typeof row> => row !== null).sort((a, b) => a.start - b.start)
  const active = windows.filter(row => row.start <= now.getTime() && row.end !== null && now.getTime() < row.end).map(row => row.item)
  if (!event) return { state: 'unavailable' as const, active: [], next: undefined }
  const parts = new Intl.DateTimeFormat('en', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Africa/Algiers' }).formatToParts(now)
  const part = (type: string) => parts.find(value => value.type === type)?.value
  const today = `${part('year')}-${part('month')}-${part('day')}`
  const knownNext = windows.find(row => row.start > now.getTime())?.item
  const unknownFuture = program.filter(item => item.day > today && !windows.some(row => row.item.id === item.id)).sort((a, b) => a.day.localeCompare(b.day))[0]
  const next = unknownFuture && (!knownNext || unknownFuture.day < knownNext.day) ? unknownFuture : knownNext
  if (today < event.starts_on) return { state: 'upcoming' as const, active: [], next }
  if (active.length) return { state: 'ongoing' as const, active, next }
  if (today > event.ends_on) return { state: 'completed' as const, active: [], next: undefined }
  if (windows.length > 0 && now.getTime() < windows[0].start) return { state: 'upcoming' as const, active: [], next }
  const scheduleFinished = program.length > 0 && windows.length === program.length && windows.every(row => row.end !== null && row.end <= now.getTime())
  if (today > event.ends_on || scheduleFinished) return { state: 'completed' as const, active: [], next: undefined }
  return { state: 'between' as const, active: [], next }
}

/** Earliest recorded start on the event's opening date; never guess midnight. */
export function eventOpeningTime(event: EventInfo | undefined, program: ProgramItem[]): number | null {
  if (!event || !/^\d{4}-\d{2}-\d{2}$/.test(event.starts_on)) return null
  const date = new Date(event.starts_on + 'T12:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== event.starts_on) return null
  const starts = program.filter(item => item.day === event.starts_on).map(sessionWindow)
    .filter((row): row is NonNullable<typeof row> => row !== null).map(row => row.start)
  return starts.length ? Math.min(...starts) : null
}

export function openingCountdown(target: number | null, now: number) {
  if (target === null || !Number.isFinite(target) || !Number.isFinite(now)) return null
  const totalSeconds = Math.max(0, Math.ceil((target - now) / 1000))
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor(totalSeconds % 86400 / 3600),
    minutes: Math.floor(totalSeconds % 3600 / 60),
    seconds: totalSeconds % 60,
  }
}
