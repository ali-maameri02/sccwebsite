import { useEffect, useRef, useState } from 'react'
import QR from 'qrcode'
import { PreferenceControls, usePreferences } from './preferences'
import { eventApi, eventDates, eventDays, fields, formatDay } from './event'
import type { Access, CheckInResult, EventInfo, Pass, OrganizationLogo, ProgramItem, Speaker, Stats } from './event'
import heroImage from './assets/ai-preneur-hero.png'

type IconName =
  | 'arrow'
  | 'calendar'
  | 'check'
  | 'clock'
  | 'close'
  | 'download'
  | 'location'
  | 'mail'
  | 'menu'
  | 'people'
  | 'qr'
  | 'spark'
  | 'ticket'

const icons: Record<IconName, React.ReactNode> = {
  arrow: <><path d="M5 12h14M14 7l5 5-5 5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  download: <><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14" /></>,
  location: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  people: <><path d="M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.75" /></>,
  qr: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM19 14h2v7h-7v-2M17 17h4" /></>,
  spark: <><path d="m12 3 1.4 4.6L18 9l-4.6 1.4L12 15l-1.4-4.6L6 9l4.6-1.4L12 3Z" /><path d="m19 16 .6 1.9 1.9.6-1.9.6L19 22l-.6-1.9-1.9-.6 1.9-.6L19 16Z" /></>,
  ticket: <><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2V8Z" /><path d="M13 7v2M13 11v2M13 15v2" /></>,
}

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg className={name === 'arrow' ? 'directional-arrow' : undefined} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>
}

function Logo({ dark = false }: { dark?: boolean }) {
  const { t } = usePreferences()
  return <button className={`logo ${dark ? 'logo-dark' : ''}`} onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
    <img className="logo-mark" src={`${import.meta.env.BASE_URL}ai-preneur-logo.jpeg`} alt="" width="36" height="36" />
    <span><strong>AI-PRENEUR</strong><small>{t("NEW ERA / 2026")}</small></span>
  </button>
}

function Modal({ children, onClose, title, wide = false }: { children: React.ReactNode; onClose: () => void; title: string; wide?: boolean }) {
  const { t } = usePreferences()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  function dismiss() {
    dialog.current?.close()
    onClose()
  }
  return <dialog ref={dialog} className={`modal ${wide ? 'modal-wide' : ''}`} aria-label={title}
    onCancel={e => { e.preventDefault(); dismiss() }}
    onClick={e => { if (e.target === e.currentTarget) dismiss() }}>
    <div className="modal-content">
      <button className="modal-close" onClick={dismiss} aria-label={t('Close dialog')}><Icon name="close" /></button>
      {children}
    </div>
  </dialog>
}

const activities = ['Full Event Pass', 'Conference & Exhibition', 'Expert Workshops', 'BankTech AI & Deep Tech Hackathon']
const profiles = ['Student visitor', 'Club delegate', 'Hackathon participant', 'Speaker / guest']
const hackathon = activities[3]

