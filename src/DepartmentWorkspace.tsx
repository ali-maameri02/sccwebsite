import { useState } from 'react'
import { api } from './api'
import { coverFormats, prepareDepartmentCover } from './departmentCover'
import type { FormEvent } from 'react'
import type { Department } from './club'
import { Badge, Dialog, Empty, exportCsv, FormFooter, Panel, Progress, SearchField } from './DashboardUI'
import { Icon } from './Icon'
import { levels, useWorkspace } from './workspace'
import type { Application, Level, Member, Task, Workshop } from './workspace'

export function DepartmentSettings() {
  const { data, update, refresh } = useWorkspace()
  const [cover, setCover] = useState<Department | null>(null)
  const [savingCover, setSavingCover] = useState(false)
  const [editing, setEditing] = useState<{ department: Department; track?: string } | null>(null)
  const [error, setError] = useState('')
  function open(department: Department, track?: string) { setError(''); setEditing({ department, track }) }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editing) return
    const form = new FormData(e.currentTarget)
    const name = String(form.get('name')).trim()
    const description = String(form.get('description')).trim()
    const { department, track } = editing
    if (!name || !description) return setError('Enter a name and description.')
    if (department.tracks.some(item => item.name !== track && item.name.toLowerCase() === name.toLowerCase())) return setError('This sub-department already exists.')
    update(current => ({
      ...current, departments: current.departments.map(item => item.slug !== department.slug ? item : {
        ...item, tracks: track ? item.tracks.map(old => old.name === track ? { name, description } : old) : [...item.tracks, { name, description }],
      }),
      members: current.members.map(item => item.department === department.slug && item.track === track ? { ...item, track: name } : item),
      applications: current.applications.map(item => item.department === department.slug && item.track === track ? { ...item, track: name } : item),
    }), `${name} ${track ? 'updated' : 'added'} in ${department.name}.`)
    setEditing(null)
  }
  function remove() {
    if (!editing?.track) return
    const { department, track } = editing
    if ([...data.members, ...data.applications.filter(item => item.status === 'Pending')].some(item => item.department === department.slug && item.track === track)) return setError('Reassign members and review pending applications before removing this sub-department.')
    update(current => ({ ...current, departments: current.departments.map(item => item.slug === department.slug ? { ...item, tracks: item.tracks.filter(old => old.name !== track) } : item) }), `${track} removed from ${department.name}.`)
    setEditing(null)
  }
  const track = editing?.department.tracks.find(item => item.name === editing.track)
  return <>
    {data.departments.map(item => {
      const plan = data.plans[item.slug] ?? []
      return <Panel key={item.slug} title={item.name} subtitle={`${data.members.filter(member => member.department === item.slug).length} members · ${item.tracks.length} sub-departments`} actions={<><button className="dash-button" onClick={() => { setError(''); setCover(item) }}>Edit cover</button><button className="dash-button" onClick={() => open(item)}><Icon name="plus" className="size-4" /> Add sub-department</button></>}>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div><p className="mb-2 text-xs font-bold text-[#665b78]">DEPARTMENT PLAN</p><Progress done={plan.filter(task => task.done).length} total={plan.length} label={`${item.name} plan progress`} /></div>
          <ul className="divide-y divide-[#eee9f5]">{item.tracks.map(sub => <li key={sub.name} className="flex justify-between gap-3 py-2"><span className="text-sm font-bold">{sub.name}</span><button className="dash-text-button" onClick={() => open(item, sub.name)}>Edit<span className="sr-only"> {sub.name}</span></button></li>)}{!item.tracks.length && <li className="text-sm text-[#6b647b]">No sub-departments yet.</li>}</ul>
        </div>
        {!!plan.length && <ul className="grid gap-2 border-t border-[#eee9f5] p-5 sm:grid-cols-2">{plan.map(task => <li key={task.id} className="flex items-center gap-2 text-sm"><Icon name={task.done ? 'check' : 'list'} className={`size-4 shrink-0 ${task.done ? 'text-emerald-700' : 'text-[#6b647b]'}`} />{task.title}</li>)}</ul>}
      </Panel>
    })}
    {cover && <Dialog title="Department cover" subtitle={cover.name} onClose={() => { if (!savingCover) setCover(null) }}>
      <form className="dash-form" onSubmit={async event => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        const file = fields.get('image')
        const url = String(fields.get('cover') ?? '').trim()
        setError('')
        if (file instanceof File && file.size > 0) {
          setSavingCover(true)
          try {
            const image = await prepareDepartmentCover(file)
            await api(`departments/${encodeURIComponent(cover.slug)}/cover/`, 'POST', image)
            await refresh()
            setCover(null)
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Could not upload the cover.')
          } finally {
            setSavingCover(false)
          }
          return
        }
        if (url && !/^https?:\/\//i.test(url)) return setError('Enter an HTTP or HTTPS image URL.')
        if (!url && cover.cover?.startsWith('/')) return setCover(null)
        update(state => ({ ...state, departments: state.departments.map(item => item.slug === cover.slug ? { ...item, cover: url } : item) }), `${cover.name} cover updated.`)
        setCover(null)
      }}>
        {cover.cover && <img src={cover.cover} alt="Current department cover" className="aspect-video w-full rounded-xl object-cover" />}
        <label>Upload or replace cover<input name="image" type="file" accept={coverFormats} disabled={savingCover} /></label>
        <p className="text-sm text-[#6b647b]">JPG, PNG, WebP, GIF, AVIF, or BMP up to 50 MiB. Large images are resized and saved as a still WebP.</p>
        <label>Or use an image URL<input name="cover" type="url" defaultValue={cover.cover?.startsWith('/') ? '' : cover.cover} maxLength={2048} placeholder="https://example.com/cover.jpg" disabled={savingCover} /></label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {cover.cover && <button className="dash-button danger" type="button" disabled={savingCover} onClick={() => {
            update(state => ({ ...state, departments: state.departments.map(item => item.slug === cover.slug ? { ...item, cover: '' } : item) }), `${cover.name} cover removed.`)
            setCover(null)
          }}>Remove cover</button>}
          <button className="dash-button" type="button" disabled={savingCover} onClick={() => setCover(null)}>Cancel</button>
          <button className="dash-button primary" disabled={savingCover}>{savingCover ? 'Uploading…' : 'Save changes'}</button>
        </div>
      </form>
    </Dialog>}
    {editing && <Dialog title={track ? 'Edit sub-department' : 'Add sub-department'} subtitle={editing.department.name} onClose={() => setEditing(null)}>
      <form onSubmit={save} className="dash-form">
        <label>Name<input required name="name" defaultValue={track?.name} maxLength={70} /></label>
        <label>Description<textarea required name="description" rows={3} defaultValue={track?.description} maxLength={280} /></label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {track && <button type="button" onClick={remove} className="dash-button danger">Remove sub-department</button>}
        <FormFooter cancel={() => setEditing(null)} />
      </form>
    </Dialog>}
  </>
}

