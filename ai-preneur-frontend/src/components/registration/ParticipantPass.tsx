import { eventDates, type EventInfo, type Pass } from '../../event'
import { usePreferences } from '../../preferences'
import type { PassQRState } from './usePassQRCode'
import { canDisplayParticipantPass } from './passQRCode'
import { Icon } from '../Icon'

export function ParticipantPass({ event, pass, qr, onRetry }: { event: EventInfo; pass: Pass; qr: PassQRState; onRetry: () => void }) {
  const { t, language } = usePreferences()
  if (!canDisplayParticipantPass(pass)) return null
  return <article className="participant-pass" aria-labelledby="participant-pass-title">
    <header className="participant-pass-brand">
      <img src={`${import.meta.env.BASE_URL}ai-preneur-logo.jpeg`} width="64" height="64" alt="AI-PRENEUR" />
      <div><strong><bdi dir="ltr">AI-PRENEUR</bdi> <span><bdi dir="ltr">/ 2026</bdi></span></strong><h2 id="participant-pass-title">{t('Digital participant pass')}</h2></div>
    </header>
    <div className="participant-pass-body">
      <div className="participant-pass-details">
        <p className="participant-pass-status"><Icon name="check" size={18} />{t('Registration confirmed')}</p>
        <dl>
          <div className="participant-pass-name"><dt>{t('PARTICIPANT')}</dt><dd><bdi dir="auto">{pass.name}</bdi></dd></div>
          <div><dt>{t('Event dates')}</dt><dd><bdi>{eventDates(event, language)}</bdi></dd></div>
          <div><dt>{t('LOCATION')}</dt><dd><bdi dir="auto">{event.venue}</bdi></dd></div>
          <div className="participant-pass-credential"><dt>{t('Registration code')}</dt><dd><code id="participant-pass-code" dir="ltr" tabIndex={0}>{pass.code}</code></dd></div>
        </dl>
      </div>
      <div className="participant-pass-qr-area" data-qr-state={qr.status} aria-busy={qr.status === 'generating'}>
        {qr.status === 'ready' && qr.image ? <>
          <img className="participant-pass-qr" src={qr.image} width="224" height="224" alt={t('Registration QR code for reception')} />
          <p>{t('Present this QR code at reception.')}</p>
        </> : <div className="participant-pass-qr-feedback">
          <Icon name="qr" size={32} />
          <p role="status">{t(qr.status === 'failed' ? 'Your registration is confirmed, but the QR code could not be generated. Use the readable registration code on your pass.' : 'Generating your QR code…')}</p>
          {qr.status === 'failed' && <button className="registration-journey-secondary" type="button" onClick={onRetry}>{t('Retry QR code')}</button>}
        </div>}
      </div>
    </div>
    <footer className="participant-pass-footer"><p>{t('Present this pass at reception. The reception team will confirm your attendance.')}</p><p>{t('Registration confirmation is not attendance confirmation. Reception checks the current registration status.')}</p></footer>
  </article>
}