function Registration({ event, initialActivity, onExit, onRegistered }: {
  event: EventInfo; initialActivity: string; onExit: () => void; onRegistered: () => void
}) {
  const { t, language } = usePreferences()
  const [selected, setSelected] = useState([initialActivity])
  const [profile, setProfile] = useState(profiles[0])
  const [club, setClub] = useState('')
  const [pass, setPass] = useState<Pass>()
  const [qr, setQr] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const confirmation = useRef<HTMLHeadingElement>(null)
  const clubRequired = [profiles[1], profiles[2]].includes(profile) || selected.includes(hackathon)

  useEffect(() => {
    if (pass) confirmation.current?.focus()
  }, [pass])

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!selected.length) {
      setError('Choose at least one activity.')
      return
    }
    const values = fields(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      const result = await eventApi<Pass>('registrations/', 'POST', { ...values, consent: values.consent === 'on', activities: selected })
      setPass(result)
      onRegistered()
      try {
        setQr(await QR.toDataURL(result.code, { width: 360, margin: 2 }))
      } catch {
        setError('Could not generate the QR code. Use the pass code below.')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not complete registration.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="flow-page">
    <header className="flow-header"><Logo dark /><div className="flow-actions"><PreferenceControls /><button className="text-button" onClick={onExit}><Icon name="close" />{t('Exit registration')}</button></div></header>
    <main className="registration-shell">
      <div className={`flow-card ${pass ? 'success-card' : ''}`}>
        {!pass && <>
          <h1>{t('Register for AI-PRENEUR')}</h1>
          <p className="registration-deadline"><Icon name="clock" size={17} /> {t('Registration deadline')} · {formatDay(event.registration_deadline, language)}</p>
          {!event.registration_available ? <p role="status">{t('Registration is currently closed.')}</p> : <form className="registration-form" onSubmit={submit}>
            <fieldset>
              <legend>{t('Your details')}</legend>
              <div className="form-row"><label>{t('Full name')}<input required name="name" maxLength={120} autoComplete="name" /></label><label>{t('Email address')}<input required name="email" type="email" autoComplete="email" dir="ltr" /></label></div>
              <div className="form-row"><label>{t('Phone number')}<input required name="phone" type="tel" maxLength={30} autoComplete="tel" dir="ltr" /></label><label>{t('University / Organization')}<input required name="organization" maxLength={160} autoComplete="organization" /></label></div>
              <label>{t('Participation profile')}<select name="profile" value={profile} onChange={e => {
                setProfile(e.target.value)
                if (e.target.value === profiles[2]) setSelected(current => current.includes(hackathon) ? current : [...current, hackathon])
              }}>{profiles.map(value => <option key={value} value={value}>{t(value)}</option>)}</select></label>
              {clubRequired && <label>{t('Computer science club')}<input required name="club" value={club} onChange={e => setClub(e.target.value)} maxLength={120} /></label>}
              <details className="registration-options"><summary>{t('Optional information')}</summary><div className="form-row">
                {!clubRequired && <label>{t('Computer science club')}<input name="club" value={club} onChange={e => setClub(e.target.value)} maxLength={120} /></label>}
                <label>{t('National student ID')}<input name="student_id" maxLength={80} /></label>
              </div></details>
            </fieldset>
            <fieldset>
              <legend>{t('Choose activities')}</legend>
              <div className="registration-activities">{activities.map(activity => <label key={activity}>
                <input type="checkbox" checked={selected.includes(activity)} disabled={profile === profiles[2] && activity === hackathon} onChange={e => {
                  const checked = e.target.checked
                  setSelected(current => checked ? [...current, activity] : current.filter(value => value !== activity))
                  setError('')
                }} />
                {t(activity)}
              </label>)}</div>
            </fieldset>
            <label className="consent"><input required name="consent" type="checkbox" /><span>{t('I agree to receive event updates and accept the participant terms.')}</span></label>
            {error && <p className="registration-error" role="alert">{t(error)}</p>}
            <button className="primary full" type="submit" disabled={busy}>{t(busy ? 'Registering…' : 'Confirm my registration')} <Icon name="arrow" /></button>
          </form>}
        </>}
        {pass && <>
          <div className="success-icon"><Icon name="check" size={30} /></div>
          <h1 tabIndex={-1} ref={confirmation}>{t('Registration confirmed')}</h1>
          <p>{t('Your personal event pass is ready. Keep it on your phone and present it at reception.')}</p>
          <div className="ticket">
            <div className="ticket-info"><div><small>{t('PARTICIPANT')}</small><strong>{pass.name}</strong></div><div><small>{t('EVENT DATES')}</small><strong>{eventDates(event, language)}</strong></div><code dir="ltr">{pass.code}</code></div>
            {qr && <div className="ticket-qr"><img src={qr} alt={t('Scannable event pass')} width={112} height={112} /><small>{t('SCAN AT RECEPTION')}</small></div>}
          </div>
          {error && <p role="status">{t(error)}</p>}
          <div className="success-actions">{qr && <a className="primary" href={qr} download={`AI-PRENEUR-${pass.code}.png`}><Icon name="download" />{t('Save my pass')}</a>}<button className="secondary" onClick={onExit}>{t('Back to event')}</button></div>
          <small className="email-note">{t('Keep your pass code for registration status and check-in.')}</small>
        </>}
      </div>
    </main>
  </div>
}

function CheckIn({ onExit, onCheckedIn }: { onExit: () => void; onCheckedIn: (onSiteRegistration: boolean) => void }) {
  const { t, language } = usePreferences()
  const [mode, setMode] = useState<'choose' | 'registered' | 'walkin' | 'success' | 'duplicate'>('choose')
  const [access, setAccess] = useState(false)
  const [result, setResult] = useState<CheckInResult>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    eventApi<Access>('access/').then(data => setAccess(data.can_manage)).catch(() => setAccess(false))
  }, [])
  async function submit(e: React.FormEvent<HTMLFormElement>, walkIn = false) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    setError('')
    const payload = fields(e.currentTarget)
    const statusOnly = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'status'
    try {
      if (statusOnly) {
        const pass = await eventApi<Pass>('registrations/status/', 'POST', payload)
        setMessage(`${pass.name} · ${t('Registration status')}: ${t(pass.status)}`)
        return
      }
      const response = await eventApi<CheckInResult>(walkIn ? 'walk-in/' : 'check-in/', 'POST', payload)
      setResult(response)
      setMode(response.duplicate ? 'duplicate' : 'success')
      if (!response.duplicate) onCheckedIn(walkIn)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not confirm attendance.')
    } finally {
      setBusy(false)
    }
  }
  const checkedTime = result && new Intl.DateTimeFormat(language, { timeStyle: 'short', timeZone: 'Africa/Algiers' }).format(new Date(result.checked_at))
  return <div className="checkin-page">
    <div className="check-glow" />
    <header className="flow-header"><Logo /><div className="flow-actions"><PreferenceControls /><button className="text-button light" onClick={onExit}><Icon name="close" /> {t("Exit check-in")}</button></div></header>
    <main className="checkin-main">
      {mode === 'choose' && <div className="check-panel">
        <span className="live-pill"><i /> {t("EVENT RECEPTION")}</span><h1>{t("Welcome to AI-PRENEUR.")}</h1><p>{t("Let’s confirm your presence. Choose the option that applies to you.")}</p>
        <button className="check-choice" onClick={() => { setError(''); setMessage(''); setMode('registered') }}><span><Icon name="ticket" size={26} /></span><div><strong>{t("I registered online")}</strong><small>{t("Use your registration ID")}</small></div><Icon name="arrow" /></button>
        <button className="check-choice" onClick={() => { setError(''); setMessage(''); setMode('walkin') }}><span><Icon name="people" size={26} /></span><div><strong>{t("I’m registering on-site")}</strong><small>{t("Quick registration takes under a minute")}</small></div><Icon name="arrow" /></button>
        <small className="secure-note">{t("Secure attendance portal · Opening this page does not record attendance")}</small>
      </div>}
      {mode === 'registered' && <div className="check-panel form-panel">
        <button className="back-link light" onClick={() => setMode('choose')}>{t("Back")}</button>
        <span className="eyebrow">{t("REGISTERED PARTICIPANT")}</span><h2>{t("Find your registration")}</h2>
        <p>{t("Enter the registration code and last name linked to your event pass.")}</p>
        <form onSubmit={submit}><label>{t("Registration code")}<input required name="code" placeholder={t("Code on your event pass")} /></label>
          <label>{t("Last name")}<input required name="last_name" placeholder={t("Your last name")} /></label>
          <button disabled={busy} className="primary full">{t("Find & confirm attendance")} <Icon name="arrow" /></button>
          <button disabled={busy} className="secondary full light-border" value="status">{t("Check registration status")}</button>
        </form>{message && <p role="status">{message}</p>}{error && <p role="alert">{t(error)}</p>}
      </div>}
      {mode === 'walkin' && <div className="check-panel form-panel">
        <button className="back-link light" onClick={() => setMode('choose')}>{t("Back")}</button>
        <span className="eyebrow">{t("QUICK ON-SITE REGISTRATION")}</span><h2>{t("Create your event pass")}</h2>
        {access ? <form onSubmit={e => void submit(e, true)}>
          <label>{t("Full name")}<input required name="name" placeholder={t("Your full name")} /></label>
          <label>{t("Email address")}<input required name="email" type="email" placeholder="you@example.com" /></label>
          <label>{t("University / Organization")}<input required name="organization" placeholder={t("Your institution")} /></label>
          <button disabled={busy} className="primary full">{t("Register & confirm attendance")} <Icon name="arrow" /></button>
        </form> : <p>{t("Visit the reception team for walk-in registration.")} <a href="/control">{t("Event control")}</a></p>}
        {error && <p role="alert">{t(error)}</p>}
      </div>}
      {mode === 'success' && result && <div className="check-panel status-panel"><div className="status-orbit"><Icon name="check" size={44} /></div><span className="eyebrow mint">{t("ATTENDANCE CONFIRMED")}</span><h2>{t("You’re checked in.")}</h2><p>{t("Your attendance has been recorded.")}</p><div className="check-meta"><div><Icon name="calendar" /><span><small>{t("EVENT DAY")}</small><strong>{formatDay(result.day, language)}</strong></span></div><div><Icon name="clock" /><span><small>{t("CHECK-IN TIME")}</small><strong>{checkedTime}</strong></span></div></div><button className="primary full" onClick={onExit}>{t("Explore today’s program")} <Icon name="arrow" /></button></div>}
      {mode === 'duplicate' && result && <div className="check-panel status-panel"><div className="duplicate-icon">!</div><span className="eyebrow amber">{t("ALREADY CHECKED IN")}</span><h2>{t("You’re all set.")}</h2><p>{t("Attendance for this participant was already confirmed for this day.")}</p><div className="duplicate-record"><span>{t("Recorded")}</span><strong>{formatDay(result.day, language)} · {checkedTime}</strong></div><button className="secondary full light-border" onClick={onExit}>{t("Return to event website")}</button></div>}
    </main>
  </div>
}

