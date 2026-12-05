import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../../api'
import { eventApi } from '../../event'
import type { EventInfo } from '../../event'
import { usePreferences } from '../../preferences'
import './participants-directory.css'

type Participant = {
  id: number
  name: string
  email: string
  organization: string
  club: string
  code: string
  status: 'confirmed' | 'cancelled'
  checkins: string[]
  activities: string[]
}
type ParticipantPage = { items: Participant[]; total: number }
type Props = {
  refresh: () => Promise<void>
  onDirtyChange: (dirty: boolean) => void
  onSessionExpired: (reason: unknown) => boolean
  onReceptionHandoff: (code: string) => void
}

const PAGE_SIZE = 50
const emptyPage: ParticipantPage = { items: [], total: 0 }

export function ParticipantsDirectory({ refresh, onDirtyChange, onSessionExpired, onReceptionHandoff }: Props) {
  const { t, language } = usePreferences()
  const tx = (key: string, values: Record<string, string | number> = {}) => Object.entries(values).reduce((text, [name, value]) => text.split(`{{${name}}}`).join(new Intl.NumberFormat(language).format(Number(value))), t(key))
  const attendanceLabel = (count: number) => count === 1 ? t('1 day') : tx('{{count}} days', { count })
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ParticipantPage>()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<number>()
  const [uncertain, setUncertain] = useState<Participant>()
  const [selected, setSelected] = useState<Participant>()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [confirming, setConfirming] = useState<Participant>()
  const sequence = useRef(0)
  const mutationLock = useRef(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const confirmDialogRef = useRef<HTMLDialogElement>(null)
  const detailsReturnFocus = useRef<HTMLElement | null>(null)
  const detailsButtonRefs = useRef(new Map<number, HTMLButtonElement>())
  const pending = search.trim() !== query || busyId !== undefined || !!uncertain
  const maxPage = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))

  useEffect(() => { onDirtyChange(pending) }, [pending, search, query, busyId, uncertain, onDirtyChange])

  const load = useCallback(async (targetQuery: string, targetPage: number) => {
    const current = ++sequence.current
    setLoading(true); setLoadError(false); setError('')
    try {
      const result = await eventApi<ParticipantPage>(`participants/?q=${encodeURIComponent(targetQuery)}&page=${targetPage}`)
      if (current !== sequence.current) return
      if (!result || !Array.isArray(result.items) || !Number.isFinite(result.total)) throw new Error('Participant list response is invalid.')
      const lastPage = Math.max(1, Math.ceil(result.total / PAGE_SIZE))
      if (targetPage > lastPage) { setData(result); setPage(lastPage); return }
      setData(result)
    } catch (reason) {
      if (current !== sequence.current) return
      if (onSessionExpired(reason)) return
      setLoadError(true); setError(reason instanceof Error ? reason.message : t('The request failed.'))
    } finally { if (current === sequence.current) setLoading(false) }
  }, [onSessionExpired, t])

  useEffect(() => { void load(query, page); return () => { sequence.current++ } }, [query, page, load])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (dialogOpen && !dialog.open) dialog.showModal()
    else if (!dialogOpen && dialog.open) dialog.close()
  }, [dialogOpen])
  useEffect(() => {
    const dialog = confirmDialogRef.current
    if (!dialog) return
    if (confirming && !dialog.open) dialog.showModal()
    else if (!confirming && dialog.open) dialog.close()
  }, [confirming])

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    const next = search.trim().slice(0, 160)
    setSearch(next); setError(''); setMessage('')
    if (next === query) { void load(next, 1); setPage(1) }
    else { setPage(1); setQuery(next) }
    onDirtyChange(false)
  }

  function openDetails(row: Participant, trigger: HTMLElement) {
    detailsReturnFocus.current = trigger
    setSelected(row); setDialogOpen(true)
  }

  function closeDetails() {
    setDialogOpen(false); setSelected(undefined)
    window.setTimeout(() => detailsReturnFocus.current?.focus(), 0)
  }

  async function reconcile(row: Participant) {
    setError(''); setMessage('')
    try {
      const result = await eventApi<ParticipantPage>(`participants/?q=${encodeURIComponent(row.code)}&page=1`)
      const current = result.items.find(item => item.code.toLowerCase() === row.code.toLowerCase())
      if (!current) { setError(t('The participant status could not be verified. Search again before taking another action.')); return }
      setData(previous => previous ? { ...previous, items: previous.items.map(item => item.id === current.id ? current : item) } : previous)
      setSelected(current); setUncertain(undefined)
      setMessage(t('The latest participant status has been checked.'))
    } catch (reason) {
      if (!onSessionExpired(reason)) setError(t('The participant status could not be verified. Search again before taking another action.'))
    }
  }

  async function retryDashboardRefresh() {
    setError('')
    try { await refresh(); setMessage(t('Dashboard data refreshed.')) }
    catch (reason) { if (!onSessionExpired(reason)) setError(t('Dashboard data could not be refreshed. Try again.')) }
  }

  async function changeStatus(row: Participant) {
    if (mutationLock.current || busyId !== undefined) return
    mutationLock.current = true; setBusyId(row.id); setError(''); setMessage(''); onDirtyChange(true)
    const nextStatus = row.status === 'confirmed' ? 'cancelled' : 'confirmed'
    let unresolved = false
    try {
      await eventApi(`participants/${row.id}/`, 'PATCH', { status: nextStatus })
      setData(previous => previous ? { ...previous, items: previous.items.map(item => item.id === row.id ? { ...item, status: nextStatus } : item) } : previous)
      setSelected(previous => previous?.id === row.id ? { ...previous, status: nextStatus } : previous)
      setMessage(t(nextStatus === 'cancelled' ? 'Registration cancelled. Historical attendance is preserved.' : 'Registration restored.'))
      // A committed status change remains successful even when either refresh fails.
      try { await load(query, page) } catch { /* load reports the refresh failure */ }
      try { await refresh() } catch { setError(t('The registration change was saved, but dashboard data could not be refreshed. Retry refresh.')) }
    } catch (reason) {
      if (onSessionExpired(reason)) return
      if (reason instanceof ApiError && reason.outcome === 'uncertain') {
        unresolved = true; setUncertain(row); onDirtyChange(true); setError(t('The result of this change is uncertain. Check the participant status before taking another action.'))
      } else setError(reason instanceof Error ? reason.message : t('The request failed.'))
    } finally {
      mutationLock.current = false; setBusyId(undefined); onDirtyChange(search.trim() !== query || unresolved || !!uncertain)
    }
  }

  const matching = data?.items ?? emptyPage.items
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))
  const pagination = (position: 'top' | 'bottom') => <nav className="participants-pagination" aria-label={t(position === 'top' ? 'Pagination before participant list' : 'Pagination after participant list')}><button className="participants-secondary" type="button" disabled={page <= 1 || loading} onClick={() => setPage(value => Math.max(1, value - 1))}>{t('Previous')}</button><span aria-live="polite">{tx('Page {{page}} of {{pages}}', { page, pages: pageCount })}</span><button className="participants-secondary" type="button" disabled={page >= pageCount || loading} onClick={() => setPage(value => value + 1)}>{t('Next')}</button></nav>
  return <section className="participants-directory" aria-labelledby="participants-title" aria-busy={loading}>
    <header className="participants-heading"><div><p className="participants-eyebrow">{t('OPERATIONS')}</p><h2 id="participants-title">{t('Participants')}</h2><p>{t('Search registrations and review participant details or status.')}</p></div><span className="participants-total">{data ? tx('{{count}} registrations', { count: data.total }) : t('Participant directory')}</span></header>
    <form className="participants-search" onSubmit={submitSearch} role="search">
      <label htmlFor="participants-search-input">{t('Search participants')}</label>
      <p id="participants-search-help">{t('Search by name, email, organization, club, or exact registration code.')}</p>
      <div className="participants-search-row"><input id="participants-search-input" aria-describedby="participants-search-help" value={search} maxLength={160} onChange={event => setSearch(event.target.value)} placeholder={t('Enter a name or registration code')} /><button className="participants-primary" type="submit">{t('Search')}</button>{query && <button className="participants-secondary" type="button" onClick={() => { setSearch(''); setQuery(''); setPage(1) }}>{t('Clear')}</button>}</div>
    </form>
    {message && <p className="participants-notice" role="status">{message}</p>}
    {error && <div className="participants-error" role="alert"><p>{error}</p>{uncertain && <button className="participants-secondary" type="button" onClick={() => void reconcile(uncertain)}>{t('Check participant status')}</button>}{loadError && <button className="participants-secondary" type="button" onClick={() => void load(query, page)}>{t('Retry')}</button>}{!loadError && !uncertain && <button className="participants-secondary" type="button" onClick={() => void retryDashboardRefresh()}>{t('Retry refresh')}</button>}</div>}
    {loading ? <p className="participants-state" role="status">{t('Loading participants…')}</p> : loadError ? null : !data?.total ? <div className="participants-empty"><h3>{t(query ? 'No participants found' : 'No registrations yet')}</h3><p>{t(query ? 'Try another search term.' : 'New registrations will appear here.')}</p></div> : <>
      {pagination('top')}
      <div className="participants-table-wrap"><table className="participants-table"><caption className="visually-hidden">{tx('Participant registrations, page {{page}} of {{pages}}', { page, pages: pageCount })}</caption><thead><tr><th scope="col">{t('Participant')}</th><th scope="col">{t('Organization')}</th><th scope="col">{t('Registration status')}</th><th scope="col">{t('Attendance')}</th><th scope="col"><span className="visually-hidden">{t('Actions')}</span></th></tr></thead><tbody>{matching.map(row => <tr key={row.id}><td><strong><bdi dir="auto">{row.name}</bdi></strong><span className="participants-secondary-line"><bdi dir="auto">{row.club || row.organization || t('No organization provided')}</bdi></span></td><td><bdi dir="auto">{row.organization || t('Not provided')}</bdi></td><td><span className={`participant-status participant-status-${row.status}`}>{t(row.status)}</span></td><td>{attendanceLabel(row.checkins.length)}</td><td><button className="participants-link" type="button" ref={node => { if (node) detailsButtonRefs.current.set(row.id, node); else detailsButtonRefs.current.delete(row.id) }} onClick={event => openDetails(row, event.currentTarget)}>{t('View details')}</button></td></tr>)}</tbody></table></div>
      <div className="participants-mobile-list">{matching.map(row => <article className="participant-mobile-card" key={row.id}><div className="participant-card-head"><div><h3><bdi dir="auto">{row.name}</bdi></h3><p><bdi dir="auto">{row.club || row.organization || t('No organization provided')}</bdi></p></div><span className={`participant-status participant-status-${row.status}`}>{t(row.status)}</span></div><p className="participant-card-attendance">{attendanceLabel(row.checkins.length)}</p><button className="participants-link" type="button" onClick={event => openDetails(row, event.currentTarget)}>{t('View details')}</button></article>)}</div>
      {pagination('bottom')}
    </>}
    <dialog ref={dialogRef} className="participant-details-dialog" aria-labelledby="participant-details-title" onCancel={event => { event.preventDefault(); closeDetails() }} onClose={() => { setDialogOpen(false); setSelected(undefined) }}>
      {selected && <><header><div><p className="participants-eyebrow">{t('PARTICIPANT RECORD')}</p><h2 id="participant-details-title"><bdi dir="auto">{selected.name}</bdi></h2></div><button className="participants-close" type="button" aria-label={t('Close details')} onClick={closeDetails}>×</button></header><dl className="participant-details-list"><div><dt>{t('Registration status')}</dt><dd><span className={`participant-status participant-status-${selected.status}`}>{t(selected.status)}</span></dd></div><div><dt>{t('Email')}</dt><dd><bdi dir="auto">{selected.email || t('Not provided')}</bdi></dd></div><div><dt>{t('Organization')}</dt><dd><bdi dir="auto">{selected.organization || t('Not provided')}</bdi></dd></div>{selected.club && <div><dt>{t('Club')}</dt><dd><bdi dir="auto">{selected.club}</bdi></dd></div>}<div><dt>{t('Registration code')}</dt><dd><code dir="ltr">{selected.code}</code></dd></div><div><dt>{t('Activities')}</dt><dd>{selected.activities.length ? selected.activities.map(activity => t(activity)).join(', ') : t('Not provided')}</dd></div><div><dt>{t('Recorded attendance')}</dt><dd>{selected.checkins.length ? selected.checkins.map(day => new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`)).replace(/[\u200e\u200f]/g, '')).join(', ') : t('No attendance recorded')}</dd></div></dl><div className="participant-detail-actions"><button className="participants-primary" type="button" onClick={() => onReceptionHandoff(selected.code)}>{t('Open in Reception')}</button><button className="participants-secondary" type="button" disabled={busyId !== undefined || !!uncertain} onClick={() => setConfirming(selected)}>{t(selected.status === 'confirmed' ? 'Cancel registration' : 'Restore registration')}</button><button className="participants-close-action" type="button" onClick={closeDetails}>{t('Close')}</button></div></>}
    </dialog>
    <dialog ref={confirmDialogRef} className="participants-confirm" aria-labelledby="participants-confirm-title" aria-describedby="participants-confirm-description" onCancel={event => { event.preventDefault(); setConfirming(undefined) }} onClose={() => setConfirming(undefined)}>
      {confirming && <><h2 id="participants-confirm-title">{t(confirming.status === 'confirmed' ? 'Cancel this registration?' : 'Restore this registration?')}</h2><p id="participants-confirm-description">{t(confirming.status === 'confirmed' ? 'This will change the registration status. Historical attendance will remain recorded.' : 'This will request restoration under the current event capacity and participation limits.')}</p><div><button className="participants-secondary" type="button" onClick={() => setConfirming(undefined)}>{t('Keep registration')}</button><button className={confirming.status === 'confirmed' ? 'participants-danger' : 'participants-primary'} type="button" disabled={busyId !== undefined || !!uncertain} onClick={() => { const row = confirming; closeDetails(); setConfirming(undefined); void changeStatus(row) }}>{t(confirming.status === 'confirmed' ? 'Confirm cancellation' : 'Confirm restoration')}</button></div></>}
    </dialog>
  </section>
}
