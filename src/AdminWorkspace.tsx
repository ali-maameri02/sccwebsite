import { useEffect, useState } from 'react'
import { api } from './api'
import { Panel } from './DashboardUI'
import { MembersWorkspace } from './DepartmentWorkspace'
import { siteFields, useWorkspace } from './workspace'
import type { Role, SiteSettings } from './workspace'

export function SiteSettingsWorkspace() {
  const { data, refresh } = useWorkspace()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const fields = Object.entries(siteFields) as [keyof SiteSettings, string][]
  return <Panel title="Public site settings" subtitle="Leave a field blank to use the original site value.">
    <form className="dash-form p-5" onSubmit={async event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      setBusy(true)
      setMessage('')
      try {
        await api('site-settings/', 'PATCH', Object.fromEntries(fields.map(([name]) => [name, String(form.get(name) ?? '').trim()])))
        await refresh()
        setMessage('Site settings saved.')
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not save site settings.')
      } finally {
        setBusy(false)
      }
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(([name, label]) => <label key={name}>{label}
          {['about_who', 'about_mission', 'about_join', 'about_activities', 'about_intro', 'footer_description'].includes(name)
            ? <textarea name={name} defaultValue={data.site[name]} rows={3} maxLength={name === 'about_intro' || name === 'footer_description' ? 300 : 600} />
            : <input name={name} type={name === 'email' ? 'email' : 'text'} defaultValue={data.site[name]} placeholder={['accent', 'background', 'footer_color'].includes(name) ? '#6B0ACB' : undefined} />}
        </label>)}
      </div>
      <button className="dash-button primary w-fit" disabled={busy}>Save site settings</button>
      {message && <p role="status">{message}</p>}
    </form>
  </Panel>
}

type Account = { user__username: string; role: Role; scope: string }
const roleLabels: Record<Role, string> = {
  leadership: 'President / Vice President',
  leader: 'Department leader',
  'project-owner': 'Event project owner',
}

export function PortalAccountsWorkspace() {
  const { data, refresh } = useWorkspace()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [username, setUsername] = useState('')
  const [role, setRole] = useState<Role>('leadership')
  const [scope, setScope] = useState('')
  const [issued, setIssued] = useState<{ username: string; token: string }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function loadAccounts() {
    const result = await api<{ accounts: Account[] }>('auth/accounts/')
    setAccounts(result.accounts)
  }
  useEffect(() => {
    void loadAccounts().catch(error => setError(error.message))
  }, [])
  return <Panel title="Portal accounts" subtitle={`${data.totalUsers ?? 0} total user accounts`}>
    <form className="dash-form p-5" onSubmit={async event => {
      event.preventDefault()
      setBusy(true)
      setError('')
      setIssued(undefined)
      try {
        const { token } = await api<{ token: string }>('auth/accounts/', 'POST', { username: username.trim(), role, scope })
        setIssued({ username: username.trim(), token })
        await Promise.all([loadAccounts(), refresh()])
      } catch (error) {
        setError(error instanceof Error ? error.message : 'Could not issue a token.')
      } finally {
        setBusy(false)
      }
    }}>
      <label>Username<input value={username} onChange={event => setUsername(event.target.value)} required maxLength={150} /></label>
      <label>Role<select name="role" value={role} onChange={event => { setRole(event.target.value as Role); setScope('') }}>
        {Object.entries(roleLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      {role !== 'leadership' && <label>{role === 'leader' ? 'Department' : 'Event'}<select name="scope" required value={scope} onChange={event => setScope(event.target.value)}>
        <option value="">Choose an assignment</option>
        {role === 'leader' ? data.departments.map(row => <option key={row.slug} value={row.slug}>{row.name}</option>)
          : data.events.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
      </select></label>}
      <button className="dash-button primary w-fit" disabled={busy}>{accounts.some(row => row.user__username === username.trim()) ? 'Replace login token' : 'Create account and token'}</button>
      {issued && <div role="status" className="rounded-xl bg-[#f3edf9] p-4">
        <p>Share this token privately with {issued.username}. It is shown once.</p>
        <code className="mt-2 block select-all break-all">{issued.token}</code>
        <button type="button" className="dash-text-button mt-2" onClick={() => setIssued(undefined)}>Hide token</button>
      </div>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
    </form>
    {accounts.length > 0 && <div className="dash-table-wrap"><table className="dash-table">
      <thead><tr><th>Username</th><th>Role</th><th>Assignment</th><th>Action</th></tr></thead>
      <tbody>{accounts.map(row => <tr key={row.user__username}>
        <td>{row.user__username}</td><td>{roleLabels[row.role]}</td>
        <td>{data.departments.find(item => item.slug === row.scope)?.name ?? data.events.find(item => item.id === row.scope)?.title ?? (row.scope ? 'Unavailable' : 'Club-wide')}</td>
        <td><button className="dash-text-button" onClick={() => { setUsername(row.user__username); setRole(row.role); setScope(row.scope) }}>Edit assignment</button></td>
      </tr>)}</tbody>
    </table></div>}
  </Panel>
}

export function AdminMembersWorkspace() {
  const { data } = useWorkspace()
  const [departmentSlug, setDepartmentSlug] = useState('')
  const department = data.departments.find(item => item.slug === departmentSlug) ?? data.departments[0]
  if (!department) return <p>No departments are available.</p>
  return <>
    <label className="dash-context">Department<select className="dash-select" value={department.slug} onChange={event => setDepartmentSlug(event.target.value)}>
      {data.departments.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
    </select></label>
    <MembersWorkspace key={department.slug} department={department} />
  </>
}
