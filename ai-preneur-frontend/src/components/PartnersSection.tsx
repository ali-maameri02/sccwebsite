import { useId, useState } from 'react'
import type { EventInfo, OrganizationLogo } from '../event'
import { usePreferences } from '../preferences'
import './partners-section.css'

function OrganizationIdentity({ entry }: { entry: OrganizationLogo }) {
  const [failedSources, setFailedSources] = useState<string[]>([])
  // Reuse only the verified SCC asset for an exact organization-name match.
  const verifiedLogo = entry.name.trim().toLowerCase() === 'start coding club' ? `${import.meta.env.BASE_URL}scc-mark.webp` : ''
  const source = [verifiedLogo, entry.logo?.trim()].find(value => value && !failedSources.includes(value))
  return <div className="partners-ecosystem-identity">
    <div className="partners-ecosystem-logo-area" data-has-logo={!!source} data-transparent-logo={!!verifiedLogo && source === verifiedLogo}>
      {source ? <img key={source} src={source} alt="" width="256" height="128" loading="lazy" decoding="async" onError={() => setFailedSources(previous => [...previous, source])} /> : <span dir="auto">{entry.name}</span>}
    </div>
    {source && <p dir="auto">{entry.name}</p>}
  </div>
}

export function PartnersSection({ event }: { event: EventInfo }) {
  const { t } = usePreferences()
  const titleId = useId()
  const groups = [
    { key: 'partners', title: 'Partners', entries: event.partner_logos ?? [] },
    { key: 'guests', title: 'Guest clubs', entries: event.guest_clubs ?? [] },
    { key: 'participating', title: 'Participating clubs', entries: event.participating_clubs ?? [] },
  ].filter(group => group.entries.length > 0)
  if (!groups.length) return null
  return <section className="partners-ecosystem" id="organizations" aria-labelledby={titleId}>
    <div className="partners-ecosystem-shell">
      <header className="partners-ecosystem-heading">
        <p className="partners-ecosystem-kicker">{t('OUR ECOSYSTEM')}</p>
        <h2 id={titleId}>{t('Together, we make it possible.')}</h2>
        <p className="partners-ecosystem-description">{t('Meet the institutions and clubs connected through AI-PRENEUR.')}</p>
      </header>
      {groups.map(({ key, title, entries }) => <section className="partners-ecosystem-group" key={key} aria-labelledby={`${titleId}-${key}`}>
        <h3 id={`${titleId}-${key}`}>{t(title)}</h3>
        <ul className="partners-ecosystem-grid">{entries.map((entry, index) => <li key={index}><OrganizationIdentity entry={entry} /></li>)}</ul>
      </section>)}
    </div>
  </section>
}
