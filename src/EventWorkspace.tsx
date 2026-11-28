import { useEffect, useRef, useState } from 'react'
import { EventContentEditor, OrganizationEditor } from '../ai-preneur-frontend/src/EventContentEditor'
import { Link } from 'react-router'
import { eventColors, eventDate, eventTypes } from './club'
import type { ClubEvent } from './club'
import { Badge, Dialog, Empty, exportCsv, FormFooter, Panel, SearchField } from './DashboardUI'
import { Icon } from './Icon'
import { Pass } from './Pass'
import { passCode, useWorkspace } from './workspace'
import type { Participant } from './workspace'

const imageTypes = ['image/jpeg', 'image/png', 'image/webp']

export function EventsWorkspace() {
  const { data, update } = useWorkspace()
  const [eventContent, setEventContent] = useState<'program' | 'speakers' | 'cover' | 'logos' | null>(null)
  const [filter, setFilter] = useState('All statuses')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [gallery, setGallery] = useState<string | null>(null)
  const [removing, setRemoving] = useState<ClubEvent | null>(null)
  const [archiving, setArchiving] = useState<ClubEvent | null>(null)
  const visible = data.events.filter(item => (filter === 'All statuses' || item.status === filter) && item.title.toLowerCase().includes(query.trim().toLowerCase()))
  const selected = data.events.find(item => item.id === editing)
  const galleryEvent = data.events.find(item => item.id === gallery)
  function setStatus(event: ClubEvent, status: ClubEvent['status']) {
    update(state => ({ ...state, events: state.events.map(item => item.id !== event.id ? item : { ...item, status, registrationOpen: status === 'Published' ? item.registrationOpen : false }) }), `${event.title} ${status.toLowerCase()}.`)
    setArchiving(null)
  }
  return <>
    <Panel title="Event management" subtitle="Create drafts, publish announcements, and add photos after the event." actions={<button className="dash-button primary" onClick={() => setEditing('new')}><Icon name="plus" className="size-4" /> Create event</button>}>
      <div className="dash-toolbar"><SearchField value={query} onChange={setQuery} placeholder="Search events" /><select className="dash-select" aria-label="Event status" value={filter} onChange={e => setFilter(e.target.value)}>{['All statuses', 'Draft', 'Published', 'Archived'].map(item => <option key={item}>{item}</option>)}</select></div>
      {visible.length ? <div className="dash-table-wrap"><table className="dash-table"><thead><tr><th>Event</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {visible.map(event => <tr key={event.id}>
          <td><b>{event.title}</b><small>{event.type} · {event.place}</small></td><td>{eventDate(event)}</td><td><Badge>{event.status}</Badge></td>
          <td><div className="flex flex-wrap gap-x-3 gap-y-1">
            <button className="dash-text-button" onClick={() => setEditing(event.id)}>Edit<span className="sr-only"> {event.title}</span></button>
            <button className="dash-text-button" onClick={() => setGallery(event.id)}>Photos<span className="sr-only"> for {event.title}</span></button>
            {event.status === 'Draft' ? <button className="dash-text-button" onClick={() => setStatus(event, 'Published')}>Publish<span className="sr-only"> {event.title}</span></button>
              : <Link className="dash-text-button" to={`/events/${event.id}`}>View<span className="sr-only"> {event.title}</span></Link>}
            {event.status === 'Published' && <button className="dash-text-button" onClick={() => setArchiving(event)}>Archive<span className="sr-only"> {event.title}</span></button>}
            <button className="dash-text-button danger" onClick={() => setRemoving(event)}>Remove<span className="sr-only"> {event.title}</span></button>
            {event.status === 'Archived' && <button className="dash-text-button" onClick={() => setStatus(event, 'Draft')}>Move to draft<span className="sr-only">: {event.title}</span></button>}
          </div></td>
        </tr>)}
      </tbody></table></div> : <Empty title="No events found" body="Change your filters or create an event." />}
    </Panel>
    <Panel title="AI Preneur" subtitle="Manage the program, speaker profiles, hackathon cover, and organizations on the event site.">
      <div className="flex flex-wrap gap-2 p-5">
        {([['program', 'Program'], ['speakers', 'Speakers'], ['cover', 'Hackathon cover'], ['logos', 'Organizations']] as const).map(([section, label]) =>
          <button key={section} className="dash-button" aria-pressed={eventContent === section}
            onClick={() => setEventContent(eventContent === section ? null : section)}>{label}</button>)}
      </div>
      {eventContent && <div className="px-5 pb-5">{eventContent === 'logos' ? <OrganizationEditor /> : <EventContentEditor key={eventContent} section={eventContent} />}</div>}
    </Panel>
    {editing && <EventEditor event={selected} leadership onClose={() => setEditing(null)} />}
    {galleryEvent && <Gallery event={galleryEvent} onClose={() => setGallery(null)} />}
    {removing && <Dialog title={`Remove ${removing.title}?`} onClose={() => setRemoving(null)}>
      <p className="text-sm text-[#6b647b]">This removes the event from the website and closes registration. The database retains the event, photos, and participant records.</p>
      <div className="mt-5 flex justify-end gap-2">
        <button className="dash-button" onClick={() => setRemoving(null)}>Cancel</button>
        <button className="dash-button danger" onClick={() => {
          update(state => ({ ...state, events: state.events.filter(item => item.id !== removing.id) }), `${removing.title} removed.`)
          setRemoving(null)
        }}>Remove event</button>
      </div>
    </Dialog>}
    {archiving && <Dialog title={`Archive ${archiving.title}?`} onClose={() => setArchiving(null)}>
      <p className="text-sm text-[#6b647b]">This closes registration and moves the event to the public archive. Event details, photos, and participant records are retained in the database.</p>
      <div className="mt-5 flex justify-end gap-2"><button className="dash-button" onClick={() => setArchiving(null)}>Cancel</button><button className="dash-button primary" onClick={() => setStatus(archiving, 'Archived')}>Archive event</button></div>
    </Dialog>}
  </>
}

