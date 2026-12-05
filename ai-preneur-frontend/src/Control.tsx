import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api, isSessionFailure } from './api'
import { eventApi, eventDays, fields, formatDay } from './event'
import type { Access, CheckInResult, EventInfo, Stats } from './event'
import { EventContentEditor, OrganizationEditor } from './EventContentEditor'
import { PreferenceControls, usePreferences } from './preferences'
import { ReceptionWorkspace } from './components/reception/ReceptionWorkspace'
import { EventOverview } from './components/dashboard/EventOverview'
import { algiersDate, isEventDay } from './components/reception/receptionData'
import './control.css'

type Participant = {
  id: number; name: string; email: string; organization: string; club: string; phone: string
  code: string; status: 'confirmed' | 'cancelled'; checkins: string[]; activities: string[]
}
type ParticipantPage = { items: Participant[]; total: number }
type Tab = 'Overview' | 'Participants' | 'Check-in' | 'Speakers' | 'Program' | 'Organizations' | 'Settings'

export default function Control() {
  const { t, language } = usePreferences()
  const [loggingOut, setLoggingOut] = useState(false)
  const [receptionBusy, setReceptionBusy] = useState(false)
  const receptionBusyRef = useRef(false)
  const [access, setAccess] = useState<Access>()
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<Tab>(() => tabFromLocation())
  const [mobileNav, setMobileNav] = useState(false)
  const [dirtyPanels, setDirtyPanels] = useState<Record<string, boolean>>({})
  const dirty = Object.values(dirtyPanels).some(Boolean)
  const dirtyPanelsRef = useRef<Record<string, boolean>>({})
  const drawerRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const [stats, setStats] = useState<Stats>()
  const [event, setEvent] = useState<EventInfo>()
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [eventLoading, setEventLoading] = useState(true)
  const [statsLoading, setStatsLoading] = useState(true)
  const [eventLoadError, setEventLoadError] = useState(false)
  const [statsLoadError, setStatsLoadError] = useState(false)
  const [lastSuccessfulRefresh, setLastSuccessfulRefresh] = useState<Date>()
  const [message, setMessage] = useState('')

  const expireSession = useCallback((reason?: unknown) => {
    if (!isSessionFailure(reason)) return false
    setAccess({ authenticated: false, can_manage: false })
    setEvent(undefined)
    setStats(undefined)
    dirtyPanelsRef.current = {}
    setDirtyPanels({})
    setMobileNav(false)
    setSessionExpired(true)
    setError(t('Your session expired or reception access is unavailable. Sign in again.'))
    return true
  }, [t])
  const reportError = useCallback((reason: unknown) => {
    if (!expireSession(reason)) { setSessionExpired(false); setError(reason instanceof Error ? reason.message : t('The request failed.')) }
  }, [expireSession, t])
  const markDirty = useCallback((panel: string, value: boolean) => {
    const current = dirtyPanelsRef.current
    if (current[panel] === value) return
    const next = { ...current, [panel]: value }
    dirtyPanelsRef.current = next
    setDirtyPanels(next)
  }, [])
  const participantsDirty = useCallback((value: boolean) => markDirty('participants', value), [markDirty])
  const receptionDirty = useCallback((value: boolean) => markDirty('reception', value), [markDirty])
  const contentDirty = useCallback((value: boolean) => markDirty('content', value), [markDirty])
  const organizationsDirty = useCallback((value: boolean) => markDirty('organizations', value), [markDirty])
  const coverDirty = useCallback((value: boolean) => markDirty('cover', value), [markDirty])
  const settingsDirty = useCallback((value: boolean) => markDirty('settings', value), [markDirty])
  const onReceptionBusyChange = useCallback((value: boolean) => { receptionBusyRef.current = value; setReceptionBusy(value) }, [])
  const onReceptionAccessLost = useCallback(() => {
    setAccess({ authenticated: false, can_manage: false })
    setEvent(undefined)
    setStats(undefined)
    dirtyPanelsRef.current = {}
    setDirtyPanels({})
    setMobileNav(false)
    setSessionExpired(true)
    setError(t('Your session expired or reception access is unavailable. Sign in again.'))
  }, [t])
  const onSessionExpired = useCallback((reason: unknown) => expireSession(reason), [expireSession])

  async function authenticate() {
    setAccess(await eventApi<Access>('access/'))
    setSessionExpired(false)
    setError('')
  }
  useEffect(() => { void authenticate().catch(reportError) }, [reportError])
  useEffect(() => {
    const sync = () => {
      const operationBusy = receptionBusyRef.current || receptionBusy
      if (operationBusy || dirtyPanelsRef.current && Object.values(dirtyPanelsRef.current).some(Boolean)) {
        const url = new URL(window.location.href)
        url.searchParams.set('view', tabToView(tab))
        window.history.pushState({ view: tabToView(tab) }, '', url)
        setMessage(t(operationBusy ? 'Finish or reconcile the current reception operation before leaving.' : 'Save or discard your changes before leaving this section.'))
        return
      }
      setMessage('')
      setTab(tabFromLocation())
    }
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [receptionBusy, dirty, tab, t])
  function navigate(next: Tab) {
    if (next === tab || busy) return
    const hasDirtyPanel = Object.values(dirtyPanelsRef.current).some(Boolean)
    if (receptionBusyRef.current || receptionBusy || hasDirtyPanel || dirty) { setMessage(t(receptionBusyRef.current || receptionBusy ? 'Finish or reconcile the current reception operation before leaving.' : 'Save or discard your changes before leaving this section.')); setMobileNav(false); return }
    setError(''); setMessage(''); setMobileNav(false)
    const url = new URL(window.location.href); url.searchParams.set('view', tabToView(next))
    window.history.pushState({ view: tabToView(next) }, '', url)
    setTab(next)
    document.querySelector('main.control-shell h1')?.scrollIntoView({ block: 'start' })
  }
  function guardPublicNavigation(event: React.MouseEvent<HTMLAnchorElement>) {
    const operationBusy = receptionBusyRef.current || receptionBusy
    if (!operationBusy && !Object.values(dirtyPanelsRef.current).some(Boolean) && !dirty) return
    event.preventDefault()
    setMessage(t(operationBusy ? 'Finish or reconcile the current reception operation before leaving.' : 'Save or discard your changes before leaving this section.'))
  }
  function tabFromLocation(): Tab {
    const view = new URLSearchParams(window.location.search).get('view')
    return ({ overview: 'Overview', participants: 'Participants', reception: 'Check-in', speakers: 'Speakers', program: 'Program', organizations: 'Organizations', settings: 'Settings' } as const)[view || ''] || 'Overview'
  }
  function tabToView(value: Tab) { return ({ Overview: 'overview', Participants: 'participants', 'Check-in': 'reception', Speakers: 'speakers', Program: 'program', Organizations: 'organizations', Settings: 'settings' } as const)[value] }

  async function refresh() {
    setOverviewLoading(true)
    setEventLoading(true)
    setStatsLoading(true)
    try {
      const detailsPromise = eventApi<EventInfo>('event/').then(value => {
        setEvent(value); setEventLoadError(false); setEventLoading(false)
        return value
      }, reason => { setEventLoadError(true); setEventLoading(false); throw reason })
      const countsPromise = eventApi<Stats>('statistics/').then(value => {
        setStats(value); setStatsLoadError(false); setStatsLoading(false)
        return value
      }, reason => { setStatsLoadError(true); setStatsLoading(false); throw reason })
      const [details, counts] = await Promise.allSettled([detailsPromise, countsPromise])
      const sessionFailure = [details, counts].find(result => result.status === 'rejected' && isSessionFailure(result.reason))
      if (sessionFailure?.status === 'rejected') { expireSession(sessionFailure.reason); throw sessionFailure.reason }
      if (details.status === 'fulfilled' && counts.status === 'fulfilled') setLastSuccessfulRefresh(new Date())
      if (details.status === 'rejected') throw details.reason
      if (counts.status === 'rejected') throw counts.reason
    } finally { setOverviewLoading(false); setEventLoading(false); setStatsLoading(false) }
  }
  useEffect(() => {
    if (access?.can_manage) void refresh().catch(() => undefined)
  }, [access?.can_manage])

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!Object.values(dirtyPanelsRef.current).some(Boolean) && !dirty && !receptionBusyRef.current && !receptionBusy) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, receptionBusy])

  async function run(action: () => Promise<void>, recoverSession = true): Promise<boolean> {
    setError('')
    setMessage('')
    setBusy(true)
    try { await action(); return true }
    catch (reason) { if (recoverSession) reportError(reason); else setError(reason instanceof Error ? reason.message : t('The request failed.')); return false }
    finally { setBusy(false) }
  }
  function signOut() {
    setLoggingOut(true)
    setMobileNav(false)
    void run(async () => {
      await api('auth/logout/', 'POST')
      setAccess({ authenticated: false, can_manage: false })
      setEvent(undefined)
      setStats(undefined)
      setTab('Overview')
    }).finally(() => setLoggingOut(false))
  }
  const closeDrawer = useCallback(() => setMobileNav(false), [])
  const groups: [string, Tab[]][] = [['Operations', ['Overview', 'Participants', 'Check-in']], ['Content', ['Speakers', 'Program', 'Organizations']], ['Configuration', ['Settings']]]
  const nav = <nav aria-label={t('Event management')} className="dashboard-nav">
    {groups.map(([group, items]) => <div className="dashboard-nav-group" key={group}><h2>{t(group)}</h2>{items.map(item => <button key={item} aria-current={tab === item ? 'page' : undefined} className={tab === item ? 'active' : ''} onClick={() => navigate(item)}>{t(item === 'Check-in' ? 'Reception' : item)}</button>)}</div>)}
  </nav>
  const signOutButton = <button className="dashboard-signout" disabled={busy || receptionBusy || receptionBusyRef.current || dirty || loggingOut} onClick={signOut}>{t('Sign out')}</button>
  const publicLink = <a className="dashboard-return-link" href="/" onClick={guardPublicNavigation}>{t('Return to event website')} ↗</a>
  return <div className="flow-page control-page dashboard-shell">
    {access?.can_manage && <aside className="dashboard-sidebar"><a className="dashboard-brand" href="/" onClick={guardPublicNavigation} aria-label={t('AI-PRENEUR home')}><img src={`${import.meta.env.BASE_URL}ai-preneur-logo.jpeg`} width={42} height={42} alt=""/><span>AI-PRENEUR</span><small>{t('STAFF WORKSPACE')}</small></a>{nav}{signOutButton}</aside>}
    <div className="dashboard-main">
    <header className="flow-header control-header">{access?.can_manage && <button ref={menuButtonRef} className="dashboard-menu-toggle" aria-label={t('Open navigation')} aria-haspopup="dialog" aria-expanded={mobileNav} aria-controls="dashboard-mobile-nav" onClick={() => setMobileNav(true)}><span aria-hidden="true">☰</span></button>}<div className="dashboard-header-title"><span>{t('STAFF WORKSPACE')}</span><h1>{t(tab === 'Check-in' ? 'Reception' : tab)}</h1></div><div className="dashboard-header-actions">{access?.can_manage && <span className="dashboard-return-header">{publicLink}</span>}<PreferenceControls /></div>
    </header>
    {mobileNav && <DrawerGuard drawerRef={drawerRef} returnFocus={() => menuButtonRef.current?.focus()} onClose={closeDrawer}><div className="dashboard-drawer-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setMobileNav(false) }}><aside id="dashboard-mobile-nav" role="dialog" aria-modal="true" aria-label={t('Event management')} ref={drawerRef} className="dashboard-mobile-drawer"><button className="dashboard-drawer-close" onClick={() => setMobileNav(false)}>{t('Close navigation')}</button>{nav}{publicLink}{signOutButton}</aside></div></DrawerGuard>}
    <main className="control-shell">
      {!access && !error && <p role="status">{t('Checking session…')}</p>}
      {access && !access.can_manage && <section className="flow-card control-panel">
        {access.authenticated ? <p>{t('Your account does not have permission to manage AI-PRENEUR.')}</p> : <form className="registration-form" onSubmit={e => {
          e.preventDefault()
          const credentials = fields(e.currentTarget)
          void run(async () => { await api('auth/login/', 'POST', credentials); await authenticate() }, false)
        }}>
          <label>{t('Username')}<input required autoComplete="username" name="username" /></label>
          <label>{t('Portal token or administrator password')}<input required type="password" autoComplete="current-password" name="password" /></label>
          <button className="primary" disabled={busy}>{t('Sign in')}</button>
        </form>}
      </section>}
      {access?.can_manage && <>
        {tab === 'Overview' && <EventOverview event={event} stats={stats} loading={overviewLoading} eventLoading={eventLoading} statsLoading={statsLoading} eventError={eventLoadError} statsError={statsLoadError} lastSuccessfulRefresh={lastSuccessfulRefresh} language={language} t={t} onRefresh={() => { void refresh().catch(() => undefined) }} onNavigate={navigate} />}
        {tab === 'Participants' && event && <Participants event={event} refresh={refresh} onDirtyChange={participantsDirty} onSessionExpired={onSessionExpired} />}
        {tab === 'Check-in' && event && <ReceptionWorkspace event={event} active={!loggingOut && !!access.can_manage} onRefresh={refresh} onBusyChange={onReceptionBusyChange} onDirtyChange={receptionDirty} onAccessLost={onReceptionAccessLost} />}
        {tab === 'Speakers' && <EventContentEditor key="speakers" section="speakers" onDirtyChange={contentDirty} onSessionExpired={onSessionExpired} />}
        {tab === 'Program' && event && <EventContentEditor section="program" startsOn={event.starts_on} onDirtyChange={contentDirty} onSessionExpired={onSessionExpired} />}
        {tab === 'Organizations' && <OrganizationEditor onDirtyChange={organizationsDirty} onSessionExpired={onSessionExpired} />}
        {tab === 'Settings' && event && <><EventContentEditor section="cover" onDirtyChange={coverDirty} onSessionExpired={onSessionExpired} /><EventSettings event={event} busy={busy} onDirtyChange={settingsDirty} onSave={values => run(async () => {
          await eventApi<EventInfo>('event/', 'PATCH', values)
          await refresh()
          setMessage('Event settings saved.')
        })} /></>}
      </>}
      {error && <div className="control-notice" role="alert"><p>{error}</p><button onClick={() => { setError(''); void authenticate().catch(reportError) }}>{t(sessionExpired ? 'Retry session' : 'Retry')}</button></div>}
      {message && <p className="control-notice" role="status">{message}</p>}
    </main></div>
  </div>
}

