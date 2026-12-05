import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api'
import { eventApi, eventDays, formatDay, type EventInfo, type CheckInResult, type Stats } from '../../event'
import { usePreferences } from '../../preferences'
import { CameraScanner } from './CameraScanner'
import { AttendanceOverview } from './AttendanceOverview'
import { WalkInForm, type WalkInDetails } from './WalkInForm'
import { algiersDate, isEventDay, isRegistrationUUID, findReceptionParticipant, ReceptionFence, ReceptionLock, type ReceptionParticipant, type ParticipantSearchPage, type RecentAttendance } from './receptionData'
import './reception.css'

type Phase = 'idle' | 'lookup' | 'preview' | 'pending' | 'recorded' | 'uncertain' | 'error' | 'expired'
type Capture = { code: string; day: string; name: string; email?: string }
type Props = { event: EventInfo; active: boolean; initialCode?: string; onInitialCodeConsumed?: () => void; onAccessLost: () => void; onBusyChange: (busy: boolean) => void; onDirtyChange: (dirty: boolean) => void; onRefresh: () => Promise<void> }

export function ReceptionWorkspace({ event, active, initialCode = '', onInitialCodeConsumed, onAccessLost, onBusyChange, onDirtyChange, onRefresh }: Props) {
  const { t, language } = usePreferences()
  const [today, setToday] = useState(algiersDate)
  const [day, setDay] = useState(() => isEventDay(algiersDate(), event) ? algiersDate() : '')
  const [code, setCode] = useState('')
  const [participant, setParticipant] = useState<ReceptionParticipant>()
  const [phase, setPhase] = useState<Phase>('idle')
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<CheckInResult>()
  const [capture, setCapture] = useState<Capture>()
  const [stats, setStats] = useState<Stats>()
  const [recent, setRecent] = useState<RecentAttendance[]>()
  const [overviewLoading, setOverviewLoading] = useState(false)
  const [overviewError, setOverviewError] = useState(false)
  const fence = useRef(new ReceptionFence())
  const overviewVersion = useRef(0)
  const mounted = useRef(true)
  const lock = useRef(new ReceptionLock())
  const lookupBusy = useRef(false)
  const status = useRef<HTMLDivElement>(null)
  const handoffApplied = useRef(false)
  const accessLost = useRef(onAccessLost); accessLost.current = onAccessLost
  const busyChanged = useRef(onBusyChange); busyChanged.current = onBusyChange
  const activeRef = useRef(active); activeRef.current = active
  const current = (version: number) => mounted.current && activeRef.current && fence.current.current(version)
  const validDay = isEventDay(day, event)
  const blocked = !active || lock.current.busy || phase === 'pending' || phase === 'uncertain' || phase === 'expired' || phase === 'lookup' && !!capture
  const already = !!participant?.checkins.includes(day)
  const hasUnresolvedOperation = phase === 'pending' || phase === 'uncertain' || phase === 'lookup' && !!capture
  useEffect(() => { onDirtyChange(hasUnresolvedOperation) }, [hasUnresolvedOperation, onDirtyChange])

  useEffect(() => {
    if (!initialCode || handoffApplied.current) return
    handoffApplied.current = true
    reset(initialCode)
    onInitialCodeConsumed?.()
    window.requestAnimationFrame(() => {
      const input = document.getElementById('reception-code')
      input?.scrollIntoView({ block: 'center', behavior: 'instant' })
      input?.focus({ preventScroll: true })
    })
  }, [initialCode, onInitialCodeConsumed])

  function authFailure(reason: unknown) {
    if (reason instanceof ApiError && (reason.status === 401 || reason.status === 403) && !reason.fieldErrors.code?.includes('csrf_failed')) {
      fence.current.next(); lookupBusy.current = false; setParticipant(undefined); setCode(''); setCapture(undefined); setResult(undefined); setPhase('expired')
      accessLost.current()
      return true
    }
    return false
  }
  async function refreshOverview() {
    const version = ++overviewVersion.current
    setOverviewLoading(true)
    const values = await Promise.allSettled([eventApi<Stats>('statistics/'), eventApi<RecentAttendance[]>('attendance/')])
    if (!mounted.current || version !== overviewVersion.current || !activeRef.current) return false
    let failed = false
    for (const value of values) if (value.status === 'rejected') { failed = true; authFailure(value.reason) }
    if (values[0].status === 'fulfilled') setStats(values[0].value)
    if (values[1].status === 'fulfilled') setRecent(values[1].value)
    setOverviewError(failed); setOverviewLoading(false)
    return !failed
  }
  useEffect(() => {
    mounted.current = true
    void refreshOverview()
    const timer = window.setInterval(() => {
      setToday(algiersDate())
      if (!document.hidden && activeRef.current && !lock.current.busy) void refreshOverview()
    }, 30_000)
    return () => { mounted.current = false; fence.current.next(); overviewVersion.current++; window.clearInterval(timer); busyChanged.current(false) }
  }, [])
  useEffect(() => { if (!active) { fence.current.next(); lookupBusy.current = false; setParticipant(undefined); setCode('') } }, [active])
  useEffect(() => {
    if (phase === 'idle') return
    status.current?.focus({ preventScroll: true })
    status.current?.scrollIntoView({ block: phase === 'preview' || phase === 'recorded' || phase === 'error' ? 'start' : 'nearest', behavior: 'instant' })
  }, [phase, message])

  function reset(nextCode = '') {
    fence.current.next(); lookupBusy.current = false
    onDirtyChange(false)
    setCode(nextCode); setParticipant(undefined); setCapture(undefined); setResult(undefined); setMessage(''); setPhase('idle')
  }
  async function fetchParticipant(query: string, version: number, email = false) {
    return findReceptionParticipant(query, page => eventApi<ParticipantSearchPage>(`participants/?q=${encodeURIComponent(query)}&page=${page}`), () => current(version), email)
  }
  async function lookup(raw: string) {
    if (!active || lock.current.busy || lookupBusy.current || !validDay || phase === 'uncertain' || phase === 'expired') return
    if (!isRegistrationUUID(raw)) { reset(raw); setPhase('error'); setMessage('Enter a valid registration UUID. QR links and other content are not accepted.'); return }
    const version = fence.current.next()
    lookupBusy.current = true; setCode(raw); setParticipant(undefined); setResult(undefined); setCapture(undefined); setMessage(''); setPhase('lookup')
    try {
      const found = await fetchParticipant(raw, version)
      if (!current(version)) return
      setParticipant(found); setPhase(found ? 'preview' : 'error'); setMessage(found ? '' : 'No registration matches this UUID.')
    } catch (reason) { if (current(version) && !authFailure(reason)) { setPhase('error'); setMessage(reason instanceof Error && reason.message.startsWith('Participant lookup') ? reason.message : 'Participant lookup failed. Try again without recording attendance.') } }
    finally { if (current(version)) lookupBusy.current = false }
  }
  async function afterSaved() {
    const values = await Promise.allSettled([refreshOverview(), onRefresh()])
    if (mounted.current && (values.some(value => value.status === 'rejected') || values[0].status === 'fulfilled' && !values[0].value)) setMessage('Attendance was saved, but the overview could not be refreshed.')
  }
  async function write(snapshot: Capture, walkin?: WalkInDetails) {
    if (!validDay || blocked || !lock.current.acquire()) return false
    const version = fence.current.next()
    onDirtyChange(true)
    setCapture(snapshot); setResult(undefined); setMessage(''); setPhase('pending'); busyChanged.current(true)
    let saved = false, unresolved = false
    try {
      const response = await eventApi<CheckInResult>(walkin ? 'walk-in/' : 'attendance/', 'POST', walkin ? { ...walkin, day: snapshot.day } : { code: snapshot.code, day: snapshot.day })
      if (!current(version)) return false
      if (response.day !== snapshot.day || typeof response.duplicate !== 'boolean' || !Number.isFinite(Date.parse(response.checked_at))) throw new ApiError('Attendance outcome unknown.', 'uncertain')
      setResult(response); setPhase('recorded'); saved = true
      // Refresh failure must never turn a successful write into a failed check-in.
      await afterSaved()
    } catch (reason) {
      if (!current(version) || authFailure(reason)) return false
      if (!(reason instanceof ApiError) || reason.outcome === 'uncertain') { unresolved = true; setPhase('uncertain'); setMessage('Attendance outcome unknown. Check the latest participant record before another attempt.') }
      else { setPhase('error'); setMessage(reason.message) }
    } finally { lock.current.release(); if (mounted.current) { busyChanged.current(false); onDirtyChange(unresolved) } }
    return saved
  }
  async function confirm() {
    if (!participant || participant.status !== 'confirmed' || already || lookupBusy.current) return
    await write({ code, day, name: participant.name })
  }
  async function reconcile() {
    if (!capture || lookupBusy.current || lock.current.busy || !active) return
    const snapshot = capture
    onDirtyChange(true)
    const version = fence.current.next(); lookupBusy.current = true
    setPhase('lookup'); setMessage('')
    try {
      const found = await fetchParticipant(snapshot.email || snapshot.code, version, !!snapshot.email)
      if (!current(version)) return
      if (!found) { setPhase('uncertain'); setMessage('The outcome is still unverified. Recheck or use Participants search. Do not repeat walk-in registration.'); return }
      onDirtyChange(false)
      setCode(snapshot.code || found.code); setParticipant(found); setDay(snapshot.day)
      if (found.checkins.includes(snapshot.day)) { setPhase('recorded'); setMessage('Attendance for this day is verified in the latest participant record.'); void refreshOverview() }
      else { setPhase('preview'); setMessage('No attendance is recorded for this day. Review the participant before explicitly confirming.') }
    } catch (reason) { if (current(version) && !authFailure(reason)) { setPhase('uncertain'); setMessage('The outcome is still unverified. Recheck or use Participants search. Do not repeat walk-in registration.') } }
    finally { if (current(version)) { lookupBusy.current = false; if (phase !== 'uncertain') onDirtyChange(false) } }
  }
  const title = phase === 'lookup' ? 'Looking up participant…' : phase === 'pending' ? 'Confirming attendance…' : phase === 'uncertain' ? 'Attendance outcome unknown.' : phase === 'recorded' ? result?.duplicate ? 'Already checked in' : !result && already ? 'Attendance verified' : 'Attendance recorded' : phase === 'error' ? 'Unable to verify participant' : participant?.status === 'cancelled' ? 'Registration cancelled' : already ? 'Already checked in' : participant ? 'Confirmed registration found' : 'Ready for the next participant'

  const cancelled = participant?.status === 'cancelled'
  const duplicate = !cancelled && (result?.duplicate || already)
  const tone = cancelled || phase === 'error' ? 'error' : phase === 'uncertain' ? 'warning' : duplicate ? 'duplicate' : phase === 'recorded' ? 'success' : 'neutral'
  function nextParticipant() {
    reset()
    document.getElementById('reception-code')?.focus()
  }

  return <section className="reception-workspace" aria-labelledby="reception-title">
    <header className="reception-heading"><p>{t('EVENT RECEPTION')}</p><h2 id="reception-title">{t('Reception workspace')}</h2><p>{t('Look up a participant, review the registration, then explicitly confirm attendance.')}</p></header>
    <div className="reception-day"><label htmlFor="reception-day">{t('Selected attendance date')}<select id="reception-day" value={day} disabled={blocked || lock.current.busy} onChange={e => { reset(); setDay(e.target.value) }}><option value="">{t('Select an event date')}</option>{eventDays(event).map(value => <option key={value} value={value}>{formatDay(value, language)}</option>)}</select></label><strong>{day ? formatDay(day, language) : t('No date selected')}</strong><p>{t(!isEventDay(today, event) ? 'Today is not an event day. Intentionally select an event date before recording attendance.' : day && day !== today ? 'You selected a different event day. Confirm that this is intentional.' : 'Dates and times use Africa/Algiers.')}</p></div>
    <div className="reception-grid"><div>
      <CameraScanner enabled={validDay && !blocked && phase === 'idle'} sessionKey={day} onCode={raw => void lookup(raw)} />
      <form className="reception-manual" onSubmit={e => { e.preventDefault(); void lookup(code.trim()) }}><label htmlFor="reception-code">{t('Manual registration UUID')}<input id="reception-code" name="code" dir="ltr" value={code} maxLength={80} disabled={blocked} onChange={e => reset(e.target.value)} autoComplete="off" spellCheck={false} /></label><button className="reception-secondary" type="submit" disabled={!validDay || blocked || phase === 'lookup'}>{t('Look up participant')}</button></form>
    </div><div className="reception-preview" data-result={tone} aria-busy={phase === 'lookup' || phase === 'pending'}>
      <div ref={status} tabIndex={-1} className="reception-status" data-phase={phase} role={cancelled || phase === 'error' || phase === 'uncertain' ? 'alert' : 'status'}><div className="reception-status-heading"><span className="reception-status-icon" aria-hidden="true">{tone === 'success' ? '✓' : tone === 'duplicate' ? '↺' : tone === 'error' || tone === 'warning' ? '!' : '·'}</span><h3>{t(title)}</h3></div>{duplicate && <p>{t('Attendance already exists for this date. No additional check-in was created.')}</p>}{cancelled && <p>{t('This registration is cancelled and cannot be checked in.')}</p>}{message && <p>{t(message)}</p>}</div>
      {participant && <dl><div><dt>{t('PARTICIPANT')}</dt><dd><bdi dir="auto">{participant.name}</bdi></dd></div><div><dt>{t('University / Organization')}</dt><dd><bdi dir="auto">{participant.organization}</bdi></dd></div>{participant.club && <div><dt>{t('Computer science club')}</dt><dd><bdi dir="auto">{participant.club}</bdi></dd></div>}<div><dt>{t('Registration status')}</dt><dd>{t(participant.status)}</dd></div></dl>}
      {capture && phase === 'recorded' && !participant && <p><bdi dir="auto">{capture.name}</bdi></p>}
      {(capture || participant) && <p className="reception-result-day">{t('Selected attendance date')}: <bdi>{formatDay(capture?.day || day, language)}</bdi></p>}
      {result && <p>{t('Recorded')}: <bdi>{new Intl.DateTimeFormat(language, { timeStyle: 'short', timeZone: 'Africa/Algiers' }).format(new Date(result.checked_at))}</bdi></p>}
      {participant && !cancelled && phase === 'preview' && <button className="reception-primary" type="button" disabled={participant.status !== 'confirmed' || already || !validDay || blocked} onClick={() => void confirm()}>{t('Confirm attendance')}</button>}
      {phase === 'uncertain' && <button className="reception-primary" type="button" onClick={() => void reconcile()}>{t('Recheck participant record')}</button>}
      {phase === 'error' && !participant && <button className="reception-primary" type="button" onClick={nextParticipant}>{t('Check another registration')}</button>}
      {!(phase === 'error' && !participant) && <button className={phase === 'recorded' || already || cancelled ? 'reception-primary reception-next' : 'reception-secondary reception-next'} type="button" disabled={blocked || phase === 'lookup'} onClick={nextParticipant}>{t('Scan next participant')}</button>}
      <p className="reception-help">{t('A decoded QR is not proof of a valid registration. No attendance is recorded until you confirm.')}</p>
    </div></div>
    <AttendanceOverview day={day} stats={stats} recent={recent} loading={overviewLoading} error={overviewError} onRefresh={() => void refreshOverview()} />
    <WalkInForm disabled={!validDay || blocked || phase === 'lookup'} onSubmit={async values => { setParticipant(undefined); return write({ code: '', day, name: values.name, email: values.email.trim() }, values) }} />
  </section>
}
