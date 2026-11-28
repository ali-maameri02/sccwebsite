import { useState } from 'react'
import { Link, NavLink, useParams, useSearchParams } from 'react-router'
import { canRegister, eventDate, events as sampleEvents, isUpcoming, listEvents } from './club'
import { Dialog } from './DashboardUI'
import type { ClubEvent } from './club'
import { Icon } from './Icon'
import { Pass } from './Pass'
import { useWorkspace } from './workspace'
import type { Participant } from './workspace'

export function EventCard({ event }: { event: ClubEvent }) {
  return (
    <article className="overflow-hidden rounded-3xl border border-black/10 bg-white">
      <Link to={`/events/${event.id}`} className="group block h-full text-left">
        <div className={`event-card ${event.color} isolate flex min-h-40 items-start justify-between gap-4 rounded-none p-5 text-white sm:p-6`}>
          <div className="event-art -z-10" />
          <span className="rounded-full bg-[#160c24]/65 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider">{event.type}</span>
          <time dateTime={event.date} className="text-right">
            <b className="block text-5xl leading-none">{event.date.slice(-2)}</b>
            <span className="text-xs font-bold uppercase tracking-widest text-white/90">{eventDate(event, { month: 'short', year: 'numeric' })}</span>
          </time>
        </div>
        <div className="p-6 sm:p-7">
          <h3 className="text-2xl font-extrabold tracking-tight">{event.title}</h3>
          <p className="mt-3 flex items-center gap-2 text-sm text-black/65"><Icon name="map" className="size-4 shrink-0 text-[color:var(--site-accent)]" />{event.place}</p>
          <span className="mt-6 flex items-center gap-2 text-sm font-bold text-[color:var(--site-accent)]">{event.status === 'Published' && isUpcoming(event) ? 'View event' : 'View recap'} <Icon name="arrow" className="size-4 transition group-hover:translate-x-1" /></span>
        </div>
      </Link>
    </article>
  )
}

export function EventDirectory({ archive = false }: { archive?: boolean }) {
  const { data: { events } } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const type = params.get('type') ?? ''
  const all = listEvents(!archive, events)
  const visible = all.filter(event => (!type || type === event.type) && `${event.title} ${event.place}`.toLowerCase().includes(query.trim().toLowerCase()))
  function updateFilter(name: string, value: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      if (value) next.set(name, value)
      else next.delete(name)
      return next
    }, { replace: true })
  }

  return (
    <>
      <div className="page-banner">
        <div className="page-container">
          <span className="eyebrow">SCC / EVENTS & ACTIVITIES</span>
          <h1>{archive ? 'Event archive' : 'Upcoming events'}</h1>
          <p>{archive ? 'Look back at past workshops, competitions, and campus meetups.' : 'Find your next workshop, build night, or campus meetup.'}</p>
        </div>
      </div>
      <div className="page-container pb-22 pt-9">
        <nav className="segmented w-fit" aria-label="Event listings">
          <NavLink end to="/events">Upcoming</NavLink>
          <NavLink to="/events/archive">Archive</NavLink>
        </nav>
        <div className="mt-8 grid gap-4 rounded-2xl border border-black/8 bg-white p-4 sm:grid-cols-[1fr_230px] sm:p-5">
          <label className="field-label">Search events
            <span className="relative block">
              <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-black/55" />
              <input className="pl-11" type="search" placeholder="Event name or venue" value={query} onChange={e => updateFilter('q', e.target.value)} />
            </span>
          </label>
          <label className="field-label">Event type
            <select value={type} onChange={e => updateFilter('type', e.target.value)}>
              <option value="">All event types</option>
              {[...new Set(all.map(event => event.type))].map(item => <option key={item}>{item}</option>)}
            </select>
          </label>
        </div>
        <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-2 text-sm text-black/65">
          <p role="status">{visible.length} {visible.length === 1 ? 'event' : 'events'}</p>
          <span>Sample events and dates</span>
        </div>
        {visible.length ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{visible.map(event => <EventCard key={event.id} event={event} />)}</div>
        ) : (
          <div className="workspace-card text-center">
            <h2 className="text-xl font-extrabold">{all.length ? 'No matching events' : 'No events to show'}</h2>
            <p className="mt-2 text-sm text-black/65">{all.length ? 'Try a different search or clear your filters.' : 'Check back later for updates.'}</p>
            {(query || type) && <button type="button" onClick={() => setParams({})} className="pill-button secondary mt-5">Clear filters</button>}
          </div>
        )}
      </div>
    </>
  )
}

