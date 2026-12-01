import type { ProgramItem } from '../event'

/** Unknown times follow timed sessions; equal starts keep API order, including overlaps. */
function startMinutes(value: string) {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value?.trim() ?? '')
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return Infinity
  return Number(match[1]) * 60 + Number(match[2])
}

export function sessionsForDay(items: ProgramItem[], date?: string) {
  if (!date) return []
  return items.filter(item => item.day === date)
    .map((item, index) => ({ item, index, start: startMinutes(item.time) }))
    .sort((a, b) => a.start === b.start ? a.index - b.index : a.start - b.start)
    .map(({ item }) => item)
}

/** Only clock values are end times; explicit units identify a duration. */
export function programEndKind(value: string): 'end' | 'duration' | 'other' {
  if (startMinutes(value) !== Infinity) return 'end'
  if (/^(?:\d+(?:[.,]\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m|days?|d)\s*)+$/i.test(value?.trim() ?? '')) return 'duration'
  return 'other'
}
