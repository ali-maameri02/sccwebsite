import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { api } from './api'
import { eventApi, eventDays, fields, formatDay } from './event'
import type { Access, CheckInResult, EventInfo, Stats } from './event'
import { EventContentEditor, OrganizationEditor } from './EventContentEditor'
import './control.css'

type Participant = {
  id: number; name: string; email: string; organization: string; club: string; phone: string
  code: string; status: 'confirmed' | 'cancelled'; checkins: string[]; activities: string[]
}
type ParticipantPage = { items: Participant[]; total: number }
type Tab = 'Overview' | 'Participants' | 'Check-in' | 'Speakers' | 'Program' | 'Organizations' | 'Settings'

export default function Control() {
  const [access, setAccess] = useState<Access>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<Tab>('Overview')
  const [stats, setStats] = useState<Stats>()
  const [event, setEvent] = useState<EventInfo>()
  const [message, setMessage] = useState('')

  async function authenticate() {
    setAccess(await eventApi<Access>('access/'))
  }
  useEffect(() => { void authenticate().catch(reason => setError(reason.message)) }, [])
  async function refresh() {
    const [details, counts] = await Promise.all([eventApi<EventInfo>('event/'), eventApi<Stats>('statistics/')])
    setEvent(details)
    setStats(counts)
  }
  useEffect(() => {
    if (access?.can_manage) void refresh().catch(reason => setError(reason.message))
  }, [access])

  async function run(action: () => Promise<void>) {
    setError('')
    setMessage('')
    setBusy(true)
    try { await action() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The request failed.') }
    finally { setBusy(false) }
  }
  return <div className="flow-page control-page">
    <header className="flow-header"><a className="text-button" href="/">← AI-PRENEUR</a>
      {access?.authenticated && <button className="text-button" onClick={() => void run(async () => {
        await api('auth/logout/', 'POST')
        setAccess({ authenticated: false, can_manage: false })
        setEvent(undefined)
        setStats(undefined)
        setTab('Overview')
      })}>Sign out</button>}
    </header>
    <main className="control-shell">
      <span className="eyebrow violet">STAFF WORKSPACE</span><h1>Event control</h1>
      {!access && !error && <p role="status">Checking session…</p>}
      {access && !access.can_manage && <section className="flow-card control-panel">
        {access.authenticated ? <p>Your account does not have permission to manage AI-PRENEUR.</p> : <form className="registration-form" onSubmit={e => {
          e.preventDefault()
          const credentials = fields(e.currentTarget)
          void run(async () => { await api('auth/login/', 'POST', credentials); await authenticate() })
        }}>
          <label>Username<input required autoComplete="username" name="username" /></label>
          <label>Portal token or administrator password<input required type="password" autoComplete="current-password" name="password" /></label>
          <button className="primary" disabled={busy}>Sign in</button>
        </form>}
      </section>}
      {access?.can_manage && <>
        <nav className="control-tabs" aria-label="Event management">
          {(['Overview', 'Participants', 'Check-in', 'Speakers', 'Program', 'Organizations', 'Settings'] as Tab[]).map(item =>
            <button key={item} className={tab === item ? 'primary' : 'secondary'} onClick={() => { setError(''); setMessage(''); setTab(item) }} aria-current={tab === item ? 'page' : undefined}>{item}</button>)}
        </nav>
        {tab === 'Overview' && stats && <section className="flow-card control-panel">
          <h2>Participation</h2>
          <div className="control-counts">
            {([['Confirmed registrations', stats.registered], ['Unique attendees', stats.attendees],
              ['Total check-ins', stats.checkins], ['Cancelled registrations', stats.cancelled]] as const).map(([label, count]) => <div key={label}><b>{count ?? 0}</b><small>{label}</small></div>)}
          </div>
          <h3>Attendance by day</h3>
          {stats.by_day.length ? <ul>{stats.by_day.map(row => <li key={row.day}>{formatDay(row.day)} · {row.total}</li>)}</ul> : <p>No attendance recorded yet.</p>}
          <p>{event?.registration_available ? 'Registration is open.' : 'Registration is closed.'}</p>
        </section>}
        {tab === 'Participants' && event && <Participants event={event} refresh={refresh} />}
        {tab === 'Check-in' && event && <CheckInPanel event={event} refresh={refresh} />}
        {tab === 'Speakers' && <EventContentEditor key="speakers" section="speakers" />}
        {tab === 'Program' && event && <EventContentEditor section="program" startsOn={event.starts_on} />}
        {tab === 'Organizations' && <OrganizationEditor />}
        {tab === 'Settings' && event && <><EventContentEditor section="cover" /><EventSettings event={event} busy={busy} onSave={values => void run(async () => {
          await eventApi<EventInfo>('event/', 'PATCH', values)
          await refresh()
          setMessage('Event settings saved.')
        })} /></>}
      </>}
      {error && <p className="control-notice" role="alert">{error}</p>}
      {message && <p className="control-notice" role="status">{message}</p>}
    </main>
  </div>
}

function useAction() {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(action: () => Promise<string>) {
    setError('')
    setMessage('')
    setBusy(true)
    try { setMessage(await action()) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The request failed.') }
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

function Participants({ event, refresh }: { event: EventInfo; refresh: () => Promise<void> }) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [day, setDay] = useState(event.starts_on)
  const [rows, setRows] = useState<ParticipantPage>()
  const action = useAction()
  const path = `participants/?q=${encodeURIComponent(query)}&page=${page}`
  useEffect(() => {
    let active = true
    eventApi<ParticipantPage>(path).then(result => { if (active) setRows(result) })
      .catch(reason => { if (active) action.setError(reason.message) })
    return () => { active = false }
  }, [path])
  return <Panel title="Participants">
    <form className="registration-form" onSubmit={e => { e.preventDefault(); setPage(1); setQuery(search.trim()) }}>
      <label>Search by name, email, club, organization, or pass code<input value={search} onChange={e => setSearch(e.target.value)} /></label>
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
          <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
            await eventApi(`participants/${row.id}/`, 'PATCH', { status: row.status === 'confirmed' ? 'cancelled' : 'confirmed' })
            setRows(await eventApi<ParticipantPage>(path))
            await refresh()
            return 'Registration updated.'
          })}>{row.status === 'confirmed' ? 'Cancel registration' : 'Restore registration'}</button>
          <button className="secondary" disabled={action.busy || row.status !== 'confirmed' || row.checkins.includes(day)} onClick={() => void action.run(async () => {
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
  return <select value={value} onChange={e => onChange(e.target.value)}>{eventDays(event).map(date => <option key={date} value={date}>{formatDay(date)}</option>)}</select>
}

type Attendance = { registration__name: string; registration__code: string; day: string; checked_at: string }

function CheckInPanel({ event, refresh }: { event: EventInfo; refresh: () => Promise<void> }) {
  const [day, setDay] = useState(event.starts_on)
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const action = useAction()
  async function load() { setAttendance(await eventApi<Attendance[]>('attendance/')) }
  useEffect(() => { void load().catch(reason => action.setError(reason.message)) }, [])
  function submit(e: FormEvent<HTMLFormElement>, endpoint: string) {
    e.preventDefault()
    const form = e.currentTarget
    const values = fields(form)
    void action.run(async () => {
      const result = await eventApi<CheckInResult>(endpoint, 'POST', { ...values, day })
      form.reset()
      await Promise.all([load(), refresh()])
      return result.duplicate ? 'Attendance was already recorded for this day.' : 'Attendance recorded.'
    })
  }
  return <Panel title="Reception check-in">
    <label>Attendance day <DaySelect event={event} value={day} onChange={setDay} /></label>
    <div className="control-grid">
      <form className="registration-form" onSubmit={e => submit(e, 'attendance/')}>
        <h3>Existing registration</h3><label>Pass code<input name="code" required /></label><button className="primary" disabled={action.busy}>Confirm attendance</button>
      </form>
      <form className="registration-form" onSubmit={e => submit(e, 'walk-in/')}>
        <h3>Walk-in registration</h3>
        <label>Full name<input name="name" required /></label><label>Email<input type="email" name="email" required /></label>
        <label>University / Organization<input name="organization" required /></label>
        <button className="primary" disabled={action.busy}>Register and check in</button>
      </form>
    </div>
    <Notice {...action} />
    <h3>Recent attendance</h3>
    <ul>{attendance.map(row => <li key={row.registration__code + row.day}>{row.registration__name} · {formatDay(row.day)} · {new Date(row.checked_at).toLocaleTimeString('en-GB', { timeZone: 'Africa/Algiers', timeStyle: 'short' })}</li>)}</ul>
  </Panel>
}

type Field = [key: string, label: string, type?: string]

function EventSettings({ event, onSave, busy }: { event: EventInfo; onSave: (values: unknown) => void; busy: boolean }) {
  const settingsFields: Field[] = [
    ['name', 'Event name'], ['venue', 'Venue'], ['starts_on', 'Start date', 'date'], ['ends_on', 'End date', 'date'],
    ['registration_deadline', 'Registration deadline', 'date'], ['capacity', 'Total capacity (0 for unlimited)', 'number'],
    ['max_clubs', 'Maximum clubs', 'number'], ['members_per_club', 'Members per club', 'number'],
    ['hackathon_per_club', 'Hackathon seats per club', 'number'],
  ]
  return <Panel title="Event and registration settings">
    <form className="registration-form" onSubmit={e => {
      e.preventDefault()
      const values = fields(e.currentTarget)
      onSave({ ...values, registration_open: values.registration_open === 'on' })
    }}>
      <label className="consent"><input type="checkbox" name="registration_open" defaultChecked={event.registration_open} /><span>Enable online registration</span></label>
      <div className="control-grid">{settingsFields.map(([key, label, type]) =>
        <label key={key}>{label}<input type={type ?? 'text'} name={key} defaultValue={String(event[key as keyof EventInfo])} required min={type === 'number' ? 0 : undefined} /></label>)}</div>
      <button className="primary" disabled={busy}>Save settings</button>
    </form>
  </Panel>
}