function Portrait({ profile }: { profile: Speaker }) {
  const [failed, setFailed] = useState(false)
  return profile.photo && !failed
    ? <img className="portrait-image" loading="lazy" src={profile.photo} alt={profile.name} onError={() => setFailed(true)} />
    : <span aria-hidden="true">{profile.initials}</span>
}

function SpeakerMemory({ speakers, sessions, onSelect }: {
  speakers: Speaker[]; sessions: Map<number, ProgramItem>; onSelect: (speaker: Speaker) => void
}) {
  const { t, language } = usePreferences()
  const viewport = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  if (!speakers.length) return <p className="speaker-empty">{t('No speakers have been announced yet.')}</p>

  function move(index: number) {
    const element = viewport.current
    if (element) element.scrollTo({
      top: index * element.clientHeight,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }

  return <div className="memory-stage">
    <div className="speaker-memory">
      <div className="memory-topline"><span><Icon name="people" size={17} /> {t('Speaker directory')}</span><span dir="ltr" role="status">{active + 1} / {speakers.length}</span></div>
      <div className="memory-viewport" ref={viewport} tabIndex={0} role="region" aria-label={t('Speaker directory')}
        onScroll={e => setActive(Math.min(speakers.length - 1, Math.round(e.currentTarget.scrollTop / e.currentTarget.clientHeight)))}>
        {speakers.map(profile => {
          const session = sessions.get(profile.id)
          return <article className="memory-slide" key={profile.id}>
            <div className="memory-portrait"><Portrait profile={profile} /></div>
            <div className="memory-copy">
              {profile.kind && <span className="speaker-kind">{t(profile.kind)}</span>}
              <h3>{profile.name}</h3>
              <p>{[profile.role, profile.org].filter(Boolean).join(' · ')}</p>
              {(session || profile.session || profile.time) && <div className="memory-session">
                <strong>{session?.title || profile.session}</strong>
                <span><Icon name="clock" size={16} />{session ? <>{formatDay(session.day, language)} <bdi>{session.time}–{session.end}</bdi></> : profile.time}</span>
                {session?.room && <span><Icon name="location" size={16} />{session.room}</span>}
              </div>}
              <button className="memory-profile" onClick={() => onSelect(profile)}>{t('View speaker profile')} <Icon name="arrow" size={17} /></button>
            </div>
          </article>
        })}
      </div>
      <div className="memory-footer">
        <div className="memory-contacts" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <i key={index} />)}</div>
        <div className="memory-buttons">
          <button type="button" disabled={active === 0} onClick={() => move(active - 1)} aria-label={t('Previous')}>↑</button>
          <button type="button" disabled={active === speakers.length - 1} onClick={() => move(active + 1)} aria-label={t('Next')}>↓</button>
        </div>
      </div>
    </div>
  </div>
}

