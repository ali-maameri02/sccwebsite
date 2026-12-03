import { useEffect, useRef, useState } from 'react'
import QR from 'qrcode'
import { ApiError, type FieldErrors } from '../../api'
import { eventApi, formatDay, type EventInfo, type Pass } from '../../event'
import { useEventResource } from '../../hooks/useEventResource'
import { usePreferences } from '../../preferences'
import { profiles, hackathon, registrationLabels, registrationSteps, validateRegistration, registrationErrorText, registrationErrorsForStep, registrationStepForField, firstRegistrationErrorStep, type RegistrationDetails, type RegistrationStep, type RegistrationAttempt } from '../../registration'
import { Icon } from '../Icon'
import { RegistrationHeader } from './RegistrationHeader'
import { RegistrationProgress } from './RegistrationProgress'
import { ParticipationStep, PersonalDetailsStep, ReviewStep } from './RegistrationSteps'
import { RegistrationConfirmation } from './RegistrationConfirmation'
import '../../registration-reliability.css'
import './registration-flow.css'

type Props = { event: EventInfo; initialActivity: string; onExit: () => void; onRegistered: () => void; attempt: RegistrationAttempt }
const introductions = [
  'Tell us how you would like to take part.',
  'Add the details needed for your event registration.',
  'Check your details and selections before sending your registration.',
]

