import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ClubEvent, Department } from './club'
import { api } from './api'

export const levels = ['Beginner', 'Intermediate', 'Pro'] as const
export type Level = typeof levels[number]
export type Member = { id: string; name: string; email: string; department: string; track: string; level: Level; evaluation: string }
export type Workshop = { id: string; title: string; date: string; department: string; present: string[] }
export type Task = { id: string; title: string; owner: string; done: boolean }
export type Application = { phone?: string; id: string; name: string; email: string; program: string; department: string; track: string; note: string; status: 'Pending' | 'Accepted' | 'Declined' }
export type Participant = { id: string; event: string; name: string; email: string; role: 'Attendee' | 'Volunteer'; status: 'Pending' | 'Confirmed' | 'Declined'; checkedAt?: string }
export type Role = 'leadership' | 'leader' | 'project-owner'
export type Session = { authenticated: false } | {
  authenticated: true; role: Role; superuser: boolean; username: string; scope?: string
}
export const siteFields = {
  email: 'Contact email', accent: 'Accent color', background: 'Page background', footer_color: 'Footer background',
  footer_description: 'Footer description', footer_location: 'Footer location', footer_tagline: 'Footer tagline',
  footer_copyright: 'Footer copyright name', about_title: 'About heading', about_highlight: 'Highlighted heading text',
  about_intro: 'Homepage introduction', about_who: 'Who we are', about_mission: 'Our mission', about_join: 'Why join?',
  about_activity_title: 'What we do heading', about_activities: 'What we do (one activity per line)',
}
export type SiteSettings = Record<keyof typeof siteFields, string>
export type Workspace = {
  site: SiteSettings; totalUsers?: number;
  departments: Department[]; events: ClubEvent[]; members: Member[]; workshops: Workshop[]
  plans: Record<string, Task[]>; tasks: Record<string, Task[]>; applications: Application[]; participants: Participant[]
  activity: { message: string; timestamp: string }[]
}
type WorkspaceContextValue = {
  data: Workspace
  update: (change: (data: Workspace) => Workspace, message: string) => void
  submitApplication: (value: Omit<Application, 'id' | 'status' | 'phone'> & { phone: string }) => Promise<Application>
  submitRegistration: (value: Omit<Participant, 'id' | 'status'>) => Promise<Participant>
  authenticated: boolean
  session: Session
  refresh: () => Promise<void>
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  error: string | null
}
const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)
const fields = ['departments', 'events', 'members', 'workshops', 'plans', 'tasks', 'applications', 'participants'] as const
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Workspace | null>(null)
  const dataRef = useRef<Workspace | null>(null)
  const [session, setSession] = useState<Session>({ authenticated: false })
  const { authenticated } = session
  const [error, setError] = useState<string | null>(null)
  const [loadingError, setLoadingError] = useState<string | null>(null)
  const queue = useRef(Promise.resolve())
  const generation = useRef(0)
  async function refresh() {
    const response = await api<{data: Workspace}>('workspace/')
    dataRef.current = response.data
    setData(response.data)
  }
  useEffect(() => {
    let active = true
    Promise.all([api<{data: Workspace}>('workspace/'), api<Session>('auth/session/')])
      .then(([workspace, session]) => { if (active) { dataRef.current = workspace.data; setData(workspace.data); setSession(session) } })
      .catch(e => { if (active) setLoadingError(e.message) })
    return () => { active = false }
  }, [])
  function update(change: (data: Workspace) => Workspace, message: string) {
    if (!authenticated || !dataRef.current) { setError('Sign in to update the workspace.'); return }
    const previous = dataRef.current
    const next = { ...change(previous), activity: [{ message, timestamp: new Date().toISOString() }, ...previous.activity].slice(0, 40) }
    const changes: Record<string, unknown> = {}
    const removed: Record<string, string[]> = {}
    for (const field of fields) {
      if (next[field] === previous[field]) continue
      if (field === 'plans' || field === 'tasks') {
        const before = previous[field]
        const after = next[field]
        const updated = Object.entries(after).filter(([key, value]) => value !== before[key])
        if (updated.length) changes[field] = Object.fromEntries(updated)
        const deleted = Object.keys(before).filter(key => !Object.prototype.hasOwnProperty.call(after, key))
        if (deleted.length) removed[field] = deleted
      } else {
        const key = (row: { id: string; slug?: string }) => field === 'departments' ? row.slug! : row.id
        const before = new Map(previous[field].map(row => [key(row), row]))
        const after = new Set(next[field].map(key))
        const updated = next[field].filter(row => before.get(key(row)) !== row)
        if (updated.length) changes[field] = updated
        const deleted = [...before.keys()].filter(id => !after.has(id))
        if (deleted.length) removed[field] = deleted
      }
    }
    if (!(Object.keys(changes).length || Object.keys(removed).length)) return
    const saveGeneration = generation.current
    dataRef.current = next
    setData(next)
    queue.current = queue.current.then(async () => {
      if (saveGeneration !== generation.current) return
      await api('workspace/', 'PATCH', { changes, removed, merge: true, message })
    }).catch(async e => {
      generation.current++
      setError(`Could not save changes: ${e.message}. Reloading from server.`)
      try { await refresh() } catch { /* keep the error visible */ }
    })
  }
  async function submitApplication(value: Omit<Application, 'id' | 'status' | 'phone'> & { phone: string }) {
    const result = await api<{record: Application}>('applications/', 'POST', value)
    await refresh()
    return result.record
  }
  async function submitRegistration(value: Omit<Participant, 'id' | 'status'>) {
    const result = await api<{record: Participant}>('registrations/', 'POST', value)
    await refresh()
    return result.record
  }
  async function login(username: string, password: string) {
    const identity = await api<Session>('auth/login/', 'POST', { username, password })
    await refresh()
    setSession(identity)
  }
  async function logout() {
    await queue.current
    await api('auth/logout/', 'POST', {})
    setSession({ authenticated: false })
    await refresh()
  }
  if (loadingError) return <main className="page-container py-16"><h1 className="text-2xl font-bold">Backend unavailable</h1><p className="mt-3">{loadingError}</p><p className="mt-3">Start Django and apply migrations; see README.md.</p></main>
  if (!data) return <main className="page-container py-16" role="status">Loading club information…</main>
  return <WorkspaceContext.Provider value={{data, update, submitApplication, submitRegistration, authenticated, session, refresh, login, logout, error}}>
    {error && <div role="alert" className="fixed bottom-3 right-3 z-[100] max-w-md rounded-xl bg-rose-100 p-4 text-sm text-rose-900 shadow-xl">{error}<button className="ml-3 font-bold underline" onClick={() => setError(null)}>Dismiss</button></div>}
    {children}
  </WorkspaceContext.Provider>
}
export function useWorkspace() {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('Missing workspace provider')
  return value
}
export function passCode(id: string) { return `SCC:${id}` }