function SpeakerLinks({ profile }: { profile: Speaker }) {
  const { t } = usePreferences()
  const links = [
    ['LinkedIn', profile.linkedin], ['Instagram', profile.instagram], ['Facebook', profile.facebook],
    ['GitHub', profile.github], ['X', profile.x], ['Website', profile.website],
  ]
    .filter(([, url]) => url && /^https?:\/\//i.test(url))
  return links.length > 0 && <div className="speaker-social-links">
    {links.map(([label, url]) => <a key={label} href={url} target="_blank" rel="noopener noreferrer">{t(label)}</a>)}
  </div>
}

function ProgramCards({ items, speakers, cover, onSelect }: {
  items: ProgramItem[]; speakers: Map<number, Speaker>; cover?: string; onSelect: (item: ProgramItem) => void
}) {
  const { t, language } = usePreferences()
  const track = useRef<HTMLDivElement>(null)
  function move(direction: number) {
    const element = track.current
    const card = element?.firstElementChild
    if (element && card) element.scrollBy({
      left: (language === 'ar' ? -direction : direction) * (card.getBoundingClientRect().width + (parseFloat(getComputedStyle(element).columnGap) || 0)),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  if (!items.length) return <p className="program-empty">{t("No sessions are scheduled for this day.")}</p>
  return <>
    {items.length > 1 && <div className="program-controls">
      <button onClick={() => move(-1)}>{t("Previous")}</button><button onClick={() => move(1)}>{t("Next")}</button>
    </div>}
    <div className="program-track" ref={track} tabIndex={0} role="region" aria-label={t("Sessions for the selected day")}>
      {items.map(item => {
        const profiles = (item.speakers ?? []).flatMap(id => speakers.get(id) ?? [])
        const hackathonCover = item.type.toLowerCase() === 'hackathon' ? cover : undefined
        return <article className="program-card-slot" key={item.id}>
          <button className="program-card" onClick={() => onSelect(item)}>
            <span className={hackathonCover ? 'program-card-art' : 'program-card-art program-card-portraits'}>
              {hackathonCover ? <img className="portrait-image" loading="lazy" src={hackathonCover} alt="" /> :
                profiles.slice(0, 2).map(profile => <span className="program-card-portrait" key={profile.id}><Portrait profile={profile} /></span>)}
              {!hackathonCover && !profiles.length && <span className="program-card-symbol"><Icon name="spark" size={48} /></span>}
            </span>
            <span className="program-card-body">
              <span className="program-card-meta"><span className="type">{t(item.type)}</span><bdi>{item.time}–{item.end}</bdi></span>
              <strong>{item.title}</strong>
              <span>{profiles.length ? profiles.map(profile => profile.name).join(' · ') : item.speaker}</span>
              <small>{item.room}</small>
            </span>
          </button>
        </article>
      })}
    </div>
  </>
}

function OrganizationCard({ entry }: { entry: OrganizationLogo }) {
  const [failed, setFailed] = useState(false)
  return <div className="organization-card">
    {entry.logo && !failed && <img src={entry.logo} alt="" loading="lazy" onError={() => setFailed(true)} />}
    <span dir="auto">{entry.name}</span>
  </div>
}

function EventOrganizations({ event }: { event: EventInfo }) {
  const { t } = usePreferences()
  const partners = event.partner_logos ?? []
  const clubGroups = [
    { title: 'Guest clubs', entries: event.guest_clubs ?? [] },
    { title: 'Participating clubs', entries: event.participating_clubs ?? [] },
  ].filter(group => group.entries.length > 0)
  return <section className="partners-section" id="organizations" aria-label={t('Event organizations')}>
    {partners.length > 0 && <div className="organization-group">
      <h2>{t('Partners')}</h2>
      <div className="logo-marquee"><div>
        {[false, true].map(duplicate => <div className="logo-marquee-group" key={String(duplicate)} aria-hidden={duplicate || undefined}>
          {partners.map((entry, index) => <OrganizationCard key={index} entry={entry} />)}
        </div>)}
      </div></div>
    </div>}
    {clubGroups.map(({ title, entries }) => <div className="section-shell organization-group" key={title}>
      <h2>{t(title)}</h2>
      <ul className="organization-grid">
        {entries.map((entry, index) => <li key={index}><OrganizationCard entry={entry} /></li>)}
      </ul>
    </div>)}
  </section>
}

export default function App() {
  const { t, language } = usePreferences()
  const [view, setView] = useState<'home' | 'register' | 'checkin'>('home')
  const [day, setDay] = useState(0)
  const [registrationActivity, setRegistrationActivity] = useState(activities[0])
  const [menu, setMenu] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [session, setSession] = useState<ProgramItem | null>(null)
  const [speaker, setSpeaker] = useState<Speaker | null>(null)
  const [event, setEvent] = useState<EventInfo>()
  const [program, setProgram] = useState<ProgramItem[]>([])
  const [speakers, setSpeakers] = useState<Speaker[]>([])
  const [stats, setStats] = useState<Stats>()
  const [loadError, setLoadError] = useState('')
  const [now, setNow] = useState(new Date())
  function refreshStats() {
    eventApi<Stats>('statistics/').then(setStats).catch(() => setStats(undefined))
  }
  useEffect(() => {
    Promise.all([eventApi<EventInfo>('event/'), eventApi<ProgramItem[]>('program/'), eventApi<Speaker[]>('speakers/')])
      .then(([details, agenda, guests]) => { setEvent(details); setProgram(agenda); setSpeakers(guests) })
      .catch(reason => setLoadError(reason.message))
    refreshStats()
    const timer = window.setInterval(() => { refreshStats(); setNow(new Date()) }, 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const days = event ? eventDays(event) : []
  const hasOrganizations = !!(event?.partner_logos?.length || event?.guest_clubs?.length || event?.participating_clubs?.length)
  const registered = stats?.registered
  const attendees = stats?.attendees
  const localDay = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Africa/Algiers' }).format(now)
  const localTime = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'Africa/Algiers' }).format(now)
  const current = program.find(item => item.day === localDay && item.time <= localTime && /^\d\d:\d\d$/.test(item.end) && localTime < item.end)
  const next = program.find(item => item.day > localDay || (item.day === localDay && item.time > localTime))
  const challenge = program.find(item => item.type.toLowerCase() === 'hackathon')
  const speakerSessions = new Map<number, ProgramItem>()
  for (const item of program) {
    for (const id of item.speakers ?? []) {
      if (!speakerSessions.has(id)) speakerSessions.set(id, item)
    }
  }
  const activityByType: Record<string, string> = {
    conference: activities[1], exhibition: activities[1], salon: activities[1],
    workshop: activities[2], hackathon,
  }
  const sessionActivity = session && activityByType[session.type.toLowerCase()]
  const featuredSession = speaker ? speakerSessions.get(speaker.id) : undefined
  const speakerById = new Map(speakers.map(profile => [profile.id, profile]))
  const sessionSpeakers = (session?.speakers ?? []).flatMap(id => speakerById.get(id) ?? [])
  function downloadProgram() {
    const agenda = program.map(item => `${formatDay(item.day, language)} · ${item.time}–${item.end} — ${item.title} — ${item.room}`).join('\n')
    const address = URL.createObjectURL(new Blob([agenda], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = address
    link.download = 'AI-PRENEUR-program.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(address), 1000)
  }
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [view])
  const go = (id: string) => { setMenu(false); document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) }
  function openRegistration(activity = activities[0]) {
    setRegistrationActivity(activity)
    setMenu(false)
    setView('register')
  }
  if (view === 'register' && event) return <Registration event={event} initialActivity={registrationActivity} onExit={() => setView('home')} onRegistered={refreshStats} />
  if (view === 'checkin') return <CheckIn onExit={() => setView('home')} onCheckedIn={refreshStats} />
  return <div className="site">
    {loadError && <p role="alert" className="load-error">{t("Event data unavailable.")} {loadError}</p>}
    <div className="official-bar"><div><span className="official-seal">DZ</span><span><strong>{t("PEOPLE’S DEMOCRATIC REPUBLIC OF ALGERIA")}</strong><small>{t("MINISTRY OF HIGHER EDUCATION AND SCIENTIFIC RESEARCH")}</small></span></div><div className="official-institutions"><span>Université Constantine 2</span><i /> <span>{t("Faculty of NTIC")}</span></div></div>
    <nav className={scrolled ? 'nav scrolled' : 'nav'}>
      <Logo />
      <div id="event-navigation" className={menu ? 'nav-links open' : 'nav-links'}>
        {['Home','About SCC','Program','Hackathon','Guests','Live'].map((x, i) => <button key={x} onClick={() => go(['home','about','program','hackathon','guests','live'][i])}>{t(x)}</button>)}
      </div>
      <div className="nav-actions"><PreferenceControls /><button className="reception-link" onClick={() => setView('checkin')}><Icon name="qr" /> {t("Check in")}</button><button className="nav-register" disabled={!event} onClick={() => openRegistration()}>{t("Register")} <Icon name="arrow" size={17} /></button><button className="menu-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="event-navigation" aria-label={t("Toggle menu")}><Icon name={menu ? 'close' : 'menu'} /></button></div>
    </nav>

    <section className="hero" id="home">
      <img src={heroImage} alt="" className="hero-image" />
      <div className="hero-grid" /><div className="hero-noise" />
      <div className="hero-machine" aria-hidden="true"><div className="machine-frame frame-a" /><div className="machine-frame frame-b" /><div className="glass-blade blade-a" /><div className="glass-blade blade-b" /><div className="glass-blade blade-c" /><div className="data-rail"><i /><i /><i /><i /></div></div>
      <div className="hero-content">
        <div className="hero-copy">
          <span className="hero-kicker"><i /> {t("3RD NATIONAL GATHERING OF COMPUTER SCIENCE CLUBS")}</span>
          <h1 dir="ltr"><span>AI</span>-PRENEUR</h1><h2>{t("Leading the AI revolution in entrepreneurship.")}</h2>
          <p>{t("The era of tech startups, BankTech AI and Deep Tech — where Algeria’s next generation of technical founders gets its start.")}</p>
          <div className="hero-actions"><button className="primary" disabled={!event} onClick={() => openRegistration()}>{t("Register now")} <Icon name="arrow" /></button><button className="ghost" onClick={() => go('program')}>{t("Explore the event")} <span>↓</span></button></div>
        </div>
        <div className="hero-details">
          <div><Icon name="calendar" /><span><small>{t("FOUR PROGRAM DAYS")}</small><strong><bdi>{event ? eventDates(event, language) : '—'}</bdi></strong></span></div>
          <div><Icon name="location" /><span><small>{t("CONSTANTINE, ALGERIA")}</small><strong>{event?.venue ?? 'Université Constantine 2'}</strong></span></div>
        </div>
      </div>
      <div className="edition-stamp"><span>03</span><small>{t("EDITION")}<br />2026</small></div>
    </section>

    <section className="stats-section">
      <div className="section-shell">
        <div className="stats-intro"><span className="eyebrow violet">{t("THE COMMUNITY IS GROWING")}</span><h2>{t("One event. Real momentum.")}</h2><p>{t("Live participation from across Algeria’s universities and technology clubs.")}</p></div>
        <div className="stats-main">
          <div className="stat-card violet-card"><span className="stat-icon"><Icon name="ticket" /></span><small>{t("REGISTERED PARTICIPANTS")}</small><strong>{registered?.toLocaleString(language) ?? '—'}</strong><span className="trend">{t("Confirmed registrations")}</span><div className="stat-orb" /></div>
          <div className="stat-card dark-card"><span className="stat-icon"><Icon name="people" /></span><small>{t("VERIFIED ATTENDEES")}</small><strong>{attendees?.toLocaleString(language) ?? '—'}</strong><span className="trend">{registered ? `${Math.round((stats?.confirmed_attendees ?? 0) / registered * 100)}% ${t('attendance rate')}` : t('Attendance rate pending')}</span><div className="stat-orb" /></div>
        </div>
        <div className="day-progress">
          {days.map((date, i) => {
            const count = stats?.by_day.find(row => row.day === date)?.total ?? 0
            return <div key={date}><span><b>{t("DAY")} {String(i + 2).padStart(2, '0')}</b><small>{formatDay(date, language)}</small></span><strong>{stats ? count : '—'} <small>{t("checked in")}</small></strong><em style={{ '--p': `${registered ? Math.min(100, count / registered * 100) : 0}%` } as React.CSSProperties} /></div>
          })}
        </div>
      </div>
    </section>

    <section className="about-section" id="about">
      <div className="section-shell about-grid">
        <div className="about-visual">
          <div className="scc-identity">
            <div className="scc-orbit" aria-hidden="true" />
            <img src={`${import.meta.env.BASE_URL}scc-mark.webp`} alt={t("Official Start Coding Club logo")} width="1081" height="981" loading="lazy" />
          </div>
          <div className="floating-tag"><Icon name="spark" /><span><b>{t("EST. AT UC2")}</b><small>{t("Faculty of NTIC")}</small></span></div>
        </div>
        <div className="about-copy"><span className="eyebrow violet">{t("MEET THE ORGANIZER")}</span><h2>{t("We code. We connect. We create.")}</h2><p className="lead">{t("Start Coding Club is a student-led community turning curiosity into capability at Université Constantine 2.")}</p><p>{t("For this third national gathering, SCC brings computer science clubs, founders, researchers and industry leaders together around one shared conviction: technology matters most when it becomes impact.")}</p>
          <div className="mission-points"><div><b>01</b><span><strong>{t("Learn by building")}</strong><small>{t("Practical skills beyond the classroom.")}</small></span></div><div><b>02</b><span><strong>{t("Connect the ecosystem")}</strong><small>{t("Students, experts and ambitious founders.")}</small></span></div></div>

        </div>
      </div>
    </section>

    <section className="program-section" id="program">
      <div className="section-shell">
        <div className="section-heading split"><div><span className="eyebrow lavender">{t("FOUR DAYS OF POSSIBILITY")}</span><h2>{t("The official program.")}</h2></div><p>{t("Conferences to expand your thinking. Workshops to sharpen your skills. A 48-hour national stage to test your boldest ideas.")}</p></div>
        <div className="day-tabs">{days.map((date, i) => <button key={date} className={day === i ? 'active' : ''} aria-pressed={day === i} onClick={() => setDay(i)}>{formatDay(date, language)}</button>)}</div>
        {event && <ProgramCards key={day} items={program.filter(item => item.day === days[day])} speakers={speakerById} cover={event.hackathon_cover} onSelect={setSession} />}
        <div className="program-note"><Icon name="spark" /><span><strong>{t("Delegation reception:")}</strong> {t("12 December, 14:00—17:00 at the Central Restaurant, Université Constantine 2.")}</span><button disabled={!event} onClick={() => openRegistration()}>{t("Reserve your place")}</button></div>
      </div>
    </section>

    <section className="hackathon-section" id="hackathon">
      <div className="hack-grid" aria-hidden="true" />
      <div className="hack-code" aria-hidden="true"><span>MODEL.TRAIN()</span><span>DEPLOY / VALIDATE / ITERATE</span><span>BANKTECH_PROTOCOL_026</span></div>
      <div className="section-shell hackathon-layout">
        <div className="hackathon-copy">
          <span className="eyebrow mint"><i /> {t("THE 48-HOUR BUILD")}</span>
          <div className="hackathon-number">48<span>H</span></div>
          <h2>{t("BankTech AI & Deep Tech Hackathon")}</h2>
          <p>{t("Two builders per club. One high-stakes challenge. Forty-eight hours to turn a real banking problem into a working, defensible prototype.")}</p>
          <div className="hackathon-actions"><button className="primary" disabled={!event} onClick={() => openRegistration(hackathon)}>{t("Enter the arena")} <Icon name="arrow" /></button><button className="hack-rules" disabled={!challenge} onClick={() => setSession(challenge ?? null)}>{t("Challenge details")}</button></div>
        </div>
        <div className="arena-stage">
          <div className="arena-topline"><span>{t("LIVE BUILD ARENA")}</span><strong>{challenge && `${formatDay(challenge.day, language)} · ${challenge.time}`}</strong></div>
          <div className="arena-visual">
            {event?.hackathon_cover && <img className="arena-cover" src={event.hackathon_cover} alt={t("Hackathon cover")} loading="lazy" />}
            <div className="arena-animation" aria-hidden="true">
              <div className="arena-tower"><i /><i /><i /><i /></div>
              <div className="arena-beam" />
            </div>
            <span className="arena-label label-1">{t("01 / DISCOVER")}</span><span className="arena-label label-2">{t("02 / PROTOTYPE")}</span><span className="arena-label label-3">{t("03 / DEFEND")}</span>
          </div>
          <div className="arena-specs"><div><small>{t("TEAM FORMAT")}</small><strong>{t("02 builders / club")}</strong></div><div><small>{t("VENUE")}</small><strong>{challenge?.room ?? t('NTIC Library Hall')}</strong></div><div><small>{t("REQUIRED")}</small><strong>{t("Laptop + student ID")}</strong></div></div>
        </div>
      </div>
      <div className="hackathon-perks section-shell"><span><b>20</b> {t("National clubs")}</span><span><b>48h</b> {t("Continuous sprint")}</span><span><b>01</b> {t("Winning solution")}</span><span><b>∞</b> {t("Founder energy")}</span></div>
    </section>

    <section className="live-section" id="live">
      <div className="section-shell"><div className="live-heading"><div><span className="eyebrow mint"><i /> {t("LIVE FROM AI-PRENEUR")}</span><h2>{t("Happening now.")}</h2></div><span className="updated"><Icon name="clock" /> {t("Updated just now")}</span></div>
        <div className="live-grid">
          <div className="now-card"><div className="now-top"><span className="status ongoing"><i /> {t(current ? 'NOW ONGOING' : 'EVENT PROGRAM')}</span><span>{current && `${current.time}—${current.end}`}</span></div><div className="now-content">
            <h3>{current?.title ?? t('No session in progress')}</h3><p>{current?.desc ?? t('See the official program for upcoming sessions.')}</p>
            {current && <div className="live-meta"><span><small>{t("SPEAKER")}</small><strong>{current.speaker}</strong></span><span><small>{t("LOCATION")}</small><strong>{current.room}</strong></span></div>}
          </div><div className="live-geometry"><i /><i /><i /><i /></div></div>
          <div className="next-card"><span className="status upcoming">{t("UP NEXT")} {next && `· ${next.time}`}</span><h3>{next?.title ?? t('No upcoming session')}</h3>{next && <><p>{next.desc}</p><span className="next-location"><Icon name="location" /> {next.room}</span><button onClick={() => setSession(next)}>{t("View activity")} <Icon name="arrow" /></button></>}</div>
        </div>
      </div>
    </section>

    <section className="guests-section" id="guests">
      <div className="section-shell">
        <div className="section-heading"><h2>{t('Meet the speakers')}</h2><p>{t('Scroll inside the card to browse speakers. Select a profile for session details.')}</p></div>
        <SpeakerMemory speakers={speakers} sessions={speakerSessions} onSelect={setSpeaker} />
      </div>
    </section>

    {event && hasOrganizations && <EventOrganizations event={event} />}

    <section className="cta-section"><div className="cta-architecture"><i /><i /><i /><i /><i /></div><span className="eyebrow lavender">{event ? eventDates(event, language) : '—'} · {t("CONSTANTINE")}</span><h2>{t("Your next big idea starts here.")}</h2><p>{t("Four days. One ambitious national community. A new era waiting to be built.")}</p><button className="primary light-button" disabled={!event} onClick={() => openRegistration()}>{t("Register for AI-PRENEUR")} <Icon name="arrow" /></button><button className="checkin-shortcut" onClick={() => setView('checkin')}><Icon name="qr" /> {t("Already at the venue? Check in here")}</button></section>

    <footer><div className="footer-main"><div className="footer-brand"><Logo /><p>{t("Leading the AI revolution in entrepreneurship — Tech Startups, BankTech AI and Deep Tech.")}</p><span><Icon name="calendar" size={17} />{event ? eventDates(event, language) : '—'}</span><span><Icon name="location" size={17} />{event?.venue ?? 'Université Constantine 2 — Abdelhamid Mehri'}</span></div><div><strong>{t("EXPLORE")}</strong>{['Home','About SCC','Program','Hackathon','Live Activities', ...(hasOrganizations ? ['Event organizations'] : [])].map((x, i) => <button key={x} onClick={() => go(['home','about','program','hackathon','live','organizations'][i])}>{t(x)}</button>)}</div><div><strong>{t("PARTICIPATE")}</strong><button disabled={!event} onClick={() => openRegistration()}>{t("Register")}</button><button onClick={() => setView('checkin')}>{t("Reception check-in")}</button><button disabled={!program.length} onClick={downloadProgram}>{t("Download program")}</button><a href="/control">{t("Staff control")}</a></div><div><strong>{t("STAY CONNECTED")}</strong><a href="mailto:dascs.uc2@univ-constantine2.dz">dascs.uc2@univ-constantine2.dz</a></div></div><div className="footer-bottom"><span>{t("© 2026 Start Coding Club. All rights reserved.")}</span><span>{t("Under the Ministry of Higher Education & Scientific Research")}</span></div></footer>

    {session && <Modal title={session.title} onClose={() => setSession(null)}><span className={`type type-${session.type.toLowerCase()}`}>{t(session.type)}</span><h2>{session.title}</h2><p className="modal-lead">{session.desc}</p><div className="modal-details"><div><Icon name="clock" /><span><small>{t("TIME")}</small><strong>{session.time}—{session.end}</strong></span></div><div><Icon name="location" /><span><small>{t("LOCATION")}</small><strong>{session.room}</strong></span></div><div><Icon name="people" /><span><small>{t("HOST / SPEAKER")}</small><strong>{sessionSpeakers.map(profile => profile.name).join(' · ') || session.speaker}</strong></span></div></div>{sessionSpeakers.length > 0 && <div className="session-speakers">{sessionSpeakers.map(profile =>
      <div key={profile.id}><span className="session-avatar"><Portrait profile={profile} /></span><div><strong>{profile.name}</strong><SpeakerLinks profile={profile} /></div></div>
    )}</div>}<button className="primary full" disabled={!event} onClick={() => { setSession(null); openRegistration(sessionActivity || undefined) }}>{t(sessionActivity ? 'Register for this activity' : 'Register for AI-PRENEUR')} <Icon name="arrow" /></button></Modal>}
    {speaker && <Modal title={speaker.name} onClose={() => setSpeaker(null)} wide><div className="profile-modal"><div className="profile-avatar"><Portrait profile={speaker} /></div><div><span className="speaker-kind">{t(speaker.kind)}</span><h2>{speaker.name}</h2><p className="profile-role">{speaker.role} · {speaker.org}</p><p className="modal-lead">{speaker.bio}</p><SpeakerLinks profile={speaker} />{(featuredSession || speaker.session || speaker.time) && <div className="profile-session"><small>{t("FEATURED SESSION")}</small><strong>{featuredSession?.title || speaker.session}</strong><span><Icon name="calendar" size={17} /> {featuredSession ? <>{formatDay(featuredSession.day, language)} <bdi>{featuredSession.time}–{featuredSession.end}</bdi></> : speaker.time}</span>{featuredSession?.room && <span><Icon name="location" size={17} /> {featuredSession.room}</span>}</div>}<button className="primary" onClick={() => {
      setSpeaker(null)
      if (featuredSession) {
        setDay(Math.max(0, days.indexOf(featuredSession.day)))
        setSession(featuredSession)
      } else {
        go('program')
      }
    }}>{t("View in program")} <Icon name="arrow" /></button></div></div></Modal>}
  </div>
}
