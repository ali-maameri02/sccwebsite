import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { eventDate, listEvents } from './club'
import type { ClubEvent, Department } from './club'
import { Badge, Empty, Panel, Progress, Stats } from './DashboardUI'
import { ApplicationsWorkspace, DepartmentSettings, MembersWorkspace, TaskWorkspace, WorkshopsWorkspace } from './DepartmentWorkspace'
import { EventsWorkspace, ProjectDetails, RegistrationsWorkspace } from './EventWorkspace'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { NotFound } from './PublicPages'
import { useWorkspace } from './workspace'
import type { Role } from './workspace'
import { AdminMembersWorkspace, PortalAccountsWorkspace, SiteSettingsWorkspace } from './AdminWorkspace'
import { LegacyWorkspace } from './LegacyWorkspace'

const roles: Record<Role, { title: string; short: string; intro: string; sections: { id: string; label: string; icon: IconName }[] }> = {
  leadership: {
    title: 'President / Vice President', short: 'Club leadership', intro: 'See how departments are progressing and manage what the club publishes.',
    sections: [
      { id: 'overview', label: 'Overview', icon: 'grid' }, { id: 'departments', label: 'Departments', icon: 'people' },
      { id: 'events', label: 'Events', icon: 'calendar' }, { id: 'applications', label: 'Applications', icon: 'list' }, { id: 'activity', label: 'Activity log', icon: 'chart' },
    ],
  },
  leader: {
    title: 'Department leader', short: 'Department leader', intro: 'Manage your team, evaluate members, and track workshops and department plans.',
    sections: [
      { id: 'overview', label: 'Overview', icon: 'grid' }, { id: 'members', label: 'Members & evaluations', icon: 'people' },
      { id: 'workshops', label: 'Workshop attendance', icon: 'calendar' }, { id: 'plan', label: 'Department plan', icon: 'chart' }, { id: 'applications', label: 'Applications', icon: 'list' },
    ],
  },
  'project-owner': {
    title: 'Event project owner', short: 'Event project owner', intro: 'Plan an event, review attendee and volunteer registrations, and run check-in.',
    sections: [
      { id: 'overview', label: 'Overview', icon: 'grid' }, { id: 'details', label: 'Event details', icon: 'calendar' },
      { id: 'checklist', label: 'Planning checklist', icon: 'list' }, { id: 'registrations', label: 'Registrations', icon: 'people' }, { id: 'check-in', label: 'QR & check-in', icon: 'scan' },
    ],
  },
}

