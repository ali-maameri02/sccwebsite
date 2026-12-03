import { useEffect, useRef } from 'react'
import { PreferenceControls, usePreferences } from '../../preferences'
import { eventDates, type EventInfo, type Pass } from '../../event'
import { Icon } from '../Icon'

// Phase 4.2 confirmation screen is intentionally preserved for Phase 4.4.
function Logo({ dark = false }: { dark?: boolean }) {
  const { t } = usePreferences()
  return <button className={`logo ${dark ? 'logo-dark' : ''}`} onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
    <img className="logo-mark" src={`${import.meta.env.BASE_URL}ai-preneur-logo.jpeg`} alt="" width="36" height="36" />
    <span><strong>AI-PRENEUR</strong><small>{t("NEW ERA / 2026")}</small></span>
  </button>
}

export function RegistrationConfirmation({ event, pass, qr, error, onExit }: { event: EventInfo; pass: Pass; qr: string; error: string; onExit: () => void }) {
  const { t, language } = usePreferences()
  const confirmation = useRef<HTMLHeadingElement>(null)
  useEffect(() => { confirmation.current?.focus() }, [])
  return <div className="flow-page">
    <header className="flow-header"><Logo dark /><div className="flow-actions"><PreferenceControls /><button className="text-button" onClick={onExit}><Icon name="close" />{t('Exit registration')}</button></div></header>
    <main className="registration-shell"><div className="flow-card success-card">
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
    </div></main>
  </div>
}
