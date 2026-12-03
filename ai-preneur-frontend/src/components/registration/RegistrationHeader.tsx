import { eventDates, type EventInfo } from '../../event'
import { PreferenceControls, usePreferences } from '../../preferences'
import { Icon } from '../Icon'

export function RegistrationHeader({ event, busy, onExit }: { event: EventInfo; busy: boolean; onExit: () => void }) {
  const { t, language } = usePreferences()
  return <header className="registration-journey-header">
    <div className="registration-journey-header-shell">
      <div className="registration-journey-topline">
        <div className="registration-journey-brand">
          <img src={`${import.meta.env.BASE_URL}ai-preneur-logo.jpeg`} width="56" height="56" alt="AI-PRENEUR" />
          <span aria-hidden="true"><strong dir="ltr">AI-PRENEUR</strong><small>{t('Registration')}</small></span>
        </div>
        <div className="registration-journey-tools"><PreferenceControls /><button type="button" disabled={busy} onClick={onExit}><Icon name="close" size={18} /><span>{t('Exit registration')}</span></button></div>
      </div>
      <div className="registration-journey-event"><span><Icon name="calendar" size={17} /><bdi>{eventDates(event, language)}</bdi></span><span><Icon name="location" size={17} /><span>{event.venue}</span></span></div>
    </div>
  </header>
}
