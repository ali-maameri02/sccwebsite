import type { Stats } from '../../event'
import { formatDay } from '../../event'
import { usePreferences } from '../../preferences'
import type { RecentAttendance } from './receptionData'

export function AttendanceOverview({ day, stats, recent, loading, error, onRefresh }: { day: string; stats?: Stats; recent?: RecentAttendance[]; loading: boolean; error: boolean; onRefresh: () => void }) {
  const { t, language } = usePreferences()
  const count = stats?.by_day.find(item => item.day === day)?.total ?? (stats ? 0 : undefined)
  return <section className="reception-overview" aria-labelledby="reception-overview-title" aria-busy={loading}>
    <div className="reception-section-heading"><h3 id="reception-overview-title">{t('Daily attendance')}</h3><button className="reception-secondary" type="button" disabled={loading} onClick={onRefresh}>{t('Refresh attendance')}</button></div>
    <div className="reception-metrics"><div><span>{day ? formatDay(day, language) : t('Select an event date')}</span><strong>{day && count !== undefined ? new Intl.NumberFormat(language).format(count) : '—'}</strong></div><div><span>{t('Confirmed registrations')}</span><strong>{stats ? new Intl.NumberFormat(language).format(stats.registered) : '—'}</strong></div></div>
    {loading && <p role="status">{t('Refreshing attendance…')}</p>}
    {error && <p role="alert">{t('Attendance overview could not be refreshed. Previous values may be out of date.')}</p>}
    <h4>{t('Recent attendance')}</h4><p className="reception-help">{t('Latest 100 event check-ins only. This is not a complete daily register.')}</p>
    {recent ? <ul className="reception-recent">{recent.filter(row => row.day === day).slice(0, 8).map((row, index) => <li key={`${row.registration__code}-${row.day}-${index}`}><span><bdi dir="auto">{row.registration__name}</bdi></span><time dateTime={row.checked_at}>{new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }).format(new Date(row.checked_at))}</time></li>)}</ul> : !loading && <p>{t('Recent attendance is unavailable.')}</p>}
    {recent && day && !recent.some(row => row.day === day) && <p>{t('No entries for this day in the recent list.')}</p>}
  </section>
}