export function RegistrationFlow({ event: initialEvent, initialActivity, onExit, onRegistered, attempt }: Props) {
  const { t, language } = usePreferences()
  const availability = useEventResource<EventInfo>('event/')
  const event = availability.data ?? initialEvent
  const canSubmit = availability.status === 'ready' && !!availability.data?.registration_available
  const closed = availability.status === 'ready' && !availability.data?.registration_available
  const [step, setStep] = useState<RegistrationStep>(0)
  const [details, setDetails] = useState<RegistrationDetails>({ name: '', email: '', phone: '', organization: '', club: '', student_id: '' })
  const [selected, setSelected] = useState([initialActivity])
  const [profile, setProfile] = useState(profiles[0])
  const [consent, setConsent] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(attempt.state === 'uncertain')
  const [pass, setPass] = useState<Pass>()
  const [qr, setQr] = useState('')
  const [focusVersion, setFocusVersion] = useState(0)
  const focusTarget = useRef<string>(attempt.state === 'uncertain' ? 'summary' : 'heading')
  const heading = useRef<HTMLHeadingElement>(null)
  const summary = useRef<HTMLDivElement>(null)
  const clubRequired = [profiles[1], profiles[2]].includes(profile) || selected.includes(hackathon)
  const blocked = !canSubmit || busy || uncertain

  useEffect(() => {
    if (pass) return
    if (focusTarget.current === 'summary') summary.current?.focus()
    else if (focusTarget.current === 'heading') heading.current?.focus()
    else document.getElementById(`registration-${focusTarget.current}`)?.focus()
  }, [step, focusVersion, pass])

  function moveTo(next: RegistrationStep, focus = 'heading') {
    setStep(next)
    focusTarget.current = focus
    setFocusVersion(version => version + 1)
  }
  function clearError(field: string) {
    setFieldErrors(previous => Object.fromEntries(Object.entries(previous).filter(([name]) => name !== field)))
    setError('')
  }
  function showErrors(errors: FieldErrors, message = '') {
    setFieldErrors(errors)
    setError(message)
    moveTo(Object.keys(errors).length ? firstRegistrationErrorStep(errors) : step, 'summary')
  }
  function valuesAndErrors() {
    const values = Object.fromEntries(Object.entries(details).map(([key, value]) => [key, value.trim()])) as Record<string, string>
    values.profile = profile
    values.consent = consent ? 'on' : ''
    // Use the same browser email check even when the details step is not mounted.
    const email = document.createElement('input')
    email.type = 'email'
    email.value = values.email
    return { values, errors: validateRegistration(values, selected, email.validity.typeMismatch) }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (blocked) return
    const { values, errors } = valuesAndErrors()
    if (step < 2) {
      const stepErrors = registrationErrorsForStep(errors, step)
      if (Object.keys(stepErrors).length) { showErrors(stepErrors); return }
      setFieldErrors({})
      setError('')
      moveTo((step + 1) as RegistrationStep)
      return
    }
    if (Object.keys(errors).length) { showErrors(errors); return }
    if (!attempt.begin()) return
    setFieldErrors({})
    setError('')
    setBusy(true)
    try {
      const result = await eventApi<Pass>('registrations/', 'POST', { ...values, consent, activities: selected })
      if (!result || typeof result.code !== 'string' || typeof result.name !== 'string' || result.status !== 'confirmed') throw new ApiError('The server response could not be read.', 'uncertain')
      setPass(result)
      onRegistered()
      try { setQr(await QR.toDataURL(result.code, { width: 360, margin: 2 })) }
      catch { setError('Could not generate the QR code. Use the pass code below.') }
      attempt.finish()
    } catch (reason) {
      const unknownOutcome = !(reason instanceof ApiError) || reason.outcome === 'uncertain'
      attempt.finish(unknownOutcome)
      if (unknownOutcome) {
        setUncertain(true)
        focusTarget.current = 'summary'
        setFocusVersion(version => version + 1)
      } else {
        showErrors(reason.status === 400 ? reason.fieldErrors : {}, reason.status === 400 && Object.keys(reason.fieldErrors).length ? '' : reason.message)
        if (reason.status === 409 || reason.status === 403) void availability.reload()
      }
    } finally { setBusy(false) }
  }

  if (pass) return <RegistrationConfirmation event={event} pass={pass} qr={qr} error={error} onExit={onExit} />
  return <div className="registration-journey">
    <RegistrationHeader event={event} busy={busy} onExit={onExit} />
    <main className="registration-journey-shell">
      <div className="registration-journey-intro">
        <svg className="registration-journey-curves" viewBox="0 0 300 180" fill="none" aria-hidden="true" focusable="false"><path d="M330 10C70 10 300 160 20 180M355 10C95 10 325 160 45 180M380 10C120 10 350 160 70 180" /></svg>
        <p>{t('LEARN')} — {t('EXPLORE')} — {t('CREATE')}</p><h1>{t('Register for AI-PRENEUR')}</h1>
        <p className="registration-journey-deadline"><Icon name="clock" size={17} /><span>{t('Registration deadline')} · <bdi>{formatDay(event.registration_deadline, language)}</bdi></span></p>
      </div>
      <RegistrationProgress step={step} disabled={busy || uncertain} onBack={next => { if (next <= step) moveTo(next) }} />
      <div className="registration-journey-panel">
        <header className="registration-journey-step-heading"><p>{t('Step')} <bdi dir="ltr">{new Intl.NumberFormat(language).format(step + 1)} / {new Intl.NumberFormat(language).format(3)}</bdi></p><h2 ref={heading} tabIndex={-1} id="registration-step-title">{t(registrationSteps[step])}</h2><p>{t(introductions[step])}</p></header>
        {availability.status === 'loading' && <p className="registration-journey-status" role="status">{t('Checking registration availability…')}</p>}
        {availability.status === 'error' && <div className="registration-journey-status" role="alert"><p>{t('Registration availability could not be verified. Your details have been kept on this page.')}</p><button className="registration-journey-secondary" type="button" onClick={() => void availability.reload()}>{t('Retry event data')}</button></div>}
        {closed && <div className="registration-journey-status" role="status"><p>{t('Registration is currently closed.')}</p><button className="registration-journey-secondary" type="button" onClick={() => void availability.reload()}>{t('Check availability again')}</button></div>}
        {(error || Object.keys(fieldErrors).length > 0 || uncertain) && <div className="registration-error-summary" tabIndex={-1} ref={summary} role="alert" aria-labelledby="registration-errors-title">
          <h2 id="registration-errors-title">{t(uncertain ? 'Registration outcome unknown' : 'Please review your registration')}</h2>
          {uncertain ? <p>{t('Your registration may have been saved. Do not submit again. Contact the event organizers with the email address you used so they can check your registration. This page cannot recover a lost pass.')}</p> : <>
            {error && <p>{t(error)}</p>}
            {Object.keys(fieldErrors).length > 0 && <ul>{Object.entries(fieldErrors).map(([name, messages]) => <li key={name}>{registrationLabels[name] ? <button type="button" disabled={busy} onClick={() => moveTo(registrationStepForField(name), name)}>{t(registrationLabels[name])}: {messages.map(message => t(registrationErrorText(message))).join(' ')}</button> : messages.map(message => t(registrationErrorText(message))).join(' ')}</li>)}</ul>}
          </>}
        </div>}
        {availability.data && <form className="registration-journey-form" onSubmit={submit} noValidate aria-busy={busy} aria-labelledby="registration-step-title" hidden={closed}>
          <fieldset className="registration-journey-form-fields" disabled={blocked}>
            {step === 0 && <ParticipationStep profile={profile} selected={selected} clubRequired={clubRequired} errors={fieldErrors} onProfile={value => {
              setProfile(value); clearError('profile')
              if (value === profiles[2]) { setSelected(current => current.includes(hackathon) ? current : [...current, hackathon]); clearError('activities') }
            }} onActivities={values => { setSelected(values); clearError('activities') }} />}
            {step === 1 && <PersonalDetailsStep details={details} clubRequired={clubRequired} errors={fieldErrors} onChange={(name, value) => { setDetails(previous => ({ ...previous, [name]: value })); clearError(name) }} />}
            {step === 2 && <ReviewStep details={details} profile={profile} selected={selected} consent={consent} onConsent={value => { setConsent(value); clearError('consent') }} errors={fieldErrors} onEdit={next => moveTo(next)} />}
            <div className="registration-journey-actions">{step > 0 && <button className="registration-journey-secondary" type="button" onClick={() => moveTo((step - 1) as RegistrationStep)}><Icon name="arrow" size={18} />{t('Back')}</button>}<button className="registration-journey-primary" type="submit" disabled={blocked}>{t(busy ? 'Registering…' : step === 2 ? 'Confirm my registration' : step === 0 ? 'Continue to personal details' : 'Continue to review')}<Icon name="arrow" size={18} /></button></div>
          </fieldset>
          {busy && <p className="registration-journey-status" role="status">{t('Submitting your registration. Please wait and keep this page open.')}</p>}
        </form>}
      </div>
    </main>
  </div>
}