export function MembersWorkspace({ department }: { department: Department }) {
  const { data, update } = useWorkspace()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState<Member | 'new' | null>(null)
  const [evaluating, setEvaluating] = useState<Member | null>(null)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [error, setError] = useState('')
  const roster = data.members.filter(item => item.department === department.slug && (!filter || item.track === filter) && `${item.name} ${item.email}`.toLowerCase().includes(query.trim().toLowerCase()))
  const existing = editing === 'new' ? undefined : editing ?? undefined
  function edit(item: Member | 'new') { setError(''); setEditing(item) }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = String(form.get('name')).trim()
    const email = String(form.get('email')).trim()
    if (!name) return setError('Enter a member name.')
    if (data.members.some(item => item.id !== existing?.id && item.department === department.slug && item.email.toLowerCase() === email.toLowerCase())) return setError('A member with this email is already in this department.')
    const member: Member = { id: existing?.id ?? crypto.randomUUID(), name, email, department: department.slug, track: String(form.get('track') ?? ''), level: existing?.level ?? 'Beginner', evaluation: existing?.evaluation ?? '' }
    update(state => ({ ...state, members: existing ? state.members.map(item => item.id === member.id ? member : item) : [...state.members, member] }), `${member.name} ${existing ? 'updated' : 'added'} in ${department.name}.`)
    setEditing(null)
  }
  function evaluate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!evaluating) return
    const form = new FormData(e.currentTarget)
    update(state => ({ ...state, members: state.members.map(item => item.id === evaluating.id ? { ...item, level: form.get('level') as Level, evaluation: String(form.get('evaluation')).trim() } : item) }), `Evaluation updated for ${evaluating.name}.`)
    setEvaluating(null)
  }
  return <>
    <Panel title="Member roster" subtitle={`${roster.length} shown · ${department.name}`} actions={<>
      <button className="dash-button" onClick={() => exportCsv(`${department.slug}-members`, [['Name', 'Email', 'Sub-department', 'Level'], ...roster.map(item => [item.name, item.email, item.track, item.level])])}><Icon name="download" className="size-4" /> Export</button>
      <button className="dash-button primary" onClick={() => edit('new')}><Icon name="plus" className="size-4" /> Add member</button>
    </>}>
      <div className="dash-toolbar"><SearchField value={query} onChange={setQuery} placeholder="Search name or email" />
        {department.tracks.length > 0 && <select aria-label="Filter by sub-department" className="dash-select" value={filter} onChange={e => setFilter(e.target.value)}><option value="">All sub-departments</option>{department.tracks.map(item => <option key={item.name}>{item.name}</option>)}</select>}
      </div>
      {roster.length ? <div className="dash-table-wrap"><table className="dash-table"><thead><tr><th>Member</th><th>Sub-department</th><th>Skill level</th><th>Actions</th></tr></thead><tbody>
        {roster.map(item => <tr key={item.id}><td><b>{item.name}</b><small>{item.email}</small></td><td>{item.track || '—'}</td><td><Badge>{item.level}</Badge></td><td><div className="flex gap-3"><button className="dash-text-button" onClick={() => setEvaluating(item)}>Evaluate<span className="sr-only"> {item.name}</span></button><button className="dash-text-button" onClick={() => edit(item)}>Edit<span className="sr-only"> {item.name}</span></button><button className="dash-text-button danger" onClick={() => setRemoving(item)}>Remove<span className="sr-only"> {item.name}</span></button></div></td></tr>)}
      </tbody></table></div> : <Empty title="No members found" body="Try another filter or add a member." />}
    </Panel>
    {editing && <Dialog title={existing ? 'Edit member' : 'Add member'} subtitle={department.name} onClose={() => setEditing(null)}>
      <form className="dash-form" onSubmit={save}>
        <label>Full name<input name="name" required defaultValue={existing?.name} maxLength={100} /></label>
        <label>Email<input name="email" type="email" required defaultValue={existing?.email} /></label>
        {!!department.tracks.length && <label>Sub-department<select name="track" required defaultValue={existing?.track || ''}><option value="" disabled>Select a sub-department</option>{department.tracks.map(item => <option key={item.name}>{item.name}</option>)}</select></label>}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <FormFooter cancel={() => setEditing(null)} submit={existing ? 'Save changes' : 'Add member'} />
      </form>
    </Dialog>}
    {evaluating && <Dialog title="Member evaluation" subtitle={evaluating.name} onClose={() => setEvaluating(null)}>
      <form className="dash-form" onSubmit={evaluate}>
        <label>Skill level<select name="level" defaultValue={evaluating.level}>{levels.map(level => <option key={level}>{level}</option>)}</select></label>
        <label>Performance and participation notes<textarea name="evaluation" defaultValue={evaluating.evaluation} rows={4} maxLength={1000} /></label>
        <FormFooter cancel={() => setEvaluating(null)} submit="Save evaluation" />
      </form>
    </Dialog>}
    {removing && <Dialog title={`Remove ${removing.name}?`} onClose={() => setRemoving(null)}>
      <p className="text-sm text-[#6b647b]">This removes the member and their attendance entries from the club database.</p>
      <div className="mt-5 flex justify-end gap-2"><button className="dash-button" onClick={() => setRemoving(null)}>Cancel</button><button className="dash-button danger" onClick={() => {
        update(state => ({ ...state, members: state.members.filter(item => item.id !== removing.id), workshops: state.workshops.map(item => ({ ...item, present: item.present.filter(id => id !== removing.id) })) }), `${removing.name} removed from ${department.name}.`)
        setRemoving(null)
      }}>Remove member</button></div>
    </Dialog>}
  </>
}