function DrawerGuard({children, drawerRef, returnFocus, onClose}: {children: ReactNode; drawerRef: React.RefObject<HTMLElement|null>; returnFocus: () => void; onClose: () => void}) {
  useEffect(() => {
    const drawer = drawerRef.current
    const focusables = () => Array.from(drawer?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]') ?? [])
    focusables()[0]?.focus()
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
      if (event.key !== 'Tab') return
      const list = focusables()
      if (!list.length) { event.preventDefault(); return }
      const first = list[0], last = list[list.length - 1]
      if (event.shiftKey && (document.activeElement === first || !drawer?.contains(document.activeElement))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !drawer?.contains(document.activeElement))) { event.preventDefault(); first.focus() }
    }
    const focus = (event: FocusEvent) => { if (drawer && !drawer.contains(event.target as Node)) focusables()[0]?.focus() }
    document.addEventListener('keydown', key)
    document.addEventListener('focusin', focus)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('focusin', focus); returnFocus() }
  }, [drawerRef, onClose, returnFocus])
  return <>{children}</>
}

function useAction(onSessionExpired?: (reason: unknown) => boolean) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(action: () => Promise<string>) {
    setError('')
    setMessage('')
    setBusy(true)
    try { setMessage(await action()) }
    catch (reason) { if (!onSessionExpired?.(reason)) setError(reason instanceof Error ? reason.message : 'The request failed.') }
    finally { setBusy(false) }
  }
  return { busy, run, error, message, setError }
}

