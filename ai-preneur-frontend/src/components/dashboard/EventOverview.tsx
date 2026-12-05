import type { EventInfo, Stats } from '../../event'
import { eventDates, formatDay } from '../../event'
import { capacityMetrics, overviewMetrics } from './overviewMetrics'
import './event-overview.css'

type OverviewTab = 'Check-in' | 'Participants' | 'Program'
type Props = {
  event?: EventInfo
  stats?: Stats
  loading: boolean
  eventLoading: boolean
  statsLoading: boolean
  eventError: boolean
  statsError: boolean
  lastSuccessfulRefresh?: Date
  language: string
  t: (value: string) => string
  onRefresh: () => void
  onNavigate: (tab: OverviewTab) => void
}

function operationalStatus(event: EventInfo | undefined) {
  if (!event || !/^\d{4}-\d{2}-\d{2}$/.test(event.starts_on) || !/^\d{4}-\d{2}-\d{2}$/.test(event.ends_on)) return 'Event status unavailable'
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  if (today < event.starts_on) return 'Event upcoming'
  if (today > event.ends_on) return 'Event completed'
  return 'Event in progress'
}

function number(value: number | undefined, language: string) {
  return value === undefined ? '—' : new Intl.NumberFormat(language).format(value)
}

export function EventOverview({ event, stats, loading, eventLoading, statsLoading, eventError, statsError, lastSuccessfulRefresh, language, t, onRefresh, onNavigate }: Props) {
  const metrics = stats ? overviewMetrics(stats) : undefined
  const capacity = event ? capacityMetrics(event, metrics?.registered) : undefined
  const metricCards = [
    ['Confirmed registrations', metrics?.registered],
    ['Unique attendees', metrics?.attendees],
    ['Total check-ins', metrics?.checkins],
    ['Cancelled registrations', metrics?.cancelled],
    ['Confirmed participant attendance rate', metrics?.registered === 0 ? t('N/A') : metrics?.rate === undefined ? undefined : `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(metrics.rate)}%`],
  ] as const
  const maxDaily = Math.max(0, ...(metrics?.days.map(row => row.total) ?? []))

  return <section className="event-overview" aria-labelledby="overview-heading" aria-busy={loading}>
    <header className="event-overview-heading">
      <div>
        <p className="event-overview-eyebrow">{t('AI-PRENEUR · EVENT OPERATIONS')}</p>
        <h2 id="overview-heading">{t('Event overview')}</h2>
        <p className="event-overview-subtitle">{t('Operational snapshot from event data')}</p>
      </div>
      <button type="button" className="event-overview-refresh" onClick={onRefresh} disabled={loading}>
        <span aria-hidden="true">↻</span> {t(loading ? 'Refreshing overview…' : 'Refresh overview')}
      </button>
    </header>

    <section className="event-overview-event" aria-label={t('Event details')}>
      <div className="event-overview-event-main">
        <span className={`event-overview-status ${event ? operationalStatus(event) === 'Event in progress' ? 'is-active' : '' : ''}`}>
          <span aria-hidden="true" className="event-overview-status-dot" />{t(eventLoading && !event ? 'Loading event data…' : operationalStatus(event))}
        </span>
        <h3>{event?.name || 'AI-PRENEUR'}</h3>
        <p>{event ? eventDates(event, language) : eventLoading ? t('Loading event data…') : t('Event dates unavailable')}</p>
        {event?.venue && <p className="event-overview-venue">{event.venue}</p>}
      </div>
      <div className="event-overview-status-grid">
        <div>
          <span>{t('Registration availability')}</span>
          <strong className={eventError || !event ? 'is-unavailable' : event.registration_available ? 'is-open' : 'is-closed'}>
            {eventError && !event ? t('Unavailable') : event ? t(event.registration_available ? 'Available now' : 'Unavailable') : eventLoading ? t('Loading event data…') : t('Unavailable')}
          </strong>
        </div>
        <div>
          <span>{t('Configured capacity')}</span>
          <strong>{!event ? eventLoading ? t('Loading…') : '—' : capacity?.capacity === undefined ? t('Unavailable') : capacity.capacity === 0 ? t('Unlimited') : number(capacity.capacity, language)}</strong>
        </div>
        <div>
          <span>{t('Capacity utilization')}</span>
          <strong>{!event ? eventLoading ? t('Loading…') : '—' : capacity?.capacity === 0 ? t('Not applicable') : capacity?.utilization === undefined ? t('Unavailable') : `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(capacity.utilization)}%`}</strong>
        </div>
      </div>
    </section>

    {(eventError || statsError) && <div className="event-overview-notice" role="alert">
      <p>{t('Some overview data could not be refreshed. Available values are preserved.')}</p>
      {(eventError && event || statsError && stats) && <small>{t('Showing the last successfully loaded values for the affected data.')}</small>}
      <button type="button" onClick={onRefresh} disabled={loading}>{t('Retry overview')}</button>
    </div>}

    <section aria-labelledby="overview-metrics-heading" className="event-overview-section">
      <div className="event-overview-section-heading"><h3 id="overview-metrics-heading">{t('Participation at a glance')}</h3>
        <p>{t('Last successful refresh')} · {lastSuccessfulRefresh ? <time dateTime={lastSuccessfulRefresh.toISOString()}>{new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Algiers' }).format(lastSuccessfulRefresh)}</time> : <span>{t('No successful refresh yet')}</span>}</p>
      </div>
      {statsLoading && !stats ? <div className="event-overview-loading" role="status">{t('Loading overview data…')}</div> : statsError && !stats ? <div className="event-overview-empty" role="status">{t('Participation data unavailable.')}</div> : stats ? <>
        <div className="event-overview-metrics">
          {metricCards.map(([label, value]) => <article key={label} className="event-overview-metric">
            <span>{t(label)}</span><strong>{typeof value === 'string' ? value : number(value, language)}</strong>
          </article>)}
        </div>
        {metrics?.warnings.length || capacity?.inconsistent ? <p className="event-overview-warning" role="alert">{t('The API returned inconsistent values. Review the source data before relying on these figures.')}</p> : null}
      </> : <div className="event-overview-loading" role="status">{t('Loading overview data…')}</div>}
    </section>

    <section className="event-overview-section" aria-labelledby="overview-daily-heading">
      <div className="event-overview-section-heading"><h3 id="overview-daily-heading">{t('Daily attendance')}</h3><span>{t('Recorded check-ins by event date')}</span></div>
      {statsLoading && !stats ? <div className="event-overview-loading" role="status">{t('Loading overview data…')}</div> : statsError && !stats ? <div className="event-overview-empty">{t('Daily attendance data unavailable.')}</div> : metrics?.days.length ? <ol className="event-overview-chart" aria-label={t('Daily attendance')}>
        {metrics.days.map((row, index) => <li key={`${row.day}-${index}`}>
          <time dateTime={row.day}>{formatDay(row.day, language)}</time>
          <span className="event-overview-bar-track" aria-hidden="true"><span style={{ width: `${maxDaily ? Math.max(0, (row.total / maxDaily) * 100) : 0}%` }} /></span>
          <strong>{number(row.total, language)} <span>{t('check-ins')}</span></strong>
        </li>)}
      </ol> : stats ? <p className="event-overview-empty">{t('No attendance has been recorded yet.')}</p> : null}
      {statsError && stats && <p className="event-overview-stale" role="status">{t('Daily attendance may be out of date.')}</p>}
    </section>

    <nav className="event-overview-quick-actions" aria-label={t('Quick actions')}>
      <h3>{t('Quick actions')}</h3>
      {(['Check-in', 'Participants', 'Program'] as const).map(tab => <button type="button" key={tab} onClick={() => onNavigate(tab)}>
        <span>{t(tab === 'Check-in' ? 'Reception' : tab)}</span><span aria-hidden="true">↗</span>
      </button>)}
    </nav>
  </section>
}