function EventEditor({ event, leadership = false, onClose }: { event?: ClubEvent; leadership?: boolean; onClose: () => void }) {
  const { data, update } = useWorkspace()
  const [error, setError] = useState('')
  return <Dialog title={event ? 'Edit event' : 'Create event'} subtitle={event ? event.title : 'New events start as drafts.'} onClose={onClose}>
    <form className="dash-form" onSubmit={e => {
      e.preventDefault()
      const form = new FormData(e.currentTarget)
      const value = (key: string) => String(form.get(key) ?? '').trim()
      const title = leadership ? value('title') : event?.title ?? ''
      const type = leadership ? value('type') as ClubEvent['type'] : event?.type ?? 'Community'
      if (![title, value('description'), value('place'), value('time')].every(Boolean)) return setError('Enter a title, description, venue, and time.')
      const next: ClubEvent = {
        ...event, id: event?.id ?? crypto.randomUUID(), title, type, color: event?.color && !leadership ? event.color : eventColors[type],
        website: value('website'), details: value('details'),
        description: value('description'), place: value('place'), date: value('date'), time: value('time'),
        department: leadership ? value('department') : event?.department ?? '',
        status: event?.status ?? 'Draft', registrationOpen: event?.status !== 'Archived' && form.has('registration'), photos: event?.photos ?? [],
      }
      update(state => ({ ...state, events: event ? state.events.map(item => item.id === next.id ? next : item) : [next, ...state.events] }), `${title} ${event ? 'updated' : 'saved as a draft'}.`)
      onClose()
    }}>
      {leadership && <>
        <label>Event title<input required name="title" maxLength={100} defaultValue={event?.title} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Event type<select name="type" defaultValue={event?.type}>{eventTypes.map(item => <option key={item}>{item}</option>)}</select></label>
          <label>Host department<select name="department" defaultValue={event?.department}>{data.departments.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
        </div>
      </>}
      <div className="grid gap-3 sm:grid-cols-2"><label>Date<input required type="date" name="date" defaultValue={event?.date} /></label><label>Time<input required name="time" defaultValue={event?.time} placeholder="14:00 – 17:00" maxLength={48} /></label></div>
      <label>Venue<input required name="place" maxLength={100} defaultValue={event?.place} /></label>
      <label>Description<textarea required name="description" rows={3} maxLength={1400} defaultValue={event?.description} /></label>
      <label>More event details<textarea name="details" rows={5} maxLength={5000} defaultValue={event?.details} /></label>
      <label>Official event website<input type="url" name="website" maxLength={2048} defaultValue={event?.website} placeholder="https://example.com" /></label>
      {event?.status !== 'Archived' && <label className="flex! items-center gap-2"><input name="registration" type="checkbox" defaultChecked={event?.registrationOpen ?? true} /> Allow registration when published</label>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <FormFooter cancel={onClose} submit={event ? 'Save event' : 'Save draft'} />
    </form>
  </Dialog>
}

function Gallery({ event, onClose }: { event: ClubEvent; onClose: () => void }) {
  const { update } = useWorkspace()
  const [error, setError] = useState('')
  const [file, setFile] = useState<File | null>(null)
  function savePhotos(photos: ClubEvent['photos'], message: string) {
    update(state => ({ ...state, events: state.events.map(item => item.id === event.id ? { ...item, photos } : item) }), message)
  }
  return <Dialog title="Event photos" subtitle={`${event.title} · photos appear on the public event page.`} onClose={onClose}>
    <ul className="mb-4 grid grid-cols-2 gap-3">
      {event.photos.map(photo => <li key={photo.src} className="overflow-hidden rounded-xl border border-[#ebe4f4]">
        <img src={photo.src} alt={photo.alt} className="aspect-video w-full object-cover" />
        <div className="flex flex-wrap items-center justify-between gap-2 p-2"><span className="text-xs">{photo.alt}</span><button className="dash-text-button danger" onClick={() => { savePhotos(event.photos.filter(item => item.src !== photo.src), `Photo removed from ${event.title}.`); void 0 }}>Remove<span className="sr-only"> photo: {photo.alt}</span></button></div>
      </li>)}
    </ul>
    <form className="dash-form" onSubmit={e => {
      e.preventDefault()
      const form = new FormData(e.currentTarget)
      const alt = String(form.get('alt')).trim()
      const url = String(form.get('imageUrl') ?? '').trim()
      if (!alt || Boolean(file) === Boolean(url)) return setError('Choose one photo source and describe the image.')
      const add = (src: string) => {
        if (event.photos.some(photo => photo.src === src)) return setError('This photo is already in the gallery.')
        savePhotos([...event.photos, { src, alt }], `Photo added to ${event.title}.`)
        formElement.reset()
        setFile(null)
        setError('')
      }
      const formElement = e.currentTarget
      if (url) {
        if (!/^https?:\/\//i.test(url)) return setError('Enter an HTTP or HTTPS image URL.')
        add(url)
        return
      }
      if (!file || !imageTypes.includes(file.type) || file.size > 1.5 * 1024 * 1024) {
        return setError('Choose a JPG, PNG, or WebP smaller than 1.5 MB.')
      }
      const reader = new FileReader()
      reader.onload = () => add(String(reader.result))
      reader.onerror = () => setError('Could not read image.')
      reader.readAsDataURL(file)
    }}>
      <label>Upload image<input type="file" accept={imageTypes.join(',')} onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
      <label>Or link to an image<input name="imageUrl" type="url" maxLength={2048} placeholder="https://example.com/photo.jpg" /></label>
      <label>Image description<input name="alt" required maxLength={180} placeholder="Describe what’s in the photo" /></label>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <FormFooter cancel={onClose} submit="Add photo" />
    </form>
  </Dialog>
}

export function ProjectDetails({ event }: { event: ClubEvent }) {
  const [editing, setEditing] = useState(false)
  return <Panel title={event.title} subtitle={event.type} actions={<>
    {event.status !== 'Draft' && <Link to={`/events/${event.id}`} className="dash-button">View public page <Icon name="arrow" className="size-4" /></Link>}
    <button className="dash-button primary" onClick={() => setEditing(true)}>Edit event details</button>
  </>}>
    <div className="p-5"><Badge>{event.status}</Badge><p className="mt-4 max-w-xl text-sm leading-6 text-[#554b69]">{event.description}</p>
      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
        {[['Date', eventDate(event)], ['Time', event.time], ['Venue', event.place]].map(([label, value]) => <div key={label}><dt className="text-xs font-bold text-[#6b647b]">{label}</dt><dd className="mt-1 font-bold">{value}</dd></div>)}
      </dl>
    </div>
    {editing && <EventEditor event={event} onClose={() => setEditing(false)} />}
  </Panel>
}

export function RegistrationsWorkspace({ event, checkIn = false }: { event: ClubEvent; checkIn?: boolean }) {
  const { data, update } = useWorkspace()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All statuses')
  const [showPass, setShowPass] = useState<Participant | null>(null)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const roster = data.participants.filter(item => item.event === event.id)
  const visible = roster.filter(item => (checkIn ? item.status === 'Confirmed' : filter === 'All statuses' || filter === item.status) && `${item.name} ${item.email}`.toLowerCase().includes(query.trim().toLowerCase()))
  function change(p: Participant, changes: Partial<Participant>, message: string) {
    update(state => ({ ...state, participants: state.participants.map(item => item.id === p.id ? { ...item, ...changes } : item) }), message)
  }
  function scan(code: string) {
    const participant = roster.find(item => passCode(item.id) === code.trim())
    if (!participant) return 'This pass doesn’t match a registration for this event.'
    if (participant.status !== 'Confirmed') return 'Confirm this registration before checking the participant in.'
    if (participant.checkedAt) return `${participant.name} is already checked in.`
    change(participant, { checkedAt: new Date().toISOString() }, `${participant.name} checked in to ${event.title}.`)
    return `${participant.name} checked in.`
  }
  return <>
    {checkIn && <Scanner onCode={scan} />}
    <Panel title={checkIn ? 'Attendance roster' : 'Event registrations'} subtitle={`${visible.length} shown · ${event.title}`} actions={<>
      <button className="dash-button" onClick={() => exportCsv('event-registrations', [['Name', 'Email', 'Participation', 'Status', 'Checked in'], ...visible.map(item => [item.name, item.email, item.role, item.status, item.checkedAt ?? ''])])}><Icon name="download" className="size-4" /> Export</button>
      {!checkIn && <button className="dash-button primary" onClick={() => { setError(''); setAdding(true) }}><Icon name="plus" className="size-4" /> Add participant</button>}
    </>}>
      <div className="dash-toolbar"><SearchField value={query} onChange={setQuery} placeholder="Search participants" />
        {!checkIn && <select className="dash-select" aria-label="Registration status" value={filter} onChange={e => setFilter(e.target.value)}>{['All statuses', 'Pending', 'Confirmed', 'Declined'].map(item => <option key={item}>{item}</option>)}</select>}
      </div>
      {visible.length > 0 ? <div className="dash-table-wrap"><table className="dash-table"><thead><tr><th>Participant</th><th>Participation</th><th>{checkIn ? 'Attendance' : 'Registration'}</th><th>Actions</th></tr></thead><tbody>
        {visible.map(item => <tr key={item.id}><td><b>{item.name}</b><small>{item.email}</small></td><td>{item.role}</td><td><Badge>{checkIn ? item.checkedAt ? 'Checked in' : 'Not checked in' : item.status}</Badge></td><td>
          {checkIn ? <button className="dash-text-button" onClick={() => item.checkedAt ? change(item, { checkedAt: undefined }, `Check-in undone for ${item.name}.`) : scan(passCode(item.id))}>{item.checkedAt ? 'Undo check-in' : 'Check in'}<span className="sr-only">: {item.name}</span></button> : <div className="flex items-center gap-3">
            <select className="dash-select" aria-label={`Status for ${item.name}`} value={item.status} onChange={e => {
              const status = e.target.value as Participant['status']
              change(item, { status, checkedAt: status === 'Confirmed' ? item.checkedAt : undefined }, `${item.name}: registration ${status.toLowerCase()}.`)
            }}>{['Pending', 'Confirmed', 'Declined'].map(status => <option key={status}>{status}</option>)}</select>
            <button className="dash-text-button" onClick={() => setShowPass(item)}>QR pass<span className="sr-only"> for {item.name}</span></button>
          </div>}
        </td></tr>)}
      </tbody></table></div> : <Empty title="No matching participants" body={checkIn ? 'Confirmed participants appear here.' : 'Change the filters or add a participant.'} />}
    </Panel>
    {showPass && <Dialog title="Participant QR pass" subtitle={`${showPass.name} · ${event.title}`} onClose={() => setShowPass(null)}><p className="text-sm text-[#6b647b]">Only confirmed participants can check in. This code can be used by authorized staff to check in the participant.</p><Pass id={showPass.id} /></Dialog>}
    {adding && <Dialog title="Add participant" subtitle={event.title} onClose={() => setAdding(false)}>
      <form className="dash-form" onSubmit={e => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const name = String(form.get('name')).trim()
        const email = String(form.get('email')).trim()
        if (!name || roster.some(item => item.email.toLowerCase() === email.toLowerCase())) return setError('Enter a name and an email that is not already registered for this event.')
        const participant: Participant = { id: crypto.randomUUID(), event: event.id, name, email, role: form.get('role') as Participant['role'], status: 'Confirmed' }
        update(state => ({ ...state, participants: [...state.participants, participant] }), `${name} added to ${event.title}.`)
        setAdding(false)
      }}>
        <label>Full name<input required name="name" maxLength={100} /></label><label>Email<input required name="email" type="email" /></label>
        <label>Participation<select name="role"><option>Attendee</option><option>Volunteer</option></select></label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <FormFooter cancel={() => setAdding(false)} submit="Add participant" />
      </form>
    </Dialog>}
  </>
}

function Scanner({ onCode }: { onCode: (code: string) => string }) {
  const [camera, setCamera] = useState(false)
  const [message, setMessage] = useState('')
  const accept = (code: string) => { setMessage(onCode(code)); setCamera(false) }
  return <Panel title="QR check-in" subtitle="Scan a participant’s pass or enter the code printed below their QR.">
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap gap-2">
        <button className="dash-button primary" onClick={() => { setMessage(''); setCamera(!camera) }}><Icon name="scan" className="size-4" /> {camera ? 'Stop camera' : 'Scan with camera'}</button>
        <label className="dash-button cursor-pointer"><Icon name="plus" className="size-4" /> Scan QR image<input className="sr-only" type="file" accept={imageTypes.join(',')} onChange={async e => {
          const input = e.currentTarget
          const file = input.files?.[0]
          input.value = ''
          if (!file) return
          if (!imageTypes.includes(file.type) || file.size > 8 * 1024 * 1024) return setMessage('Choose a JPG, PNG, or WebP under 8 MB.')
          try {
            const [image, { default: decode }] = await Promise.all([createImageBitmap(file), import('jsqr')])
            const canvas = document.createElement('canvas')
            const context = canvas.getContext('2d')
            const scale = Math.min(1, 1200 / Math.max(image.width, image.height))
            canvas.width = Math.max(1, Math.round(image.width * scale))
            canvas.height = Math.max(1, Math.round(image.height * scale))
            context?.drawImage(image, 0, 0, canvas.width, canvas.height)
            image.close()
            const frame = context?.getImageData(0, 0, canvas.width, canvas.height)
            const result = frame && decode(frame.data, frame.width, frame.height)
            if (result) accept(result.data)
            else setMessage('No QR code found. Try a clearer image or enter the pass code.')
          } catch { setMessage('The image could not be scanned. Enter the pass code instead.') }
        }} /></label>
      </div>
      {camera && <Camera onCode={accept} onError={error => { setMessage(error); setCamera(false) }} />}
      <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); accept(String(new FormData(e.currentTarget).get('code'))) }}>
        <label className="dash-form min-w-[180px] flex-1">Pass code<input name="code" required placeholder="SCC:…" autoComplete="off" maxLength={100} /></label>
        <button className="dash-button" type="submit">Verify pass</button>
      </form>
      {message && <p className="rounded-xl bg-[#f3edf9] px-4 py-3 text-sm font-bold text-[#562685]" role="status">{message}</p>}
    </div>
  </Panel>
}