function Notice({ error, message }: { error: string; message: string }) {
  return <>{error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}</>
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="flow-card control-panel"><h2>{title}</h2>{children}</section>
}

function Participants({ event, refresh, onDirtyChange, onSessionExpired }: { event: EventInfo; refresh: () => Promise<void>; onDirtyChange: (dirty: boolean) => void; onSessionExpired: (reason: unknown) => boolean }) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [day, setDay] = useState(() => isEventDay(algiersDate(), event) ? algiersDate() : '')
  const [rows, setRows] = useState<ParticipantPage>()
  const action = useAction(onSessionExpired)
  useEffect(() => { onDirtyChange(search.trim() !== query || action.busy) }, [search, query, action.busy, onDirtyChange])
  function runAction(work: () => Promise<string>) {
    onDirtyChange(true)
    return action.run(work).finally(() => onDirtyChange(search.trim() !== query))
  }
  const path = `participants/?q=${encodeURIComponent(query)}&page=${page}`
  useEffect(() => {
    let active = true
    eventApi<ParticipantPage>(path).then(result => { if (active) setRows(result) })
      .catch(reason => { if (active && !onSessionExpired(reason)) action.setError(reason.message) })
    return () => { active = false }
  }, [path])
  return <Panel title="Participants">
    <form className="registration-form" onSubmit={e => { e.preventDefault(); setPage(1); setQuery(search.trim()); onDirtyChange(false) }}>
      <label>Search by name, email, club, organization, or pass code<input value={search} onChange={e => { setSearch(e.target.value); onDirtyChange(e.target.value.trim() !== query || action.busy) }} /></label>
      <button className="secondary">Search</button>
    </form>
    <label>Attendance day <DaySelect event={event} value={day} onChange={setDay} /></label>
    <Notice {...action} />
    <p>{rows ? `${rows.total} matching registrations` : 'Loading participants…'}</p>
    {rows?.items.length ? <div className="control-table"><table>
      <thead><tr><th>Participant</th><th>Organization</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{rows.items.map(row => <tr key={row.id}>
        <td><strong>{row.name}</strong><br />{row.email}{row.phone && <><br />{row.phone}</>}</td>
        <td>{row.organization}<br />{row.club}</td>
        <td>{row.status}<br />{row.checkins.length} event days</td>
        <td><div className="control-actions">
          <button className="secondary" disabled={action.busy} onClick={() => void runAction(async () => {
            await eventApi(`participants/${row.id}/`, 'PATCH', { status: row.status === 'confirmed' ? 'cancelled' : 'confirmed' })
            setRows(await eventApi<ParticipantPage>(path))
            await refresh()
            return 'Registration updated.'
          })}>{row.status === 'confirmed' ? 'Cancel registration' : 'Restore registration'}</button>
          <button className="secondary" disabled={!isEventDay(day, event) || action.busy || row.status !== 'confirmed' || row.checkins.includes(day)} onClick={() => void runAction(async () => {
            const result = await eventApi<CheckInResult>('attendance/', 'POST', { code: row.code, day })
            setRows(await eventApi<ParticipantPage>(path))
            await refresh()
            return result.duplicate ? 'Attendance was already recorded.' : 'Attendance recorded.'
          })}>{row.checkins.includes(day) ? 'Checked in' : 'Check in'}</button>
        </div></td>
      </tr>)}</tbody>
    </table></div> : rows && <p>No participants match this search.</p>}
    <div className="control-actions">
      <button className="secondary" disabled={page === 1 || action.busy} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page}</span>
      <button className="secondary" disabled={!rows || rows.total <= page * 50 || action.busy} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  </Panel>
}