export function EventDetails() {
  const { id } = useParams()
  const [selectedPhoto, setSelectedPhoto] = useState<number | null>(null)
  const { data: { departments, events } } = useWorkspace()
  const event = events.find(item => item.id === id && item.status !== 'Draft')
  if (!event) return <NotFound />
  const photos = event.photos ?? []
  const photo = selectedPhoto === null ? undefined : photos[selectedPhoto]

  const upcoming = event.status === 'Published' && isUpcoming(event)
  const host = departments.find(item => item.slug === event.department)

  return (
    <>
      <div className={`page-banner ${event.color} relative isolate overflow-hidden`}>
        <div className="event-art -z-10" />
        <div className="page-container">
          <Link to={upcoming ? '/events' : '/events/archive'} className="back-link text-white"><Icon name="arrow" className="size-4 rotate-180" /> {upcoming ? 'Upcoming events' : 'Event archive'}</Link>
          <div className="mt-8 flex flex-wrap items-center gap-2">
            <span className="stamp bg-white/18 text-white">{event.type}</span>
            <span className="stamp bg-black/30 text-white">{upcoming ? 'Upcoming' : 'Past event'}</span>
          </div>
          <h1>{event.title}</h1>
          <p><time dateTime={event.date}>{eventDate(event)}</time> · {event.place}</p>
        </div>
      </div>
      <div className="page-container grid gap-8 py-12 lg:grid-cols-[1fr_340px] lg:py-16">
        <article className="pt-2">
          <span className="eyebrow">EVENT {upcoming ? 'DETAILS' : 'RECAP'}</span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight">{upcoming ? 'What to expect' : 'What happened'}</h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-black/65">{event.description}</p>
          {sampleEvents.some(sample => sample.id === event.id) && <p className="mt-7 text-sm text-black/60">This is a sample event. Dates and details are for demonstration.</p>}
          {event.details && <div className="mt-7">
            <h3 className="text-xl font-extrabold">More details</h3>
            <p className="mt-3 max-w-xl whitespace-pre-wrap leading-relaxed text-black/65">{event.details}</p>
          </div>}
          {photos.length > 0 && <div className="mt-8">
            <h2 className="mb-4 text-xl font-extrabold">Event gallery</h2>
            <div className="grid gap-3 sm:grid-cols-2">{photos.map((image, index) => <button key={image.src} type="button" onClick={() => setSelectedPhoto(index)} className="overflow-hidden rounded-xl text-left">
              <img src={image.src} alt={image.alt} loading="lazy" className="aspect-video w-full object-cover" />
            </button>)}</div>
          </div>}
          {photo && <Dialog title="Event gallery" onClose={() => setSelectedPhoto(null)}>
            <figure><img src={photo.src} alt={photo.alt} className="mx-auto max-h-[65vh] max-w-full object-contain" /><figcaption className="mt-2 text-sm">{photo.alt}</figcaption></figure>
            {photos.length > 1 && <div className="mt-4 flex justify-between gap-2">
              <button className="dash-button" onClick={() => setSelectedPhoto(index => ((index ?? 0) + photos.length - 1) % photos.length)}>Previous photo</button>
              <button className="dash-button" onClick={() => setSelectedPhoto(index => ((index ?? 0) + 1) % photos.length)}>Next photo</button>
            </div>}
          </Dialog>}
        </article>
        <aside className="workspace-card">
          <h2 className="text-xl font-extrabold">Event information</h2>
          <dl className="mt-5 divide-y divide-black/8 text-sm">
            <div className="flex justify-between gap-4 py-3"><dt>Location</dt><dd className="text-right font-bold">{event.place}</dd></div>
            <div className="flex justify-between gap-4 py-3"><dt>Time</dt><dd className="text-right font-bold">{event.time}</dd></div>
            {host && <div className="flex justify-between gap-4 py-3"><dt>Hosted by</dt><dd><Link className="font-bold text-[color:var(--site-accent)] hover:underline" to={`/departments/${host.slug}`}>{host.name}</Link></dd></div>}
          </dl>
          {event.website && /^https?:\/\//i.test(event.website) && <a href={event.website} target="_blank" rel="noopener noreferrer" className="back-link mt-3">Official event website <Icon name="arrow" className="size-4" /></a>}
          {canRegister(event) ? <Link to={`/events/${event.id}/register`} className="pill-button mt-5 w-full">Register for this event <Icon name="arrow" className="size-4" /></Link> : <p className="mt-5 rounded-xl bg-[#f3eef8] p-4 text-sm">Registration is closed.</p>}
        </aside>
      </div>
    </>
  )
}

export function DepartmentDetails() {
  const { slug } = useParams()
  const { data: { departments } } = useWorkspace()
  const department = departments.find(item => item.slug === slug)
  if (!department) return <NotFound />
  const application = `/join?department=${department.slug}`

  return (
    <>
      <div className="page-banner relative isolate overflow-hidden">
        {department.cover && <img src={department.cover} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-35" />}
        <div className="page-container">
          <Link to="/#departments" className="back-link mb-8 text-white"><Icon name="arrow" className="size-4 rotate-180" /> All departments</Link>
          <p><span className="eyebrow">DEPARTMENT {department.id} / {department.tag}</span></p>
          <h1>{department.name}{slug === 'er' ? ' (ER)' : ' department'}</h1>
          <p>{department.description}</p>
          <Link to={application} className="pill-button inverse mt-7">Apply to this department <Icon name="arrow" className="size-4" /></Link>
        </div>
      </div>
      <div className="page-container py-14">
        <span className="eyebrow">FIND YOUR PLACE</span>
        <h2 className="mb-7 mt-2 text-3xl font-extrabold tracking-tight">{department.tracks.length ? 'Sub-departments' : 'What ER does'}</h2>
        {department.tracks.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {department.tracks.map((track, index) => (
              <article key={track.name} className="workspace-card">
                <span className="eyebrow">0{index + 1}</span>
                <h3 className="mt-3 text-xl font-extrabold">{track.name}</h3>
                <p className="my-3 text-sm leading-6 text-black/65">{track.description}</p>
                <Link to={`${application}&track=${encodeURIComponent(track.name)}`} className="inline-flex items-center gap-2 text-sm font-bold text-[color:var(--site-accent)] hover:underline">Apply for {track.name} <Icon name="arrow" className="size-4" /></Link>
              </article>
            ))}
          </div>
        ) : <p className="max-w-xl text-base leading-7 text-black/65">Work with campus organizations and external partners to find collaboration opportunities, coordinate outreach, and represent SCC at joint events.</p>}
      </div>
    </>
  )
}

export function Registration({ eventRegistration = false }: { eventRegistration?: boolean }) {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { data: { events } } = useWorkspace()
  const event = events.find(item => item.id === id && item.status !== 'Draft')
  if (eventRegistration && !event) return <NotFound />
  if (event && !canRegister(event)) return <EventDetails />
  return <RegistrationForm key={`${id ?? 'join'}:${params.toString()}`} event={event} initialDepartment={params.get('department')} initialTrack={params.get('track')} />
}

function RegistrationForm({ event, initialDepartment, initialTrack }: { event?: ClubEvent; initialDepartment: string | null; initialTrack: string | null }) {
  const { data, submitApplication, submitRegistration } = useWorkspace()
  const { departments } = data
  const [department, setDepartment] = useState<string>(() => departments.find(item => item.slug === initialDepartment)?.slug ?? '')
  const [track, setTrack] = useState(initialTrack ?? '')
  const [complete, setComplete] = useState<string | null>(null)
  const [error, setError] = useState('')
  const selected = departments.find(item => item.slug === department)
  const back = event ? `/events/${event.id}` : '/#departments'

  return (
    <div className="page-container grid items-start gap-8 py-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-14 lg:py-20">
      <div className="hero-cover rounded-3xl p-7 text-white sm:p-10 lg:sticky lg:top-27">
        <Link to={back} className="back-link text-white"><Icon name="arrow" className="size-4 rotate-180" /> {event ? 'Event details' : 'Explore departments'}</Link>
        <span className="mt-12 block text-xs font-bold uppercase tracking-widest text-[#f3aafb]">{event ? 'Event registration' : 'Club membership'}</span>
        <h1 className="mt-3 text-4xl font-extrabold leading-none tracking-[-.06em] sm:text-5xl">{event ? `Register for ${event.title}` : 'Join Start Coding Club'}</h1>
        <p className="mt-5 text-base leading-6 text-white/75">{event ? `${eventDate(event)} · ${event.place}` : 'Pick a department and tell us what you’d like to work on.'}</p>
        <div className="mt-8 border-t border-white/20 pt-5 text-sm leading-6 text-white/75"><b className="block text-white">Live registration</b>Your submission is securely saved and can be reviewed by the club team.</div>
      </div>
      {complete ? (
        <div className="workspace-card p-8" role="status">
          <span className="grid size-12 place-items-center rounded-2xl bg-[#eee5fb] text-[color:var(--site-accent)]"><Icon name="check" /></span>
          <h2 className="mt-5 text-3xl font-extrabold tracking-tight">{event ? 'Registration submitted' : 'Application submitted'}</h2>
          <p className="mt-3 text-black/65">{event ? 'Your pass can be checked in once the event project owner confirms the registration .' : 'Your application is ready to review in the member portal.'}</p>
          {event && <Pass id={complete} />}
          <Link to={back} className="pill-button mt-6">{event ? 'Back to event' : 'Back to departments'} <Icon name="arrow" className="size-4" /></Link>
        </div>
      ) : (
        <form className="workspace-card p-6 sm:p-8" onSubmit={async e => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          const value = (key: string) => String(form.get(key) ?? '').trim()
          const name = value('name')
          const email = value('email')
          if (!name || (!event && (!selected || !value('program')))) return setError('Complete all required fields.')
          try {
            if (event) {
              const role: Participant['role'] = value('participation') === 'Volunteer' ? 'Volunteer' : 'Attendee'
              const record = await submitRegistration({ event: event.id, name, email, role })
              setComplete(record.id)
            } else {
              const record = await submitApplication({ name, email, phone: value('phone'), department, track: value('track'), program: value('program'), note: value('motivation') })
              setComplete(record.id)
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to submit. Try again.')
          }
        }}>
          <h2 className="text-2xl font-extrabold tracking-tight">{event ? 'Participant details' : 'Membership application'}</h2>
          <p className="mb-7 mt-2 text-sm text-black/60">Fields marked * are required.</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="field-label">Full name *<input required name="name" maxLength={100} placeholder="Alex Student" /></label>
            <label className="field-label">Email address *<input required name="email" type="email" placeholder="alex@example.com" /></label>
            {event ? (
              <label className="field-label sm:col-span-2">I’d like to *<select name="participation" required defaultValue=""><option value="" disabled>Select how you’ll participate</option><option value="Attendee">Attend the event</option><option value="Volunteer">Help organize the event</option></select></label>
            ) : (
              <>
                <label className="field-label sm:col-span-2">Phone number *<input required name="phone" type="tel" autoComplete="tel" maxLength={24} /></label>
                <label className="field-label sm:col-span-2">University and program *<input required name="program" maxLength={140} placeholder="University, program, year" /></label>
                <label className="field-label">Department *<select name="department" required value={department} onChange={e => { setDepartment(e.target.value); setTrack('') }}><option value="" disabled>Select a department</option>{departments.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
                {selected && selected.tracks.length > 0 && <label className="field-label">Sub-department *<select required name="track" value={selected.tracks.some(item => item.name === track) ? track : ''} onChange={e => setTrack(e.target.value)}><option value="" disabled>Select a sub-department</option>{selected.tracks.map(item => <option key={item.name}>{item.name}</option>)}</select></label>}
                <label className="field-label sm:col-span-2">What would you like to learn or build? <span className="font-medium normal-case tracking-normal">(optional)</span><textarea name="motivation" rows={4} maxLength={600} placeholder="Tell us a little about your interests." /></label>
              </>
            )}
          </div>
          {error && <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p>}
          <button type="submit" className="pill-button mt-8 w-full sm:w-auto">{event ? 'Submit registration' : 'Submit application'} <Icon name="arrow" className="size-4" /></button>
        </form>
      )}
    </div>
  )
}

export function NotFound() {
  return <div className="page-container py-20"><span className="eyebrow">404</span><h1 className="mt-3 text-4xl font-extrabold tracking-tight">Page not found</h1><p className="mt-4 text-black/65">This page may have moved or the link may be incorrect.</p><Link to="/" className="pill-button mt-6">Return home <Icon name="arrow" className="size-4" /></Link></div>
}
