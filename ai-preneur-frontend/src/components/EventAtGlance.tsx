import { useId } from 'react'
import { usePreferences } from '../preferences'
import './event-at-glance.css'

// Official event facts, deliberately separate from live participation statistics.
const eventFacts = [
  { value: '03', label: 'National edition' },
  { value: '04', label: 'Days of innovation' },
  { value: '48h', label: 'BankTech Hackathon' },
  { value: '01', label: 'Shared vision' },
] as const

export function EventAtGlance() {
  const { t } = usePreferences()
  const titleId = useId()
  return <section className="event-at-glance" aria-labelledby={titleId}>
    <div className="event-at-glance-shell">
      <h2 className="event-at-glance-heading" id={titleId}>{t('AI-PRENEUR at a glance')}</h2>
      <dl className="event-at-glance-facts">
        {eventFacts.map(({ value, label }) => <div className="event-at-glance-fact" key={label}>
          <dt>{t(label)}</dt>
          <dd dir="ltr">{value}</dd>
        </div>)}
      </dl>
    </div>
  </section>
}