function DaySelect({ event, value, onChange }: { event: EventInfo; value: string; onChange: (day: string) => void }) {
  const { t, language } = usePreferences()
  return <select value={value} onChange={e => onChange(e.target.value)}><option value="">{t('Select an event date')}</option>{eventDays(event).map(date => <option key={date} value={date}>{formatDay(date, language)}</option>)}</select>
}


type Field = [key: string, label: string, type?: string]

function EventSettings({ event, onSave, onDirtyChange, busy }: { event: EventInfo; onSave: (values: unknown) => Promise<boolean>; onDirtyChange: (dirty: boolean) => void; busy: boolean }) {
  const settingsFields: Field[] = [
    ['name', 'Event name'], ['venue', 'Venue'], ['starts_on', 'Start date', 'date'], ['ends_on', 'End date', 'date'],
    ['registration_deadline', 'Registration deadline', 'date'], ['capacity', 'Total capacity (0 for unlimited)', 'number'],
    ['max_clubs', 'Maximum clubs', 'number'], ['members_per_club', 'Members per club', 'number'],
    ['hackathon_per_club', 'Hackathon seats per club', 'number'],
  ]
  return <Panel title="Event and registration settings">
    <form className="registration-form" onChange={() => onDirtyChange(true)} onSubmit={async e => {
      e.preventDefault()
      const values = fields(e.currentTarget)
      const saved = await onSave({ ...values, registration_open: values.registration_open === 'on' })
      if (saved) onDirtyChange(false)
    }}>
      <label className="consent"><input type="checkbox" name="registration_open" defaultChecked={event.registration_open} /><span>Enable online registration</span></label>
      <div className="control-grid">{settingsFields.map(([key, label, type]) =>
        <label key={key}>{label}<input type={type ?? 'text'} name={key} defaultValue={String(event[key as keyof EventInfo])} required min={type === 'number' ? 0 : undefined} /></label>)}</div>
      <button className="primary" disabled={busy}>Save settings</button>
    </form>
  </Panel>
}
