import { useEffect, useId, useState } from 'react'
import { formatDay, type EventInfo, type ProgramItem, type Speaker } from '../event'
import { usePreferences } from '../preferences'
import { attendanceProgress, dailyAttendance, eventOpeningTime, eventSessionState, openingCountdown, participationMetrics, type StatisticsState } from './eventDashboardData'
import { programEndKind } from './programSchedule'
import { Icon } from './Icon'
import './event-dashboard.css'

type DashboardProps = {
  event?: EventInfo; days: string[]; program: ProgramItem[]; speakers: Map<number, Speaker>; now: Date
  statistics: StatisticsState; eventLoadError: boolean
  onSelect: (item: ProgramItem) => void; onRetry: () => void
}

function DashboardActivity({ item, speakers, onSelect }: { item: ProgramItem; speakers: Map<number, Speaker>; onSelect: (item: ProgramItem) => void }) {
  const { t, language } = usePreferences()
  const speaker = (item.speakers ?? []).map(id => speakers.get(id)?.name).filter(Boolean).join(' · ') || item.speaker
  return <article className="event-dashboard-activity">
    <h4><button type="button" aria-haspopup="dialog" onClick={() => onSelect(item)}>{item.title || t('View activity')}<Icon name="arrow" size={18} /></button></h4>
    <p className="event-dashboard-session-time">{formatDay(item.day, language)}{item.time && <> · <bdi>{item.time}</bdi></>}{item.end && <>{programEndKind(item.end) === 'end' ? ' — ' : ` · ${t(programEndKind(item.end) === 'duration' ? 'Duration' : 'End time / duration')}: `}<bdi>{item.end}</bdi></>}</p>
    {item.desc && <p>{item.desc}</p>}
    {(speaker || item.room) && <dl className="event-dashboard-session-meta">{speaker && <div><dt>{t('HOST / SPEAKER')}</dt><dd>{speaker}</dd></div>}{item.room && <div><dt>{t('LOCATION')}</dt><dd>{item.room}</dd></div>}</dl>}
  </article>
}

