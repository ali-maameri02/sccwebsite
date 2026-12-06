import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { ApiError } from '../../api'
import { eventApi } from '../../event'
import type { Speaker } from '../../event'
import { usePreferences } from '../../preferences'
import './speaker-management.css'

type SpeakerDraft = Omit<Speaker, 'id'>
type EditorTarget = Speaker | 'new' | null
type Errors = Record<string, string[]>

const socialFields = ['linkedin', 'instagram', 'facebook', 'github', 'x', 'website'] as const
const blankSpeaker = (position: number): SpeakerDraft => ({
  name: '', initials: '', photo: '', linkedin: '', instagram: '', facebook: '', github: '', x: '', website: '',
  role: '', org: '', kind: '', bio: '', session: '', time: '', position, published: true,
})
const ordered = (items: Speaker[]) => [...items].sort((a, b) => a.position - b.position || a.id - b.id)

export function SpeakerManagement({ onDirtyChange, onSessionExpired }: {
  onDirtyChange: (dirty: boolean) => void
  onSessionExpired: (reason: unknown) => boolean
}) {
  const { t, language } = usePreferences()
  const tx = (key: string, values: Record<string, string | number>) => Object.entries(values).reduce((text, [name, value]) => text.split(`{{${name}}}`).join(String(value)), t(key))
  const [rows, setRows] = useState<Speaker[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [editing, setEditing] = useState<EditorTarget>(null)
  const [draft, setDraft] = useState<SpeakerDraft>(() => blankSpeaker(0))
  const [fieldErrors, setFieldErrors] = useState<Errors>({})
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [previewBroken, setPreviewBroken] = useState(false)
  const [brokenPhotos, setBrokenPhotos] = useState<Set<number>>(() => new Set())
  const requestSequence = useRef(0)
  const mutationLock = useRef(false)
  const fileGeneration = useRef(0)
  const fileReader = useRef<FileReader | undefined>(undefined)
  const callbacks = useRef({ t, onSessionExpired })
  const pending = editing !== null || busy || uncertain

  useEffect(() => { onDirtyChange(pending) }, [pending, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])
  useEffect(() => { callbacks.current = { t, onSessionExpired } }, [t, onSessionExpired])
  useEffect(() => {
    if (busy || !Object.keys(fieldErrors).length) return
    const first = Object.keys(fieldErrors).find(key => document.getElementById(`speaker-${key}`))
    if (first) document.getElementById(`speaker-${first}`)?.focus()
  }, [busy, fieldErrors])

  const reload = useCallback(async () => {
    const sequence = ++requestSequence.current
    setLoading(true); setLoadError(false); setError('')
    try {
      const result = await eventApi<Speaker[]>('speakers/?manage=1')
      if (sequence !== requestSequence.current) return false
      if (!Array.isArray(result) || result.some(item => !Number.isInteger(item.id) || !Number.isFinite(item.position))) throw new Error('Speaker directory response is invalid.')
      setRows(ordered(result)); setLoaded(true); setBrokenPhotos(new Set()); setUncertain(false)
      return true
    } catch (reason) {
      if (sequence !== requestSequence.current) return false
      if (!callbacks.current.onSessionExpired(reason)) { setLoadError(true); setError(reason instanceof Error ? reason.message : callbacks.current.t('Could not load speakers.')) }
      return false
    } finally { if (sequence === requestSequence.current) setLoading(false) }
  }, [])

  useEffect(() => { void reload() }, [reload])
  useEffect(() => () => { requestSequence.current++; fileGeneration.current++; fileReader.current?.abort() }, [])

  function beginEdit(target: EditorTarget) {
    if (busy || uncertain || mutationLock.current) return
    const initial = target && target !== 'new' ? { ...target } : blankSpeaker(rows.reduce((max, row) => Math.max(max, row.position), -1) + 1)
    setDraft(initial); setEditing(target); setFieldErrors({}); setError(''); setMessage('')
  }

  function closeEditor() {
    if (busy) return
    fileGeneration.current++; fileReader.current?.abort(); fileReader.current = undefined
    setEditing(null); setFieldErrors({}); setError(''); setMessage('')
  }

  function setValue<K extends keyof SpeakerDraft>(key: K, value: SpeakerDraft[K]) {
    setDraft(current => ({ ...current, [key]: value }))
    setFieldErrors(current => { const next = { ...current }; delete next[key]; return next })
    setError(''); setMessage('')
  }

  function changePhotoUrl(value: string) {
    fileGeneration.current++; fileReader.current?.abort(); fileReader.current = undefined
    setPreviewBroken(false)
    setValue('photo', value)
  }

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    fileGeneration.current++; fileReader.current?.abort()
    const generation = fileGeneration.current
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 1024 * 1024) {
      setError(t('Choose a JPG, PNG or WebP image up to 1 MB.'))
      return
    }
    setError(''); setMessage('')
    const reader = new FileReader()
    fileReader.current = reader
    reader.onerror = () => { if (generation === fileGeneration.current) setError(t('Could not read this image. Choose another file.')) }
    reader.onabort = () => {}
    reader.onload = () => {
      if (generation !== fileGeneration.current || typeof reader.result !== 'string') return
      const source = reader.result
      const image = new Image()
      image.onerror = () => { if (generation === fileGeneration.current) setError(t('This image could not be decoded. Choose a valid image file.')) }
      image.onload = () => {
        if (generation !== fileGeneration.current) return
        if (image.naturalWidth * image.naturalHeight > 16_000_000) { setError(t('The image dimensions exceed 16 megapixels.')); return }
        setPreviewBroken(false)
        setValue('photo', source)
        if (fileReader.current === reader) fileReader.current = undefined
      }
      image.src = source
    }
    reader.readAsDataURL(file)
  }

  function renderField(key: keyof SpeakerDraft, label: string, options: { max?: number; type?: string; required?: boolean; multiline?: boolean; hint?: string } = {}) {
    const id = `speaker-${key}`
    const errors = fieldErrors[key] ?? []
    const describedBy = [options.hint ? `${id}-hint` : '', errors.length ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined
    const common = {
      id, name: key, required: options.required, maxLength: options.max,
      'aria-invalid': errors.length > 0 ? true as const : undefined,
      'aria-describedby': describedBy,
      value: key === 'photo' && draft.photo.startsWith('data:') ? '' : String(draft[key] ?? ''),
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        if (key === 'photo') changePhotoUrl(event.currentTarget.value)
        else setValue(key, (options.type === 'number' ? Number(event.currentTarget.value) : event.currentTarget.value) as SpeakerDraft[typeof key])
      },
    }
    return <label className="speaker-field" htmlFor={id} key={key}><span>{t(label)}{options.required && <span aria-hidden="true"> *</span>}</span>
      {options.multiline ? <textarea {...common} rows={5} /> : <input {...common} type={options.type ?? 'text'} min={options.type === 'number' ? 0 : undefined} max={options.type === 'number' ? 32767 : undefined} step={options.type === 'number' ? 1 : undefined} />}
      {options.hint && <small id={`${id}-hint`}>{t(options.hint)}</small>}
      {errors.length > 0 && <small className="speaker-field-error" id={`${id}-error`}>{errors.join(' ')}</small>}
    </label>
  }

  async function refreshAfterMutation(successText: string) {
    setMessage(t(successText))
    const success = await reload()
    if (!success) setError(t('The speaker change was saved, but the directory could not be refreshed. Retry the directory refresh.'))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mutationLock.current || busy || uncertain || !editing) return
    mutationLock.current = true; setBusy(true); setError(''); setMessage(''); setFieldErrors({}); onDirtyChange(true)
    const target = editing
    let unresolved = false
    let saved = false
    try {
      const result = await eventApi<Speaker>(target === 'new' ? 'speakers/' : `speakers/${target.id}/`, target === 'new' ? 'POST' : 'PATCH', draft)
      setRows(current => ordered(target === 'new' ? [...current, result] : current.map(row => row.id === result.id ? result : row)))
      setEditing(null)
      saved = true
      await refreshAfterMutation(target === 'new' ? 'Speaker created.' : 'Speaker changes saved.')
    } catch (reason) {
      if (onSessionExpired(reason)) return
      if (reason instanceof ApiError && reason.outcome === 'uncertain') {
        unresolved = true; setUncertain(true)
        setError(t('The save result is uncertain. Refresh the directory before attempting another save.'))
      } else if (reason instanceof ApiError && Object.keys(reason.fieldErrors).length) {
        const mapped = reason.fieldErrors as Errors
        setFieldErrors(mapped); setError(t('Review the highlighted speaker fields.'))
      } else setError(reason instanceof Error ? reason.message : t('Could not save speaker changes.'))
    } finally { mutationLock.current = false; setBusy(false); onDirtyChange(unresolved || (!saved && editing !== null)) }
  }

  async function changeVisibility(row: Speaker) {
    if (mutationLock.current || busy || uncertain) return
    mutationLock.current = true; setBusy(true); setError(''); setMessage(''); onDirtyChange(true)
    let unresolved = false
    try {
      const result = await eventApi<Speaker>(`speakers/${row.id}/`, 'PATCH', { published: !row.published })
      setRows(current => ordered(current.map(item => item.id === result.id ? result : item)))
      await refreshAfterMutation(result.published ? 'Speaker published.' : 'Speaker hidden.')
    } catch (reason) {
      if (onSessionExpired(reason)) return
      if (reason instanceof ApiError && reason.outcome === 'uncertain') {
        unresolved = true; setUncertain(true); setError(t('The visibility change result is uncertain. Refresh the directory before another action.'))
      } else setError(reason instanceof Error ? reason.message : t('Could not update speaker visibility.'))
    } finally { mutationLock.current = false; setBusy(false); onDirtyChange(unresolved || editing !== null) }
  }

  const profileError = Object.entries(fieldErrors).filter(([key]) => !['photo', ...socialFields].includes(key)).length > 0
  return <section className="speaker-management" aria-labelledby="speaker-management-title" aria-busy={loading || busy}>
    <header className="speaker-management-heading"><div><p className="speaker-eyebrow">{t('CONTENT')}</p><h2 id="speaker-management-title">{t('Speakers')}</h2><p>{t('Manage speaker profiles, visibility, and display order.')}</p></div><button className="speaker-primary" type="button" disabled={!loaded || loading || busy || uncertain || editing !== null} onClick={() => beginEdit('new')}>{t('Add speaker')}</button></header>
    {loading && !loaded && <p className="speaker-state" role="status">{t('Loading speakers…')}</p>}
    {error && <div className="speaker-alert" role="alert"><p>{error}</p>{(loadError || uncertain) && <button className="speaker-secondary" type="button" disabled={loading || busy} onClick={() => void reload()}>{t(loading ? 'Refreshing…' : 'Refresh directory')}</button>}</div>}
    {message && <p className="speaker-success" role="status">{message}</p>}
    {editing !== null && <form className="speaker-editor" onSubmit={submit} aria-labelledby="speaker-editor-title">
      <header className="speaker-editor-heading"><div><p className="speaker-eyebrow">{t(editing === 'new' ? 'NEW SPEAKER PROFILE' : 'EDIT SPEAKER PROFILE')}</p><h3 id="speaker-editor-title">{t(editing === 'new' ? 'Add speaker' : 'Edit speaker')}</h3><p>{t('Fields marked with an asterisk are required.')}</p></div></header>
      {profileError && <div className="speaker-field-summary" role="alert">{t('Review the highlighted speaker fields.')}</div>}
      <fieldset className="speaker-fieldset" disabled={busy || uncertain}>
        <legend>{t('Professional profile')}</legend>
        <div className="speaker-form-grid">
          {renderField('name', 'Full name', { max: 120, required: true })}
          {renderField('initials', 'Portrait initials', { max: 8, required: true })}
          {renderField('role', 'Professional title', { max: 120, required: true })}
          {renderField('org', 'Affiliation', { max: 120, required: true })}
          {renderField('kind', 'Speaker category', { max: 80, required: true })}
          {renderField('bio', 'Biography', { max: 1500, required: true, multiline: true })}
        </div>
      </fieldset>
      <fieldset className="speaker-fieldset" disabled={busy || uncertain}>
        <legend>{t('Featured session')}</legend>
        <div className="speaker-form-grid">
          {renderField('session', 'Session title or description', { max: 180, required: true })}
          {renderField('time', 'Session display time', { max: 60, required: true })}
          {renderField('position', 'Display order', { type: 'number', required: true, hint: 'Lower numbers appear earlier in the speaker directory.' })}
        </div>
      </fieldset>
      <fieldset className="speaker-fieldset" disabled={busy || uncertain}>
        <legend>{t('Speaker portrait')}</legend>
        <p className="speaker-help">{t('Use an image URL or upload a JPG, PNG, or WebP image up to 1 MB.')}</p>
        <div className="speaker-photo-layout">
          <div className="speaker-photo-preview" aria-live="polite">{draft.photo && !previewBroken ? <img src={draft.photo} alt={t('Speaker portrait preview')} onError={() => setPreviewBroken(true)} /> : <span>{draft.initials || t('Initials')}</span>}</div>
          <div className="speaker-form-grid speaker-photo-fields">
            {renderField('photo', 'Image URL', { max: 2048, type: 'url' })}
            <label className="speaker-field" htmlFor="speaker-photo-upload"><span>{t('Upload portrait')}</span><input id="speaker-photo-upload" type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} aria-describedby="speaker-photo-help" /><small id="speaker-photo-help">{t('JPG, PNG, or WebP. Maximum 1 MB and 16 megapixels.')}</small></label>
            {draft.photo && <button className="speaker-secondary speaker-photo-remove" type="button" onClick={() => changePhotoUrl('')}>{t('Remove portrait')}</button>}
          </div>
        </div>
      </fieldset>
      <fieldset className="speaker-fieldset" disabled={busy || uncertain}>
        <legend>{t('Professional links')}</legend>
        <div className="speaker-form-grid">{socialFields.map(key => renderField(key, key === 'x' ? 'X profile URL' : `${key[0].toUpperCase()}${key.slice(1)} URL`, { max: 2048, type: 'url' }))}</div>
      </fieldset>
      <fieldset className="speaker-fieldset speaker-publication" disabled={busy || uncertain}>
        <legend>{t('Public visibility')}</legend>
        <label className="speaker-toggle"><input type="checkbox" checked={draft.published} onChange={event => setValue('published', event.currentTarget.checked)} /><span>{draft.published ? t('Published on the event website') : t('Hidden from the event website')}</span></label>
      </fieldset>
      <div className="speaker-editor-actions"><button className="speaker-primary" type="submit" disabled={busy || uncertain}>{t(busy ? 'Saving speaker…' : 'Save speaker')}</button><button className="speaker-secondary" type="button" disabled={busy} onClick={closeEditor}>{t('Cancel editing')}</button></div>
    </form>}
    {loaded && !rows.length && !editing && <div className="speaker-empty"><h3>{t('No speaker profiles yet')}</h3><p>{t('Add a profile to begin building the speaker directory.')}</p></div>}
    {loaded && rows.length > 0 && <div className="speaker-grid">{ordered(rows).map(row => <article className="speaker-card" key={row.id}>
      <div className="speaker-card-portrait">{row.photo && !brokenPhotos.has(row.id) ? <img src={row.photo} alt={tx('Portrait of {{name}}', { name: row.name })} onError={() => setBrokenPhotos(current => new Set(current).add(row.id))} /> : <div className="speaker-card-fallback" role="img" aria-label={tx('Portrait initials {{initials}}', { initials: row.initials })}><span>{row.initials || 'AI'}</span></div>}<span className={`speaker-visibility speaker-visibility-${row.published ? 'published' : 'hidden'}`}>{t(row.published ? 'Published' : 'Hidden')}</span></div>
      <div className="speaker-card-content"><p className="speaker-card-order">{t('Display order')}: {new Intl.NumberFormat(language).format(row.position)}</p><h3><bdi dir="auto">{row.name}</bdi></h3><p className="speaker-card-role"><bdi dir="auto">{row.role}</bdi></p><p className="speaker-card-org"><bdi dir="auto">{row.org}</bdi></p><p className="speaker-card-category"><bdi dir="auto">{row.kind}</bdi></p><div className="speaker-card-actions"><button className="speaker-secondary" type="button" disabled={busy || uncertain} onClick={() => beginEdit(row)}>{t('Edit')}</button><button className={row.published ? 'speaker-danger' : 'speaker-primary'} type="button" disabled={busy || uncertain || editing !== null} aria-label={tx(row.published ? 'Hide {{name}} from event website' : 'Publish {{name}} on event website', { name: row.name })} onClick={() => void changeVisibility(row)}>{t(row.published ? 'Hide' : 'Publish')}</button></div></div>
    </article>)}</div>}
  </section>
}
