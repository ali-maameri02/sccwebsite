import { eventDates, type EventInfo } from '../event'
import { usePreferences } from '../preferences'
import { Icon } from './Icon'
import './event-footer.css'

type EventFooterProps = {
  event?: EventInfo
  hasOrganizations: boolean
  canDownload: boolean
  onNavigate: (section: string) => void
  onRegister: () => void
  onCheckIn: () => void
  onDownload: () => void
}

export function EventFooter({ event, hasOrganizations, canDownload, onNavigate, onRegister, onCheckIn, onDownload }: EventFooterProps) {
  const { t, language } = usePreferences()
  const links = [['Home', 'home'], ['About SCC', 'about'], ['Program', 'program'], ['Hackathon', 'hackathon'], ['Live Activities', 'live'], ...(hasOrganizations ? [['Event organizations', 'organizations']] : [])]
  return <footer className="event-footer">
    <div className="event-footer-shell">
      <div className="event-footer-main">
        <div className="event-footer-identity">
          <a className="event-footer-brand" href="#home" onClick={e => { e.preventDefault(); onNavigate('home') }} aria-label={t('AI-PRENEUR home')}>
            <img src={`${import.meta.env.BASE_URL}ai-preneur-logo.jpeg`} width="64" height="64" alt="AI-PRENEUR" loading="lazy" />
            <span aria-hidden="true"><strong dir="ltr">AI-PRENEUR</strong><small>{t('NEW ERA / 2026')}</small></span>
          </a>
          <p>{t('Leading the AI revolution in entrepreneurship — Tech Startups, BankTech AI and Deep Tech.')}</p>
          <div className="event-footer-facts"><span><Icon name="calendar" size={17} /><bdi>{event ? eventDates(event, language) : '—'}</bdi></span><span><Icon name="location" size={17} />{event?.venue ?? 'Université Constantine 2 — Abdelhamid Mehri'}</span></div>
        </div>
        <nav className="event-footer-group" aria-label={t('EXPLORE')}><h2>{t('EXPLORE')}</h2><ul>{links.map(([label, id]) => <li key={id}><a href={`#${id}`} onClick={e => { e.preventDefault(); onNavigate(id) }}>{t(label)}</a></li>)}</ul></nav>
        <nav className="event-footer-group" aria-label={t('PARTICIPATE')}><h2>{t('PARTICIPATE')}</h2><ul>
          <li><button disabled={!event} onClick={onRegister}>{t('Register')}</button></li>
          <li><button onClick={onCheckIn}>{t('Reception check-in')}</button></li>
          <li><button disabled={!canDownload} onClick={onDownload}>{t('Download program')}</button></li>
          <li><a href="/control">{t('Staff control')}</a></li>
        </ul></nav>
        <div className="event-footer-group event-footer-contact"><h2>{t('STAY CONNECTED')}</h2><a href="mailto:dascs.uc2@univ-constantine2.dz" dir="ltr">dascs.uc2@univ-constantine2.dz</a></div>
      </div>
      <div className="event-footer-bottom"><span>{t('© 2026 Start Coding Club. All rights reserved.')}</span><span>{t('Under the Ministry of Higher Education & Scientific Research')}</span></div>
    </div>
  </footer>
}