export function WorkshopsWorkspace({ department }: { department: Department }) {
  const { data, update } = useWorkspace()
  const workshops = data.workshops.filter(item => item.department === department.slug).sort((a, b) => b.date.localeCompare(a.date))
  const [id, setId] = useState('')
  const [editing, setEditing] = useState<Workshop | 'new' | null>(null)
  const workshop = workshops.find(item => item.id === id) ?? workshops[0]
  const roster = data.members.filter(member => member.department === department.slug)
  function setAttendance(present: string[], message: string) {
    if (!workshop) return
    update(state => ({ ...state, workshops: state.workshops.map(item => item.id === workshop.id ? { ...item, present } : item) }), message)
  }
  return <Panel title="Workshop attendance" subtitle={department.name} actions={<button className="dash-button primary" onClick={() => setEditing('new')}><Icon name="plus" className="size-4" /> New workshop</button>}>
    {workshop ? <>
      <div className="dash-toolbar">
        <select className="dash-select" aria-label="Workshop" value={workshop.id} onChange={e => setId(e.target.value)}>{workshops.map(item => <option key={item.id} value={item.id}>{item.title} · {item.date}</option>)}</select>
        <button className="dash-button" onClick={() => setEditing(workshop)}>Edit workshop</button>
        <button className="dash-button" onClick={() => setAttendance(roster.map(item => item.id), `Marked all members present for ${workshop.title}.`)}>Mark all present</button>
        <button className="dash-button" onClick={() => exportCsv('workshop-attendance', [['Member', 'Workshop', 'Date', 'Attendance'], ...roster.map(item => [item.name, workshop.title, workshop.date, workshop.present.includes(item.id) ? 'Present' : 'Absent'])])}><Icon name="download" className="size-4" /> Export</button>
      </div>
      <div className="dash-table-wrap"><table className="dash-table"><thead><tr><th>Member</th><th>Sub-department</th><th>Attendance</th></tr></thead><tbody>
        {roster.map(item => <tr key={item.id}><td><b>{item.name}</b></td><td>{item.track || '—'}</td><td><label className="inline-flex cursor-pointer items-center gap-2"><input aria-label={`Present: ${item.name}`} type="checkbox" checked={workshop.present.includes(item.id)} onChange={e => setAttendance(e.target.checked ? [...workshop.present, item.id] : workshop.present.filter(value => value !== item.id), `Attendance updated for ${item.name}.`)} />{workshop.present.includes(item.id) ? 'Present' : 'Absent'}</label></td></tr>)}
      </tbody></table></div>
      {!roster.length && <Empty title="No members yet" body="Add members to your department before recording attendance." />}
    </> : <Empty title="No workshops yet" body="Create a workshop to begin tracking attendance." />}
    {editing && <Dialog title={editing === 'new' ? 'New workshop' : 'Edit workshop'} onClose={() => setEditing(null)}>
      <form className="dash-form" onSubmit={e => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const title = String(form.get('title')).trim()
        if (!title) return
        const next = { id: editing === 'new' ? crypto.randomUUID() : editing.id, title, date: String(form.get('date')), department: department.slug, present: editing === 'new' ? [] : editing.present }
        update(state => ({ ...state, workshops: editing === 'new' ? [...state.workshops, next] : state.workshops.map(item => item.id === next.id ? next : item) }), `Workshop ${title} ${editing === 'new' ? 'created' : 'updated'}.`)
        setId(next.id); setEditing(null)
      }}>
        <label>Workshop title<input name="title" required maxLength={120} defaultValue={editing === 'new' ? '' : editing.title} /></label>
        <label>Date<input name="date" type="date" required defaultValue={editing === 'new' ? '' : editing.date} /></label>
        <FormFooter cancel={() => setEditing(null)} submit={editing === 'new' ? 'Create workshop' : 'Save changes'} />
      </form>
    </Dialog>}
  </Panel>
}

