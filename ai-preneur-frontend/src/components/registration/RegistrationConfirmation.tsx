import { useEffect, useRef } from 'react'
import type { EventInfo, Pass } from '../../event'
import { usePreferences } from '../../preferences'
import { RegistrationHeader } from './RegistrationHeader'
import { ParticipantPass } from './ParticipantPass'
import { PassActions } from './PassActions'
import { canDisplayParticipantPass } from './passQRCode'
import { usePassQRCode } from './usePassQRCode'
import './registration-flow.css'
import './registration-confirmation.css'

export function RegistrationConfirmation({ event, pass, onExit }: { event: EventInfo; pass: Pass; onExit: () => void }) {
  const { t } = usePreferences()
  const authorized = canDisplayParticipantPass(pass)
  const qr = usePassQRCode(pass.code, authorized)
  const confirmation = useRef<HTMLHeadingElement>(null)
  useEffect(() => { confirmation.current?.focus() }, [pass.status, pass.code])
  const cancelled = pass.status === 'cancelled'
  return <div className="registration-journey registration-confirmation">
    <RegistrationHeader event={event} busy={false} onExit={onExit} />
    <main className="confirmation-shell">
      <header className="confirmation-intro">
        <p className="confirmation-kicker"><bdi dir="ltr">AI-PRENEUR / 2026</bdi></p>
        <h1 tabIndex={-1} ref={confirmation}>{t(authorized ? 'Registration confirmed' : cancelled ? 'Registration cancelled' : 'Participant pass unavailable')}</h1>
        <p>{t(authorized ? 'Your registration has been recorded. Save your pass before leaving this page.' : cancelled ? 'This registration is cancelled. It cannot be used for check-in.' : 'The participant pass could not be validated. Contact the event organizers before attempting another registration.')}</p>
      </header>
      {authorized ? <>
        <ParticipantPass event={event} pass={pass} qr={qr} onRetry={() => void qr.retry()} />
        <aside className="confirmation-save-note"><strong>{t('Keep your pass private.')}</strong><p>{t('Save the QR image, print the complete pass, or copy your registration code before leaving. This page does not email or store your pass, and cannot recover it after you leave.')}</p></aside>
        <PassActions key={pass.code} code={pass.code} image={qr.status === 'ready' ? qr.image : undefined} onExit={onExit} />
      </> : <button className="registration-journey-secondary confirmation-back" type="button" onClick={onExit}>{t('Back to event')}</button>}
    </main>
  </div>
}
