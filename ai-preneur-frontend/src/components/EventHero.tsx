import { eventDates, type EventInfo } from '../event'
import { usePreferences } from '../preferences'
import { HeroArtwork } from './HeroArtwork'
import { Icon } from './Icon'

type HeroProps = { event?: EventInfo; onRegister: () => void; onExplore: () => void }

export function EventHero({ event, onRegister, onExplore }: HeroProps) {
  const { t, language } = usePreferences()
  return <section className="event-hero" id="home" aria-labelledby="event-hero-title">
    <div className="event-hero-shell">
      <div className="event-hero-copy">
        <p className="event-hero-kicker"><span aria-hidden="true">03</span>{t('3RD NATIONAL GATHERING OF COMPUTER SCIENCE CLUBS')}</p>
        <p className="event-hero-name" dir="ltr"><span className="event-name-text"><span className="event-name-ai">AI</span>-PRENEUR</span>{' '}<span className="event-name-year">/ 2026</span></p>
        <h1 id="event-hero-title">{language === 'en' ? <><span className="event-tagline-line">Leading the AI Revolution</span>{' '}<span className="event-tagline-line">in Entrepreneurship</span></> : t('Leading the AI Revolution in Entrepreneurship')}</h1>
        <p className="event-hero-description">{t('The Era of Tech-Startups, BankTech AI & Deep Tech!')}</p>
        <div className="event-hero-actions">
          <button className="event-register" disabled={!event} onClick={onRegister}>{t('Register now')}<Icon name="arrow" /></button>
          <a className="event-hero-explore" href="#program" onClick={e => { e.preventDefault(); onExplore() }}>{t('Explore the event')}<span aria-hidden="true">↓</span></a>
        </div>
        <dl className="event-hero-details">
          <div><dt><Icon name="calendar" size={18} />{t('Event dates')}</dt><dd><bdi>{event ? eventDates(event, language) : '—'}</bdi></dd></div>
          <div><dt><Icon name="location" size={18} />{t('CONSTANTINE, ALGERIA')}</dt><dd>{event?.venue ?? 'Université Constantine 2'}</dd></div>
        </dl>
      </div>
      <HeroArtwork />
    </div>
    <div className="event-hero-pillars" aria-label={t('Event pillars')}>
      {['LEARN', 'EXPLORE', 'CREATE'].map((pillar, i) => <div key={pillar}><span aria-hidden="true">0{i + 1}</span><strong>{t(pillar)}</strong><span className="event-pillar-line" aria-hidden="true" /></div>)}
    </div>
  </section>
}
