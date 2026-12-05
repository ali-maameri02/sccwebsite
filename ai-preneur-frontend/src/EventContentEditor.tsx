import { useCallback, useEffect, useRef, useState } from 'react'
import { eventApi, fields } from './event'
import type { EventInfo, OrganizationLogo, ProgramItem, Speaker } from './event'
import { isSessionFailure } from './api'
import { usePreferences } from './preferences'
import './event-editor.css'

type Field = [key: string, label: string, type?: string, optional?: boolean]
const speakerFields: Field[] = [
  ['name', 'Name'], ['initials', 'Initials'], ['role', 'Role'], ['org', 'Organization'], ['kind', 'Category'],
  ['bio', 'Biography', 'textarea'], ['session', 'Featured session'], ['time', 'Session display time'], ['position', 'Display order', 'number'],
  ['linkedin', 'LinkedIn', 'url', true], ['instagram', 'Instagram', 'url', true], ['facebook', 'Facebook', 'url', true],
  ['github', 'GitHub', 'url', true], ['x', 'X', 'url', true], ['website', 'Website', 'url', true],
]
const programFields: Field[] = [
  ['title', 'Title'], ['day', 'Program date', 'date'], ['time', 'Start time', 'time'], ['end', 'End time or duration (e.g. 48H)'],
  ['type', 'Activity type'], ['desc', 'Description', 'textarea'], ['speaker', 'Additional host / speaker credit', 'text', true], ['room', 'Room'],
]

function PictureInput({ value, onChange, label, maxKiB = 1024 }: {
  value: string; onChange: (value: string) => void; label: string; maxKiB?: number
}) {
  const limit = maxKiB === 1024 ? '1 MB' : `${maxKiB} KB`
  const [error, setError] = useState('')
  return <fieldset className="event-picture">
    <legend>{label}</legend>
    {value && <img src={value} alt={label + ' preview'} />}
    <label>Image URL<input type="url" maxLength={2048} value={value.startsWith('data:') ? '' : value} onChange={e => onChange(e.target.value)} /></label>
    <label>Upload JPG, PNG or WebP (up to {limit})<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
      const file = e.target.files?.[0]
      e.target.value = ''
      if (!file) return
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > maxKiB * 1024) {
        setError(`Choose a JPG, PNG or WebP up to ${limit}.`)
        return
      }
      setError('')
      const reader = new FileReader()
      reader.onload = () => onChange(String(reader.result))
      reader.onerror = () => setError('Could not read the image.')
      reader.readAsDataURL(file)
    }} /></label>
    {value && <button type="button" onClick={() => { onChange(''); setError('') }}>Remove image</button>}
    {error && <p role="alert">{error}</p>}
  </fieldset>
}