export function TaskWorkspace({ department, event }: { department?: string; event?: string }) {
  const { data, update } = useWorkspace()
  const group = department ? 'plans' : 'tasks'
  const key = department ?? event ?? ''
  const tasks = data[group][key] ?? []
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const existing = editing === 'new' ? undefined : editing ?? undefined
  function setTasks(next: Task[], note: string) { update(state => ({ ...state, [group]: { ...state[group], [key]: next } }), note) }
  return <Panel title={department ? 'Department plan' : 'Event checklist'} subtitle={`${tasks.filter(item => item.done).length} of ${tasks.length} tasks complete`} actions={<button className="dash-button primary" onClick={() => setEditing('new')}><Icon name="plus" className="size-4" /> Add task</button>}>
    <div className="border-b border-[#eee9f5] px-5 py-3"><Progress total={tasks.length} done={tasks.filter(item => item.done).length} label="Task progress" /></div>
    {tasks.length ? <div className="dash-table-wrap"><table className="dash-table"><thead><tr><th>Task</th><th>Assigned to</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      {tasks.map(task => <tr key={task.id}><td><label className="flex cursor-pointer items-center gap-2 font-bold"><input type="checkbox" checked={task.done} onChange={e => setTasks(tasks.map(item => item.id === task.id ? { ...item, done: e.target.checked } : item), `${task.title}: ${e.target.checked ? 'complete' : 'reopened'}.`)} />{task.title}</label></td><td>{task.owner || 'Unassigned'}</td><td><Badge>{task.done ? 'Complete' : 'To do'}</Badge></td><td><button className="dash-text-button" onClick={() => setEditing(task)}>Edit<span className="sr-only"> {task.title}</span></button></td></tr>)}
    </tbody></table></div> : <Empty title="No tasks yet" body="Add a task to start planning." />}
    {editing && <Dialog title={existing ? 'Edit task' : 'Add task'} onClose={() => setEditing(null)}>
      <form className="dash-form" onSubmit={e => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const title = String(form.get('title')).trim()
        if (!title) return
        const next = { id: existing?.id ?? crypto.randomUUID(), title, owner: String(form.get('owner')).trim(), done: existing?.done ?? false }
        setTasks(existing ? tasks.map(item => item.id === next.id ? next : item) : [...tasks, next], `${title} ${existing ? 'updated' : 'added'}.`)
        setEditing(null)
      }}>
        <label>Task title<input required name="title" maxLength={150} defaultValue={existing?.title} /></label>
        <label>Assigned to <span className="font-normal">(optional)</span><input name="owner" maxLength={80} defaultValue={existing?.owner} /></label>
        {existing && <button type="button" className="dash-button danger" onClick={() => { setTasks(tasks.filter(item => item.id !== existing.id), `${existing.title} removed.`); setEditing(null) }}>Remove task</button>}
        <FormFooter cancel={() => setEditing(null)} submit={existing ? 'Save changes' : 'Add task'} />
      </form>
    </Dialog>}
  </Panel>
}