function Camera({ onCode, onError }: { onCode: (code: string) => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const callbacks = useRef({ onCode, onError })
  useEffect(() => { callbacks.current = { onCode, onError } }, [onCode, onError])
  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let timer: number | undefined
    async function run() {
      try {
        const { default: decode } = await import('jsqr')
        if (stopped) return
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (stopped || !video.current) { stream.getTracks().forEach(track => track.stop()); return }
        video.current.srcObject = stream
        await video.current.play()
        if (stopped) return
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d', { willReadFrequently: true })
        timer = window.setInterval(() => {
          const frame = video.current
          if (!frame || !context || frame.readyState < 2) return
          canvas.width = Math.min(frame.videoWidth, 700)
          canvas.height = Math.round(canvas.width * frame.videoHeight / frame.videoWidth)
          if (!canvas.width || !canvas.height) return
          context.drawImage(frame, 0, 0, canvas.width, canvas.height)
          const image = context.getImageData(0, 0, canvas.width, canvas.height)
          const result = decode(image.data, image.width, image.height)
          if (result) { window.clearInterval(timer); callbacks.current.onCode(result.data) }
        }, 250)
      } catch {
        if (!stopped) callbacks.current.onError('Camera access is unavailable. Allow permission, upload a QR image, or enter the pass code.')
      }
    }
    void run()
    return () => { stopped = true; window.clearInterval(timer); stream?.getTracks().forEach(track => track.stop()) }
  }, [])
  return <video ref={video} aria-label="Live QR camera preview" muted playsInline className="aspect-video w-full max-w-lg rounded-xl bg-[#211536] object-cover" />
}
