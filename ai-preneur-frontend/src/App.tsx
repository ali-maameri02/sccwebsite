import { useEffect, useRef, useState } from 'react'
import { useEventResource } from './hooks/useEventResource'
import { activities, hackathon, RegistrationAttempt } from './registration'
import { RegistrationFlow } from './components/registration/RegistrationFlow'
import './registration-reliability.css'
import { PreferenceControls, usePreferences } from './preferences'
import { eventApi, eventDays, fields, formatDay } from './event'
import type { Access, CheckInResult, EventInfo, Pass, ProgramItem, Speaker, Stats } from './event'
import { Icon } from './components/Icon'
import { EventHeader } from './components/EventHeader'
import { EventHero } from './components/EventHero'
import { EventAtGlance } from './components/EventAtGlance'
import { AboutSCC } from './components/AboutSCC'
import { EventProgram } from './components/EventProgram'
import { HackathonSection } from './components/HackathonSection'
import { EventDashboard } from './components/EventDashboard'
import { SpeakerPortrait, SpeakersSection } from './components/SpeakersSection'
import { PartnersSection } from './components/PartnersSection'
import { FinalCTA } from './components/FinalCTA'
import { EventFooter } from './components/EventFooter'
import './components/speaker-profile-modal.css'
import type { StatisticsState } from './components/eventDashboardData'
import { programEndKind } from './components/programSchedule'
import './landing.css'

function Logo({ dark = false }: { dark?: boolean }) {
  const { t } = usePreferences()
  return <button className={`logo ${dark ? 'logo-dark' : ''}`} onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
    <img className="logo-mark" src={`${import.meta.env.BASE_URL}ai-preneur-logo.jpeg`} alt="" width="36" height="36" />
    <span><strong>AI-PRENEUR</strong><small>{t("NEW ERA / 2026")}</small></span>
  </button>
}