export function EventContentEditor({ section, startsOn, onDirtyChange, onSessionExpired }: { section: 'program' | 'speakers' | 'cover'; startsOn?: string; onDirtyChange?: (dirty: boolean) => void; onSessionExpired?: (reason: unknown) => boolean }) {
  const [rows, setRows] = useState<(ProgramItem | Speaker)[]>([])
  const [speakers, setSpeakers] = useState<Speaker[]>([])
  const [event, setEvent] = useState<EventInfo>()
  const [editing, setEditing] = useState<ProgramItem | Speaker | 'new' | null>(null)
  const [picture, setPicture] = useState('')
  const [baselinePicture, setBaselinePicture] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const endpoint = section + '/'
  const isProgram = section === 'program'
  const dirty = section === 'cover' ? picture !== baselinePicture : editing !== null
  useEffect(() => { onDirtyChange?.(dirty); return () => onDirtyChange?.(false) }, [dirty, onDirtyChange])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        if (section === 'cover') {
          const settings = await eventApi<EventInfo>('event/')
          if (active) { setEvent(settings); setPicture(settings.hackathon_cover); setBaselinePicture(settings.hackathon_cover) }
        } else {
          const [content, profiles, settings] = await Promise.all([
            eventApi<(ProgramItem | Speaker)[]>(endpoint + '?manage=1'),
            isProgram ? eventApi<Speaker[]>('speakers/?manage=1') : Promise.resolve([]),
            isProgram && !startsOn ? eventApi<EventInfo>('event/') : Promise.resolve(undefined),
          ])
          if (active) { setRows(content); setSpeakers(profiles); setEvent(settings) }
        }
        if (active) setLoaded(true)
      } catch (reason) {
        if (active && !onSessionExpired?.(reason)) setError(reason instanceof Error ? reason.message : 'Could not load event content.')
      }
    }
    void load()
    return () => { active = false }
  }, [section, endpoint, isProgram, startsOn, onSessionExpired])

  async function save(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try { await work(); setMessage('Changes saved.') }
    catch (reason) { if (!onSessionExpired?.(reason)) setError(reason instanceof Error ? reason.message : 'Could not save changes.') }
    finally { setBusy(false) }
  }

  function edit(row: typeof editing) {
    onDirtyChange?.(row !== null)
    setEditing(row)
    setPicture(row && row !== 'new' && 'photo' in row ? row.photo : '')
    setError('')
    setMessage('')
  }

  return <section className="event-content-editor">
    <h2>{section === 'cover' ? 'Hackathon cover' : isProgram ? 'Program' : 'Speakers'}</h2>
    {!loaded && !error && <p role="status">Loading event content…</p>}
    {section === 'cover' ? event && <form onSubmit={e => {
      e.preventDefault()
      void save(async () => {
        const next = await eventApi<EventInfo>('event/', 'PATCH', { hackathon_cover: picture })
        setPicture(next.hackathon_cover)
        setBaselinePicture(next.hackathon_cover)
        onDirtyChange?.(false)
      })
    }}>
      <fieldset disabled={busy}>
        <PictureInput label="Hackathon cover image" value={picture} onChange={value => { setPicture(value); onDirtyChange?.(value !== baselinePicture) }} />
        <button>Save cover</button>
      </fieldset>
    </form> : <>
      <button disabled={busy || !loaded} onClick={() => edit('new')}>{isProgram ? 'Add program item' : 'Add speaker'}</button>
      {editing && <form key={editing === 'new' ? editing : editing.id} onSubmit={e => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const values = fields(e.currentTarget)
        const payload = isProgram ? { ...values, speakers: data.getAll('speakers').map(Number) } : { ...values, photo: picture }
        void save(async () => {
          const row = await eventApi<ProgramItem | Speaker>(editing === 'new' ? endpoint : endpoint + editing.id + '/', editing === 'new' ? 'POST' : 'PATCH', payload)
          setRows(previous => editing === 'new' ? [...previous, row] : previous.map(item => item.id === row.id ? row : item))
          setEditing(null)
        })
      }}>
        <fieldset disabled={busy}>
          <legend>{editing === 'new' ? 'New entry' : 'Edit entry'}</legend>
          <div className="event-editor-grid">{(isProgram ? programFields : speakerFields).map(([key, name, type, optional]) => {
            const value = editing === 'new' ? key === 'day' ? startsOn ?? event?.starts_on : type === 'number' ? '0' : '' : String(editing[key as keyof typeof editing] ?? '')
            return <label key={key}>{name}{type === 'textarea' ? <textarea name={key} required rows={3} defaultValue={value} /> :
              <input type={type ?? 'text'} name={key} min={type === 'number' ? 0 : undefined} required={!optional} defaultValue={value} />}</label>
          })}</div>
          {isProgram ? <fieldset><legend>Linked speakers</legend>
            {speakers.length ? speakers.map(profile => <label className="event-editor-choice" key={profile.id}>
              <input type="checkbox" name="speakers" value={profile.id} defaultChecked={editing !== 'new' && 'speakers' in editing && (editing.speakers ?? []).includes(profile.id)} />
              {profile.name}{!profile.published && ' (hidden)'}
            </label>) : <p>Add profiles in Speakers to link them here.</p>}
          </fieldset> : <PictureInput label="Speaker photo" value={picture} onChange={setPicture} />}
          <button>Save changes</button><button type="button" onClick={() => edit(null)}>Cancel editing</button>
        </fieldset>
      </form>}
      <ul>{rows.map(row => <li key={row.id}>
        <span>{'title' in row ? row.title : row.name}{!row.published && ' (hidden)'}</span>
        <div><button disabled={busy} onClick={() => edit(row)}>Edit</button>
          <button disabled={busy || editing !== null} onClick={() => void save(async () => {
            const next = await eventApi<ProgramItem | Speaker>(endpoint + row.id + '/', 'PATCH', { published: !row.published })
            setRows(previous => previous.map(item => item.id === next.id ? next : item))
          })}>{row.published ? 'Hide' : 'Publish'}</button>
        </div>
      </li>)}</ul>
    </>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
  </section>
}

const organizationGroups = {
  partner_logos: 'Partners',
  guest_clubs: 'Guest clubs',
  participating_clubs: 'Participating clubs',
} as const

type OrganizationGroup = keyof typeof organizationGroups