export function ApplicationsWorkspace({ department }: { department?: string }) {
  const { data, update } = useWorkspace()
  const [filter, setFilter] = useState('All statuses')
  const [review, setReview] = useState<string | null>(null)
  const current = data.applications.find(item => item.id === review)
  const visible = data.applications.filter(item => (!department || item.department === department) && (filter === 'All statuses' || item.status === filter))
  function decision(item: Application, status: Application['status']) {
    const id = crypto.randomUUID()
    update(state => {
      const alreadyMember = state.members.some(member => member.email.toLowerCase() === item.email.toLowerCase() && member.department === item.department)
      return {
        ...state, applications: state.applications.map(application => application.id === item.id ? { ...application, status } : application),
        members: status === 'Accepted' && !alreadyMember ? [...state.members, { id, name: item.name, email: item.email, department: item.department, track: item.track, level: 'Beginner', evaluation: '' }] : state.members,
      }
    }, `Application from ${item.name}: ${status.toLowerCase()}.`)
    setReview(null)
  }
  return <Panel title="Membership applications" subtitle="Accept an application to add the applicant to the department roster.">
    <div className="dash-toolbar"><select className="dash-select" aria-label="Application status" value={filter} onChange={e => setFilter(e.target.value)}>{['All statuses', 'Pending', 'Accepted', 'Declined'].map(item => <option key={item}>{item}</option>)}</select></div>
    {visible.length ? <div className="dash-table-wrap"><table className="dash-table"><thead><tr><th>Applicant</th><th>Department</th><th>Status</th><th>Action</th></tr></thead><tbody>
      {visible.map(item => <tr key={item.id}><td><b>{item.name}</b><small>{item.program}</small></td><td>{data.departments.find(dept => dept.slug === item.department)?.name}<small>{item.track}</small></td><td><Badge>{item.status}</Badge></td><td><button className="dash-text-button" onClick={() => setReview(item.id)}>Review<span className="sr-only"> {item.name}</span></button></td></tr>)}
    </tbody></table></div> : <Empty title="No matching applications" body="Change the status filter to see other applications." />}
    {current && <Dialog title="Review application" subtitle={current.name} onClose={() => setReview(null)}>
      <p className="text-sm font-bold">{current.program}</p><p className="mt-2 break-all text-sm text-[#6b647b]">{current.email}</p>
      {current.phone && <p className="mt-2 text-sm text-[#6b647b]"><a href={`tel:${current.phone.replace(/[^+0-9]/g, '')}`}>{current.phone}</a></p>}
      {current.note && <p className="mt-3 rounded-xl bg-[#f6f2fb] p-4 text-sm">{current.note}</p>}
      {current.status === 'Pending' ? <div className="mt-5 flex justify-end gap-2"><button className="dash-button danger" onClick={() => decision(current, 'Declined')}>Decline</button><button className="dash-button primary" onClick={() => decision(current, 'Accepted')}>Accept application</button></div> : <div className="mt-5"><Badge>{current.status}</Badge></div>}
    </Dialog>}
  </Panel>
}
