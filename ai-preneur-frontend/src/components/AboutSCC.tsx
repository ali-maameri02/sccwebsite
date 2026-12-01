import { useId } from 'react'
import { usePreferences } from '../preferences'
import './about-scc.css'

const communityValues = [
  { title: 'Learn by building', description: 'Practical skills beyond the classroom.' },
  { title: 'Connect the ecosystem', description: 'Students, experts and ambitious founders.' },
] as const

export function AboutSCC() {
  const { t } = usePreferences()
  const titleId = useId()
  return <section className="about-scc" id="about" aria-labelledby={titleId}>
    <div className="about-scc-shell">
      <div className="about-scc-story">
        <p className="about-scc-kicker">{t('MEET THE ORGANIZER')}</p>
        <h2 className="about-scc-title" id={titleId}>{t('Built by students. Driven by innovation.')}</h2>
        <p className="about-scc-lead">{t('Start Coding Club is a student-led community turning curiosity into capability at Université Constantine 2.')}</p>
        <p className="about-scc-description">{t('For this third national gathering, SCC brings computer science clubs, founders, researchers and industry leaders together around one shared conviction: technology matters most when it becomes impact.')}</p>
        <dl className="about-scc-values">
          {communityValues.map(({ title, description }, index) => <div key={title}>
            <dt><span aria-hidden="true">0{index + 1}</span><span className="about-scc-value-title">{t(title)}</span></dt>
            <dd>{t(description)}</dd>
          </div>)}
        </dl>
      </div>
      <figure className="about-scc-identity">
        <div className="about-scc-emblem">
          <img src={`${import.meta.env.BASE_URL}scc-mark.webp`} alt={t('Official Start Coding Club logo')} width="1081" height="981" loading="lazy" decoding="async" />
        </div>
        <figcaption>
          <strong lang="en">Start Coding Club</strong>
          <span>Université Constantine 2</span>
          <small>{t('Faculty of NTIC')}</small>
        </figcaption>
      </figure>
    </div>
  </section>
}