export function Portal() {
  const { role: roleParam, section: sectionParam } = useParams()
  const { data, session, login, logout } = useWorkspace()
  const role = session.authenticated ? session.role : null
  const section = sectionParam ?? 'overview'

  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [role, section])
  if (!session.authenticated || !role) return <PortalLogin login={login} />
  if (roleParam && roleParam !== role) return <Navigate replace to={`/portal/${role}`} />

  const active = roles[role]
  const sections = session.superuser ? [...active.sections,
    { id: 'members', label: 'Members', icon: 'people' as const },
    { id: 'accounts', label: 'Portal accounts', icon: 'people' as const },
    { id: 'settings', label: 'Site settings', icon: 'grid' as const },
  ] : active.sections
  const current = sections.find(item => item.id === section)
  if (!current) return <NotFound />
  const department = data.departments.find(item => item.slug === session.scope)
  const event = data.events.find(item => item.id === session.scope)
  const route = (id: string) => `/portal/${role}${id === 'overview' ? '' : `/${id}`}`

  return (
    <div className="dash-shell">
      <aside className="dash-sidebar" aria-label="Workspace navigation">
        <div className="dash-brand">
          <img src="/assets/scc-mark.webp" width="34" height="31" alt="" />
          <div><b>Start Coding Club</b><span>MEMBER WORKSPACE</span></div>
        </div>
        <div className="dash-side-content">
          <p className="dash-side-label">{active.short}</p>
          <nav className="dash-links" aria-label={`${active.short} sections`}>
            {sections.map(item => <Link key={item.id} to={route(item.id)} aria-current={section === item.id ? 'page' : undefined} className={section === item.id ? 'selected' : ''}><Icon name={item.icon} className="size-[18px] shrink-0" />{item.label}</Link>)}
          </nav>
        </div>
        <div className="dash-sidebar-footer">
          <div className="dash-sidebar-campus"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10"><Icon name="map" className="size-4" /></span><div><b>Constantine 2</b><small>Abdelhamid Mehri</small></div></div>
          <Link to="/" className="mt-3 flex items-center gap-2 px-2 py-2 text-xs font-bold text-[#eae0ff] hover:text-white"><Icon name="arrow" className="size-4 rotate-180" /> Back to public site</Link>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="dash-topbar">
          <div className="flex min-w-0 items-center gap-2 text-xs font-bold text-[#6b647b] sm:gap-3 sm:text-sm"><span className="hidden sm:inline">Workspace</span><span className="hidden text-[#9f8bb7] sm:inline">/</span><span className="truncate text-[#211536]">{current.label}</span></div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3"><button className="dash-demo" onClick={() => { void logout() }}>Sign out</button><span className="text-xs font-bold text-[#6b647b]">{session.superuser ? 'Super administrator' : active.title}</span></div>
        </header>
        <main className="dash-main">
          <div className="dash-page-heading">
            <div>
              <span className="eyebrow">{active.short}</span>
              <h1>{section === 'overview' ? 'Dashboard overview' : current.label}</h1>
              <p>{section === 'overview' ? active.intro : 'Changes are saved to the club database.'}</p>
            </div>
            {role === 'leader' && department && <span className="dash-context">{department.name}</span>}
            {role === 'project-owner' && event && <span className="dash-context">{event.title}</span>}
            {role === 'leadership' && section === 'overview' && <Link className="dash-button primary" to={route('events')}><Icon name="calendar" className="size-4" /> Manage events</Link>}
          </div>
          <div className="space-y-4 sm:space-y-5" key={`${role}/${section}`}>
            {((role === 'leader' && !department) || (role === 'project-owner' && !event)) && <p>No active assignment is available for this account.</p>}
            {session.superuser && section === 'settings' && <><SiteSettingsWorkspace /><LegacyWorkspace /></>}
            {session.superuser && section === 'accounts' && <PortalAccountsWorkspace />}
            {session.superuser && section === 'members' && <AdminMembersWorkspace />}
            {section === 'overview' && (role !== 'leader' || department) && <Overview role={role} department={department} event={event} route={route} />}
            {role === 'leadership' && section === 'departments' && <DepartmentSettings />}
            {role === 'leadership' && section === 'events' && <EventsWorkspace />}
            {role === 'leadership' && section === 'activity' && <Activity />}
            {section === 'applications' && (role !== 'leader' || department) && <ApplicationsWorkspace department={department?.slug} />}
            {role === 'leader' && department && section === 'members' && <MembersWorkspace department={department} />}
            {role === 'leader' && department && section === 'workshops' && <WorkshopsWorkspace department={department} />}
            {role === 'leader' && department && section === 'plan' && <TaskWorkspace department={department.slug} />}
            {role === 'project-owner' && section === 'details' && event && <ProjectDetails event={event} />}
            {role === 'project-owner' && section === 'checklist' && event && <TaskWorkspace event={event.id} />}
            {role === 'project-owner' && section === 'registrations' && event && <RegistrationsWorkspace event={event} />}
            {role === 'project-owner' && section === 'check-in' && event && <RegistrationsWorkspace event={event} checkIn />}
          </div>
          <p className="mt-8 text-xs text-[#6b647b]">Staff workspace · Changes are saved to the database.</p>
        </main>
      </div>
      <UpdateNotice />
    </div>
  )
}

function UpdateNotice() {
  const { data } = useWorkspace()
  const latest = data.activity[0]
  const initial = useRef(latest)
  const [dismissed, setDismissed] = useState(latest)
  const visible = latest !== initial.current && latest !== dismissed
  useEffect(() => {
    if (!visible) return
    const timer = window.setTimeout(() => setDismissed(latest), 5000)
    return () => window.clearTimeout(timer)
  }, [latest, visible])
  if (!visible) return null
  return <div className="fixed bottom-4 right-4 z-30 flex max-w-[calc(100%-2rem)] items-center gap-3 rounded-xl border border-[#ded1ee] bg-white p-3 text-sm font-bold shadow-lg sm:max-w-sm">
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-800"><Icon name="check" className="size-4" /></span>
    <p role="status">{latest.message}</p>
    <button type="button" className="dash-icon-button" aria-label="Dismiss update" onClick={() => setDismissed(latest)}><Icon name="close" className="size-4" /></button>
  </div>
}

