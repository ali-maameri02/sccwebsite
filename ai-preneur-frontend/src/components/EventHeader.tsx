import { useEffect, useRef, useState } from 'react'
import { PreferenceControls, usePreferences } from '../preferences'
import { Icon } from './Icon'

const links = [
  ['Home', 'home'], ['About SCC', 'about'], ['Program', 'program'],
  ['Hackathon', 'hackathon'], ['Guests', 'guests'], ['Live', 'live'],
] as const

type HeaderProps = {
  canRegister: boolean
  onNavigate: (section: string) => void
  onRegister: () => void
  onCheckIn: () => void
}

export function EventHeader({ canRegister, onNavigate, onRegister, onCheckIn }: HeaderProps) {
  const { t } = usePreferences()
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const element = dialog.current
    const previousOverflow = document.body.style.overflow
    element?.showModal()
    document.body.style.overflow = 'hidden'
    const desktop = window.matchMedia('(min-width: 1200px)')
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false) }
    desktop.addEventListener('change', closeOnDesktop)
    return () => {
      element?.close()
      document.body.style.overflow = previousOverflow
      desktop.removeEventListener('change', closeOnDesktop)
      trigger.current?.focus({ preventScroll: true })
    }
  }, [open])

  function closeMenu() {
    dialog.current?.close()
    setOpen(false)
  }

  function navigate(section: string) {
    closeMenu()
    onNavigate(section)
  }

  return <header className="event-header">
    <div className="event-institution">
      <div className="event-header-shell">
        <span>{t('PEOPLE’S DEMOCRATIC REPUBLIC OF ALGERIA')}<span className="event-ministry"> · {t('MINISTRY OF HIGHER EDUCATION AND SCIENTIFIC RESEARCH')}</span></span>
        <span className="event-university">Université Constantine 2 · {t('Faculty of NTIC')}</span>
      </div>
    </div>
    <div className="event-header-shell event-header-main">
      <a className="event-brand" href="#home" onClick={e => { e.preventDefault(); navigate('home') }} aria-label={t('AI-PRENEUR home')}>
        <img src={`${import.meta.env.BASE_URL}ai-preneur-logo.jpeg`} width="64" height="64" alt="AI-PRENEUR" />
        <span aria-hidden="true"><strong>AI-PRENEUR</strong><small>{t('National gathering')} · 2026</small></span>
      </a>
      <nav className="event-desktop-nav" aria-label={t('Main navigation')}>
        {links.map(([label, section]) => <a key={section} href={`#${section}`} onClick={e => { e.preventDefault(); navigate(section) }}>{t(label)}</a>)}
      </nav>
      <div className="event-header-actions">
        <PreferenceControls />
        <button className="event-check-in" onClick={onCheckIn}><Icon name="qr" size={18} />{t('Check in')}</button>
        <button className="event-register" disabled={!canRegister} onClick={onRegister}>{t('Register')}<Icon name="arrow" size={17} /></button>
        <button ref={trigger} className="event-menu-trigger" onClick={() => setOpen(true)} aria-label={t('Open navigation')} aria-expanded={open} aria-controls="event-mobile-menu"><Icon name="menu" /></button>
      </div>
    </div>
    <dialog ref={dialog} id="event-mobile-menu" className="event-mobile-menu" aria-labelledby="event-menu-title"
      onCancel={e => { e.preventDefault(); closeMenu() }}
      onClick={e => { if (e.target === e.currentTarget) closeMenu() }}>
      <div className="event-menu-content">
        <div className="event-menu-heading"><h2 id="event-menu-title">{t('Explore AI-PRENEUR')}</h2><button autoFocus className="event-menu-close" aria-label={t('Close navigation')} onClick={closeMenu}><Icon name="close" /></button></div>
        <nav aria-label={t('Mobile navigation')}>
          {links.map(([label, section], i) => <a key={section} href={`#${section}`} onClick={e => { e.preventDefault(); navigate(section) }}><span className="event-menu-index" aria-hidden="true">0{i + 1}</span>{t(label)}<Icon name="arrow" size={20} /></a>)}
        </nav>
        <div className="event-menu-actions">
          <button className="event-register" disabled={!canRegister} onClick={() => { closeMenu(); onRegister() }}>{t('Register for AI-PRENEUR')}<Icon name="arrow" /></button>
          <button className="event-check-in" onClick={() => { closeMenu(); onCheckIn() }}><Icon name="qr" />{t('Reception check-in')}</button>
        </div>
        <p className="event-menu-pillar">{t('LEARN')} — {t('EXPLORE')} — {t('CREATE')}</p>
      </div>
    </dialog>
  </header>
}
