import { useEffect, useState } from 'react'
import { api } from './api'
import { Panel } from './DashboardUI'

export type LegacyEntry = { name: string; role: string; quote: string; image: string }
type LegacyDraft = LegacyEntry & { key: string }

export function LegacyWorkspace() {
  const [entries, setEntries] = useState<LegacyDraft[] | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)

  useEffect(() => {
    let active = true
    api<{ entries: LegacyEntry[] }>('legacy/').then(result => {
      if (active) setEntries(result.entries.map(entry => ({ ...entry, key: crypto.randomUUID() })))
    }).catch(reason => { if (active) setError(reason.message) })
    return () => { active = false }
  }, [])

  function update(key: string, field: keyof LegacyEntry, value: string) {
    setEntries(current => current?.map(entry => entry.key === key ? { ...entry, [field]: value } : entry) ?? null)
    setMessage('')
  }

  function move(index: number, direction: number) {
    setEntries(current => {
      if (!current) return current
      const next = [...current]
      const target = index + direction
      next[index] = current[target]
      next[target] = current[index]
      return next
    })
    setMessage('')
  }

  function upload(key: string, file: File | undefined) {
    if (!file) return
    setError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 350 * 1024) {
      setError('Choose a JPG, PNG, or WebP image up to 350 KB.')
      return
    }
    const reader = new FileReader()
    setReading(true)
    reader.onload = () => update(key, 'image', String(reader.result))
    reader.onerror = () => setError('Could not read the photo.')
    reader.onloadend = () => setReading(false)
    reader.readAsDataURL(file)
  }

  return <Panel title="Our Legacy" subtitle="Manage the people and portraits shown on the homepage.">
    {entries && <form className="dash-form p-5" onSubmit={async event => {
      event.preventDefault()
      setMessage('')
      setError('')
      setBusy(true)
      try {
        const result = await api<{ entries: LegacyEntry[] }>('legacy/', 'PATCH', {
          entries: entries.map(({ name, role, quote, image }) => ({ name, role, quote, image })),
        })
        setEntries(result.entries.map((entry, index) => ({ ...entry, key: entries[index].key })))
        setMessage('Our Legacy saved.')
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Could not save Our Legacy.')
      } finally {
        setBusy(false)
      }
    }}>
      <fieldset className="grid gap-4" disabled={busy || reading}>
        {entries.map((entry, index) => <fieldset key={entry.key} className="grid gap-3 rounded-xl border border-[#e9e2f0] p-4">
          <legend className="px-2 font-bold">{entry.name || 'New profile'}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Name<input required maxLength={100} value={entry.name} onChange={event => update(entry.key, 'name', event.target.value)} /></label>
            <label>Role and years<input required maxLength={100} value={entry.role} onChange={event => update(entry.key, 'role', event.target.value)} /></label>
          </div>
          <label>Quote<textarea rows={2} maxLength={500} value={entry.quote} onChange={event => update(entry.key, 'quote', event.target.value)} /></label>
          {/^(https?:\/\/|data:image\/(jpeg|png|webp);base64,)/i.test(entry.image) && <img src={entry.image} alt={`Portrait preview for ${entry.name || 'new profile'}`} className="size-24 rounded-lg object-cover" />}
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Photo URL<input type="url" maxLength={2048} value={entry.image.startsWith('data:') ? '' : entry.image} onChange={event => update(entry.key, 'image', event.target.value)} /></label>
            <label>Upload or replace photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
              upload(entry.key, event.target.files?.[0])
              event.target.value = ''
            }} /></label>
          </div>
          <div className="flex flex-wrap gap-3">
            {entry.image && <button type="button" className="dash-text-button" onClick={() => update(entry.key, 'image', '')}>Remove photo</button>}
            <button type="button" className="dash-text-button" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
            <button type="button" className="dash-text-button" disabled={index === entries.length - 1} onClick={() => move(index, 1)}>Move down</button>
            <button type="button" className="dash-text-button danger" onClick={() => {
              setEntries(current => current?.filter(item => item.key !== entry.key) ?? null)
              setMessage('')
            }}>Remove profile</button>
          </div>
        </fieldset>)}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="dash-button" disabled={entries.length >= 30} onClick={() => {
            setEntries([...entries, { key: crypto.randomUUID(), name: '', role: '', quote: '', image: '' }])
            setMessage('')
          }}>Add profile</button>
          <button className="dash-button primary">Save Our Legacy</button>
        </div>
      </fieldset>
      {message && <p role="status">{message}</p>}
    </form>}
    {error && <p role="alert" className="p-5 text-rose-700">{error}</p>}
  </Panel>
}