function Modal({ children, onClose, title, wide = false, className = '' }: { children: React.ReactNode; onClose: () => void; title: string; wide?: boolean; className?: string }) {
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
  return <dialog ref={dialog} className={`modal ${wide ? 'modal-wide' : ''} ${className}`} aria-label={title}
    onCancel={e => { e.preventDefault(); dismiss() }}
    onClick={e => { if (e.target === e.currentTarget) dismiss() }}>
    <div className="modal-content">
      <button className="modal-close" onClick={dismiss} aria-label={t('Close dialog')}><Icon name="close" /></button>
      {children}
    </div>
  </dialog>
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

export default function App() {
  const { t, language } = usePreferences()
  const [view, setView] = useState<'home' | 'register' | 'checkin'>('home')
  const [day, setDay] = useState(0)
  const [registrationActivity, setRegistrationActivity] = useState(activities[0])
  const [session, setSession] = useState<ProgramItem | null>(null)
  const [speaker, setSpeaker] = useState<Speaker | null>(null)
  const eventResource = useEventResource<EventInfo>('event/')
  const programResource = useEventResource<ProgramItem[]>('program/')
  const speakersResource = useEventResource<Speaker[]>('speakers/')
  const event = eventResource.data
  const program = programResource.data ?? []
  const speakers = speakersResource.data ?? []
  const registrationAttempt = useRef(new RegistrationAttempt())
  const [statistics, setStatistics] = useState<StatisticsState>({ status: 'loading' })
  const loadError = eventResource.status === 'error' ? eventResource.error?.message || 'Event data unavailable.' : ''
  const [now, setNow] = useState(new Date())
  function refreshStats() {
    setStatistics(previous => previous.status === 'error' ? { status: 'loading' } : previous)
    eventApi<Stats>('statistics/').then(data => setStatistics({ status: 'ready', data, updatedAt: new Date() })).catch(() => setStatistics({ status: 'error' }))
  }
  useEffect(() => {
    refreshStats()
    const timer = window.setInterval(() => { refreshStats(); setNow(new Date()) }, 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const days = event ? eventDays(event) : []
  const hasOrganizations = !!(event?.partner_logos?.length || event?.guest_clubs?.length || event?.participating_clubs?.length)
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
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [view])
  const go = (id: string) => { document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) }
  function openRegistration(activity = activities[0]) {
    setRegistrationActivity(activity)
    setView('register')
  }
  if (view === 'register' && event) return <RegistrationFlow event={event} initialActivity={registrationActivity} onExit={() => setView('home')} onRegistered={refreshStats} attempt={registrationAttempt.current} />
  if (view === 'checkin') return <CheckIn onExit={() => setView('home')} onCheckedIn={refreshStats} />
  return <div className="site">
    {(eventResource.status !== 'ready' || programResource.status !== 'ready') && <div className="load-error registration-data-notices">
    {eventResource.status === 'loading' && <p role="status">{t('Loading event data…')}</p>}
    {loadError && <div role="alert"><p>{t('Event data unavailable.')}</p><button className="secondary" onClick={() => void eventResource.reload()}>{t('Retry event data')}</button></div>}
    {programResource.status === 'loading' && <p role="status">{t('Loading program…')}</p>}
    {programResource.status === 'error' && <div role="alert"><p>{t('The program is currently unavailable. Registration is independent of the program.')}</p><button className="secondary" onClick={() => void programResource.reload()}>{t('Retry program')}</button></div>}
    </div>}
    <EventHeader canRegister={!!event} onNavigate={go} onRegister={() => openRegistration()} onCheckIn={() => setView('checkin')} />
    <EventHero event={event} onRegister={() => openRegistration()} onExplore={() => go('program')} />

    <EventAtGlance />

    <AboutSCC />

    <EventProgram days={days} selectedDay={day} onDayChange={setDay} items={program} speakers={speakerById} onSelect={setSession} canRegister={!!event} onRegister={() => openRegistration()} />

    <HackathonSection challenge={challenge} cover={event?.hackathon_cover} canRegister={!!event} onRegister={() => openRegistration(hackathon)} onDetails={() => setSession(challenge ?? null)} />

    <EventDashboard event={event} days={days} program={program} speakers={speakerById} now={now} statistics={statistics} eventLoadError={!!loadError} onSelect={setSession} onRetry={refreshStats} />

    <SpeakersSection speakers={speakers} sessions={speakerSessions} onSelect={setSpeaker} loading={speakersResource.status === 'loading'} error={speakersResource.status === 'error'} />

    {event && hasOrganizations && <PartnersSection event={event} />}

    <FinalCTA event={event} onRegister={() => openRegistration()} onCheckIn={() => setView('checkin')} />

    <EventFooter event={event} hasOrganizations={hasOrganizations} canDownload={!!program.length} onNavigate={go} onRegister={() => openRegistration()} onCheckIn={() => setView('checkin')} onDownload={downloadProgram} />

    {session && <Modal className="activity-modal" title={session.title} onClose={() => setSession(null)}><span className={`type type-${session.type.toLowerCase()}`}>{t(session.type)}</span><h2>{session.title}</h2><p className="modal-lead">{session.desc}</p><div className="modal-details"><div><Icon name="clock" /><span><small>{t("TIME")}</small><strong><bdi>{session.time || '—'}</bdi>{session.end && <>{programEndKind(session.end) === 'end' ? ' — ' : ` · ${t(programEndKind(session.end) === 'duration' ? 'Duration' : 'End time / duration')}: `}<bdi>{session.end}</bdi></>}</strong></span></div><div><Icon name="location" /><span><small>{t("LOCATION")}</small><strong>{session.room}</strong></span></div><div><Icon name="people" /><span><small>{t("HOST / SPEAKER")}</small><strong>{sessionSpeakers.map(profile => profile.name).join(' · ') || session.speaker}</strong></span></div></div>{sessionSpeakers.length > 0 && <div className="session-speakers">{sessionSpeakers.map(profile =>
      <div key={profile.id}><span className="session-avatar"><Portrait profile={profile} /></span><div><strong>{profile.name}</strong><SpeakerLinks profile={profile} /></div></div>
    )}</div>}<button className="primary full" disabled={!event} onClick={() => { setSession(null); openRegistration(sessionActivity || undefined) }}>{t(sessionActivity ? 'Register for this activity' : 'Register for AI-PRENEUR')} <Icon name="arrow" /></button></Modal>}
    {speaker && <Modal className="speaker-profile-dialog" title={speaker.name} onClose={() => setSpeaker(null)} wide><div className="profile-modal"><div className="speaker-profile-portrait"><SpeakerPortrait key={speaker.id} profile={speaker} /></div><div>{speaker.kind && <span className="speaker-kind">{t(speaker.kind)}</span>}<h2>{speaker.name}</h2>{(speaker.role || speaker.org) && <p className="profile-role">{speaker.role}{speaker.org && <span className="speaker-profile-affiliation">{speaker.org}</span>}</p>}{speaker.bio && <p className="modal-lead">{speaker.bio}</p>}<SpeakerLinks profile={speaker} />{(featuredSession || speaker.session || speaker.time) && <div className="profile-session"><small>{t("FEATURED SESSION")}</small><strong>{featuredSession?.title || speaker.session}</strong><span><Icon name="calendar" size={17} /> {featuredSession ? <>{formatDay(featuredSession.day, language)}{featuredSession.time && <> · <bdi>{featuredSession.time}</bdi></>}{featuredSession.end && <>{programEndKind(featuredSession.end) === 'end' ? ' — ' : ` · ${t(programEndKind(featuredSession.end) === 'duration' ? 'Duration' : 'End time / duration')}: `}<bdi>{featuredSession.end}</bdi></>}</> : speaker.time}</span>{featuredSession?.room && <span><Icon name="location" size={17} /> {featuredSession.room}</span>}</div>}<button className="primary" onClick={() => {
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