export function OrganizationEditor({ onDirtyChange, onSessionExpired }: { onDirtyChange?: (dirty: boolean) => void; onSessionExpired?: (reason: unknown) => boolean }) {
  const { t } = usePreferences()
  const [group, setGroup] = useState<OrganizationGroup>('partner_logos')
  const [groupDirty, setGroupDirty] = useState(false)
  const updateDirty = useCallback((dirty: boolean) => { setGroupDirty(dirty); onDirtyChange?.(dirty) }, [onDirtyChange])
  return <section className="event-content-editor">
    <h2>Organizations</h2>
    <p>Manage the names and logos published on the event website.</p>
    <div className="organization-editor-tabs" role="group" aria-label="Organization group">
      {(Object.keys(organizationGroups) as OrganizationGroup[]).map(key => <button
        key={key} type="button" aria-pressed={key === group} onClick={() => {
          if (groupDirty && !window.confirm(t('Discard unsaved organization changes?'))) return
          updateDirty(false)
          setGroup(key)
        }}
      >{organizationGroups[key]}</button>)}
    </div>
    <OrganizationGroupEditor key={group} group={group} onDirtyChange={updateDirty} onSessionExpired={onSessionExpired} />
  </section>
}

function OrganizationGroupEditor({ group, onDirtyChange, onSessionExpired }: { group: OrganizationGroup; onDirtyChange?: (dirty: boolean) => void; onSessionExpired?: (reason: unknown) => boolean }) {
  const [logos, setLogos] = useState<(OrganizationLogo & { id: number })[]>()
  const updateDirty = useCallback((dirty: boolean) => onDirtyChange?.(dirty), [onDirtyChange])
  const nextId = useRef(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [baseline, setBaseline] = useState('')
  const serialized = JSON.stringify(logos?.map(({name,logo})=>({name,logo})) ?? [])
  useEffect(() => { updateDirty(!!logos && !!baseline && serialized !== baseline); return () => updateDirty(false) }, [serialized, baseline, logos, updateDirty])

  useEffect(() => {
    let active = true
    eventApi<EventInfo>('event/').then(event => {
      if (active) { const rows=(event[group] ?? []).map(entry => ({ ...entry, id: nextId.current++ })); setLogos(rows); setBaseline(JSON.stringify(rows.map(({name,logo})=>({name,logo})))) }
    }).catch(reason => { if (active && !onSessionExpired?.(reason)) setError(reason.message) })
    return () => { active = false }
  }, [group, onSessionExpired])

  function change(next: NonNullable<typeof logos>) {
    setLogos(next)
    updateDirty(true)
    setMessage('')
    setError('')
  }

  return <>
    {!logos && !error && <p role="status">Loading organizations…</p>}
    {logos && <form onSubmit={async e => {
      e.preventDefault()
      setBusy(true)
      setMessage('')
      setError('')
      try {
        const entries = logos.map(({ name, logo }) => ({ name, logo }))
        const event = await eventApi<EventInfo>('event/', 'PATCH', { [group]: entries })
        const saved=event[group].map((entry, index) => ({ ...entry, id: logos[index].id })); setLogos(saved); setBaseline(JSON.stringify(saved.map(({name,logo})=>({name,logo})))); updateDirty(false)
        setMessage('Organizations saved.')
      } catch (reason) {
        if (!onSessionExpired?.(reason)) setError(reason instanceof Error ? reason.message : 'Could not save organizations.')
      } finally {
        setBusy(false)
      }
    }}>
      <fieldset disabled={busy}>
        <legend>{organizationGroups[group]}</legend>
        {logos.map((entry, index) => {
          function edit(patch: Partial<OrganizationLogo>) {
            setLogos(current => current?.map(item => item.id === entry.id ? { ...item, ...patch } : item))
            updateDirty(true)
            setMessage('')
            setError('')
          }
          function move(target: number) {
            const next = [...(logos ?? [])]
            next[index] = next[target]
            next[target] = entry
            change(next)
          }
          return <fieldset className="organization-editor-row" key={entry.id}>
            <legend>Organization {index + 1}</legend>
            <label>Name<input required maxLength={100} value={entry.name} onChange={e => edit({ name: e.target.value })} /></label>
            <PictureInput label="Logo" value={entry.logo} maxKiB={64} onChange={logo => edit({ logo })} />
            <button type="button" disabled={index === 0} onClick={() => move(index - 1)}>Move up</button>
            <button type="button" disabled={index === logos.length - 1} onClick={() => move(index + 1)}>Move down</button>
            <button type="button" onClick={() => change(logos.filter((_, i) => i !== index))}>Remove organization</button>
          </fieldset>
        })}
        <button type="button" disabled={logos.length >= 24} onClick={() => change([...logos, { id: nextId.current++, name: '', logo: '' }])}>Add organization</button>
        <button type="submit">Save organizations</button>
      </fieldset>
    </form>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
  </>
}