function Activity({ compact = false }: { compact?: boolean }) {
  const { data } = useWorkspace()
  return <Panel title={compact ? 'Recent activity' : 'Workspace activity'} subtitle={compact ? 'Latest changes' : 'Up to 40 of the most recent changes'}>
    <ol className="dash-feed">
      {data.activity.slice(0, compact ? 4 : undefined).map((item, index) => <li key={`${item.timestamp}-${index}`}>
        <span className="dash-feed-icon"><Icon name="spark" className="size-4" /></span>
        <div><p>{item.message}</p><time dateTime={item.timestamp}>{new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.timestamp))}</time></div>
      </li>)}
    </ol>
  </Panel>
}

function Overview({ role, department, event, route }: { role: Role; department?: Department; event?: ClubEvent; route: (section: string) => string }) {
  const { data, session } = useWorkspace()
  const team = data.members.filter(item => item.department === department?.slug)
  const teamWorkshops = data.workshops.filter(item => item.department === department?.slug)
  const applications = data.applications.filter(item => item.status === 'Pending' && (role !== 'leader' || item.department === department?.slug))
  const upcoming = listEvents(true, data.events)
  const plan = data.plans[department?.slug ?? ''] ?? []
  const tasks = event ? data.tasks[event.id] ?? [] : []
  const registrations = data.participants.filter(item => item.event === event?.id)
  const counts = role === 'leadership' ? [
    { label: 'Club members', count: data.members.length, icon: 'people', detail: `Across ${data.departments.length} departments` },
    { label: 'Sub-departments', count: data.departments.reduce((total, item) => total + item.tracks.length, 0), icon: 'grid', detail: 'Specialist teams' },
    { label: 'Upcoming events', count: upcoming.length, icon: 'calendar', detail: 'Published to the website' },
    { label: 'Applications', count: applications.length, icon: 'list', detail: 'Awaiting a decision' },
  ] as const : role === 'leader' ? [
    { label: 'Team members', count: team.length, icon: 'people', detail: department?.name ?? '' },
    { label: 'Workshops', count: teamWorkshops.length, icon: 'calendar', detail: 'Attendance sessions' },
    { label: 'Plan tasks', count: `${plan.filter(item => item.done).length}/${plan.length}`, icon: 'chart', detail: 'Completed' },
    { label: 'Applications', count: applications.length, icon: 'list', detail: 'Awaiting a decision' },
  ] as const : [
    { label: 'Registrations', count: registrations.length, icon: 'people', detail: 'Attendees and volunteers' },
    { label: 'Confirmed', count: registrations.filter(item => item.status === 'Confirmed').length, icon: 'check', detail: 'Eligible to check in' },
    { label: 'Checked in', count: registrations.filter(item => item.checkedAt).length, icon: 'scan', detail: 'Recorded attendance' },
    { label: 'Checklist', count: `${tasks.filter(item => item.done).length}/${tasks.length}`, icon: 'list', detail: 'Tasks completed' },
  ] as const
  return <>
    {session.authenticated && session.superuser && <Panel title="User accounts" subtitle={`${data.totalUsers ?? 0} total registered accounts`} actions={<Link className="dash-button" to={route('members')}>Add or manage members</Link>}><p className="px-5 pb-4 text-sm">{data.members.length} members in the club roster</p></Panel>}
    <div className="dash-welcome">
      <div className="relative z-10"><span className="text-[10px] font-extrabold uppercase tracking-[.19em] text-[#e6c8fc]">CODE · LEARN · GROW</span>
        <h2>{role === 'leadership' ? 'Club operations' : role === 'leader' ? `${department?.name} workspace` : event?.title ?? 'Event workspace'}</h2>
        <p>{role === 'leadership' ? 'Track department plans, review applications, and publish your next event.' : role === 'leader' ? 'Keep your roster, workshop attendance, and department plan up to date.' : 'Keep the event plan and participant check-in in one place.'}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {role === 'leadership' ? <><Link className="dash-button welcome" to={route('departments')}>Review department plans <Icon name="arrow" className="size-4" /></Link><Link className="dash-button welcome-secondary" to={route('applications')}>Review applications</Link></>
            : role === 'leader' ? <><Link className="dash-button welcome" to={route('members')}>Manage members <Icon name="arrow" className="size-4" /></Link><Link className="dash-button welcome-secondary" to={route('workshops')}>Record attendance</Link></>
              : <><Link className="dash-button welcome" to={route('check-in')}>Open check-in <Icon name="scan" className="size-4" /></Link><Link className="dash-button welcome-secondary" to={route('checklist')}>Open checklist</Link></>}
        </div>
      </div>
      <img alt="" src="/assets/scc-mark.webp" width="210" height="191" className="dash-welcome-mark" />
    </div>
    <Stats stats={[...counts]} />
    <div className="grid items-start gap-4 xl:grid-cols-[1.4fr_1fr] xl:gap-5">
      {role === 'leadership' ? <Panel title="Department progress" subtitle="Completion of the latest department plans" actions={<Link className="dash-text-button" to={route('departments')}>View departments <Icon name="arrow" className="size-4" /></Link>}>
        <ul className="dash-progress-list">
          {data.departments.map(item => { const items = data.plans[item.slug] ?? []; return <li key={item.slug}>
            <span className="dash-feed-icon"><Icon name={item.icon} className="size-4" /></span>
            <div className="min-w-0"><b>{item.name}</b><small>{items.filter(task => task.done).length} of {items.length} tasks complete</small></div>
            <Progress done={items.filter(task => task.done).length} total={items.length} label={`${item.name} progress`} />
          </li> })}
        </ul>
      </Panel> : <Panel title={role === 'leader' ? 'Department plan' : 'Event checklist'} subtitle="Current task progress" actions={<Link to={route(role === 'leader' ? 'plan' : 'checklist')} className="dash-text-button">View all <Icon name="arrow" className="size-4" /></Link>}>
        {!(role === 'leader' ? plan : tasks).length ? <Empty title="No tasks yet" body="Add tasks from the plan or checklist." /> :
          <ul className="dash-progress-list">{(role === 'leader' ? plan : tasks).slice(0, 5).map(item => <li key={item.id}>
            <span className="dash-feed-icon"><Icon name={item.done ? 'check' : 'list'} className="size-4" /></span><div><b>{item.title}</b><small>{item.owner || 'Unassigned'}</small></div><Badge>{item.done ? 'Complete' : 'To do'}</Badge>
          </li>)}</ul>}
      </Panel>}
      <Activity compact />
    </div>
    {role === 'leadership' && <Panel title="Upcoming events" subtitle="Published events on the public calendar" actions={<Link to={route('events')} className="dash-text-button">Manage calendar <Icon name="arrow" className="size-4" /></Link>}>
      {upcoming.length ? <div className="dash-table-wrap"><table className="dash-table"><thead><tr><th>Event</th><th>Date</th><th>Venue</th><th>Status</th></tr></thead><tbody>{upcoming.slice(0, 5).map(item => <tr key={item.id}><td><Link className="dash-text-button" to={`/events/${item.id}`}>{item.title}</Link><small>{item.type}</small></td><td>{eventDate(item)}</td><td>{item.place}</td><td><Badge>{item.status}</Badge></td></tr>)}</tbody></table></div> : <Empty title="No upcoming events" body="Publish an event to see it here." />}
    </Panel>}
  </>
}

