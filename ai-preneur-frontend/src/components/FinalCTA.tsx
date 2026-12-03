import { eventDates, type EventInfo } from '../event'
import { usePreferences } from '../preferences'
import { Icon } from './Icon'
import './final-cta.css'

type FinalCTAProps = { event?: EventInfo; onRegister: () => void; onCheckIn: () => void }

export function FinalCTA({ event, onRegister, onCheckIn }: FinalCTAProps) {
  const { t, language } = usePreferences()
  return <section className="event-final-cta" aria-labelledby="final-cta-title">
    <svg className="event-final-curves" viewBox="0 0 500 420" fill="none" aria-hidden="true" focusable="false">
      <path d="M520 30C190 20 440 360 100 410" />
      <path d="M560 30C230 20 480 360 140 410" />
      <path d="M600 30C270 20 520 360 180 410" />
    </svg>
    <div className="event-final-shell">
      <div className="event-final-copy">
        <p className="event-final-identity" dir="ltr">AI-PRENEUR / 2026</p>
        <h2 id="final-cta-title">{t('Your next big idea starts here.')}</h2>
        <p className="event-final-description">{t('Four days. One ambitious national community. A new era waiting to be built.')}</p>
      </div>
      <div className="event-final-invitation">
        <dl className="event-final-details">
          <div><dt><Icon name="calendar" size={18} />{t('Event dates')}</dt><dd><bdi>{event ? eventDates(event, language) : '—'}</bdi></dd></div>
          <div><dt><Icon name="location" size={18} />{t('CONSTANTINE, ALGERIA')}</dt><dd>{event?.venue ?? 'Université Constantine 2 — Abdelhamid Mehri'}</dd></div>
        </dl>
        <button className="event-final-register" disabled={!event} onClick={onRegister}>{t('Register for AI-PRENEUR')}<Icon name="arrow" /></button>
        <button className="event-final-checkin" onClick={onCheckIn}><Icon name="qr" size={18} />{t('Already at the venue? Check in here')}</button>
      </div>
      <ul className="event-final-pillars" aria-label={t('Event pillars')}>
        {['LEARN', 'EXPLORE', 'CREATE'].map((pillar, index) => <li key={pillar}><span aria-hidden="true">0{index + 1}</span>{t(pillar)}</li>)}
      </ul>
    </div>
  </section>
}