function OpeningCountdown({ target, remaining }: { target: number; remaining: NonNullable<ReturnType<typeof openingCountdown>> }) {
  const { t, language } = usePreferences()
  const number = new Intl.NumberFormat(language, { minimumIntegerDigits: 2, useGrouping: false })
  return <div className="event-dashboard-countdown" role="timer" aria-label={t('Countdown to opening')} aria-live="off">
    <p>{t('Opening in')}</p>
    <dl>{([['Days', remaining.days], ['Hours', remaining.hours], ['Minutes', remaining.minutes], ['Seconds', remaining.seconds]] as const).map(([label, value]) =>
      <div key={label}><dt>{t(label)}</dt><dd>{number.format(value)}</dd></div>
    )}</dl>
    <time dateTime={new Date(target).toISOString()}>{new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers', timeZoneName: 'short' }).format(new Date(target))}</time>
  </div>
}

export function EventDashboard({ event, days, program, speakers, now, statistics, eventLoadError, onSelect, onRetry }: DashboardProps) {
  const { t, language } = usePreferences()
  const titleId = useId()
  const [countdownNow, setCountdownNow] = useState(() => now.getTime())
  const clock = Math.max(now.getTime(), countdownNow)
  const opening = eventOpeningTime(event, program)
  const state = eventSessionState(event, program, new Date(clock))
  const countingDown = state.state === 'upcoming' && opening !== null && opening > clock
  const remaining = countingDown ? openingCountdown(opening, clock) : null
  useEffect(() => {
    if (!countingDown) return
    const tick = () => setCountdownNow(Date.now())
    tick()
    const timer = window.setInterval(tick, 1000)
    const syncWhenVisible = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', syncWhenVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', syncWhenVisible)
    }
  }, [opening, countingDown])
  const data = statistics.status === 'ready' ? statistics.data : undefined
  const metrics = participationMetrics(data)
  const number = (value: number | null) => value === null ? '—' : value.toLocaleString(language)
  const percent = metrics.rate === null ? '—' : new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 }).format(metrics.rate / 100)
  const stateLabels = { upcoming: 'Event upcoming', ongoing: 'Sessions in progress', completed: 'Event completed', between: 'Between sessions', unavailable: 'Schedule unavailable' }
  const emptyLabels = { upcoming: 'The event is coming up.', completed: 'The event has concluded.', between: 'No session in progress', unavailable: eventLoadError ? 'Schedule unavailable' : 'Loading program…', ongoing: '' }
  return <section className="event-dashboard" id="live" aria-labelledby={titleId}>
    <div className="event-dashboard-shell">
      <header className="event-dashboard-heading"><h2 id={titleId}>{t('Follow the event in real time.')}</h2><span className="event-dashboard-state" data-active={state.state === 'ongoing'}>{t(!event && !eventLoadError ? 'Loading program…' : stateLabels[state.state])}</span></header>
      <div className="event-dashboard-sessions">
        <section className="event-dashboard-panel"><h3>{t('Current session')}</h3>{countingDown && remaining && opening !== null ? <OpeningCountdown target={opening} remaining={remaining} /> : state.active.length ? state.active.map(item => <DashboardActivity key={item.id} item={item} speakers={speakers} onSelect={onSelect} />) : <p className="event-dashboard-empty" role="status">{t(emptyLabels[state.state])}</p>}</section>
        <section className="event-dashboard-panel"><h3>{t('Upcoming activity')}</h3>{state.next ? <DashboardActivity item={state.next} speakers={speakers} onSelect={onSelect} /> : <p className="event-dashboard-empty">{t(state.state === 'unavailable' ? emptyLabels.unavailable : state.state === 'completed' ? 'The event has concluded.' : 'No upcoming session')}</p>}</section>
      </div>
      <section className="event-dashboard-participation" aria-label={t('Participation statistics')} aria-busy={statistics.status === 'loading'}>
        <div className="event-dashboard-metrics-heading"><h3>{t('Participation statistics')}</h3>{statistics.status === 'ready' && <p>{t('Participation updated')}: <time dateTime={statistics.updatedAt.toISOString()}>{new Intl.DateTimeFormat(language, { timeStyle: 'short', timeZone: 'Africa/Algiers' }).format(statistics.updatedAt)}</time></p>}</div>
        {statistics.status === 'loading' && <p role="status" className="event-dashboard-notice">{t('Loading participation data…')}</p>}
        {statistics.status === 'error' && <div className="event-dashboard-notice"><p role="alert">{t('Participation data unavailable.')}</p><button type="button" onClick={onRetry}>{t('Retry statistics')}</button></div>}
        <dl className="event-dashboard-metrics">
          <div><dt>{t('REGISTERED PARTICIPANTS')}</dt><dd>{number(metrics.registered)}</dd></div>
          <div><dt>{t('VERIFIED ATTENDEES')}</dt><dd>{number(metrics.attendees)}</dd></div>
          <div><dt>{t('Attendance rate')}</dt><dd>{percent}</dd>{metrics.rate === null && <p>{t(metrics.registered === 0 ? 'No registrations yet.' : 'Attendance rate unavailable.')}</p>}</div>
        </dl>
        <h3 className="event-dashboard-daily-heading">{t('Daily attendance')}</h3>
        {days.length ? <ul className="event-dashboard-days">{days.map(date => {
          const total = dailyAttendance(data, date)
          const progress = attendanceProgress(total, metrics.registered)
          return <li key={date}><div><time dateTime={date}>{formatDay(date, language)}</time><span>{number(total)} {total !== null && t('checked in')}</span></div>{progress !== null && <progress max="100" value={progress} aria-label={`${formatDay(date, language)} · ${number(total)} ${t('checked in')}`} />}</li>
        })}</ul> : <p className="event-dashboard-empty">{t(eventLoadError ? 'Schedule unavailable' : 'Loading program…')}</p>}
      </section>
    </div>
  </section>
}