function PortalLogin({ login }: { login: (username: string, password: string) => Promise<void> }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <main className="min-h-screen bg-[#f7f5f8] px-5 py-20">
    <div className="mx-auto max-w-md rounded-3xl border border-[#e9e2f0] bg-white p-8 shadow-sm">
      <span className="text-xs font-extrabold tracking-[.2em] text-[#6B0ACB]">START CODING CLUB</span>
      <h1 className="mt-4 text-3xl font-black tracking-tight">Member portal</h1>
      <p className="mt-3 text-sm text-[#6b647b]">Sign in with your username and portal token. Super administrators use their Django password.</p>
      <form className="dash-form mt-8" onSubmit={async e => {
        e.preventDefault(); setError(''); setBusy(true)
        const form = new FormData(e.currentTarget)
        try { await login(String(form.get('username')), String(form.get('password'))) }
        catch (err) { setError(err instanceof Error ? err.message : 'Could not sign in.') }
        finally { setBusy(false) }
      }}>
        <label>Username<input required autoComplete="username" name="username" /></label>
        <label>Login token or administrator password<input required type="password" autoComplete="current-password" name="password" /></label>
        {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        <button className="dash-button primary justify-center" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <Link to="/" className="mt-7 inline-block text-sm font-bold text-[#6B0ACB]">← Back to website</Link>
    </div>
  </main>
}
