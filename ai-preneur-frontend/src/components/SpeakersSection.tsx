import { useId, useState } from 'react'
import { formatDay, type ProgramItem, type Speaker } from '../event'
import { usePreferences } from '../preferences'
import { Icon } from './Icon'
import { programEndKind } from './programSchedule'
import './speakers-section.css'

type SpeakersProps = {
  speakers: Speaker[]
  sessions: Map<number, ProgramItem>
  onSelect: (speaker: Speaker) => void
  loading: boolean
  error: boolean
}

export function SpeakerPortrait({ profile }: { profile: Speaker }) {
  const [failedSource, setFailedSource] = useState('')
  const photo = profile.photo?.trim()
  const initials = profile.initials?.trim() || (profile.name?.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('') ?? '')
  return <div className="speakers-section-portrait" aria-hidden="true">
    {photo && photo !== failedSource ? <img key={photo} src={photo} alt="" width="600" height="450" loading="lazy" decoding="async" onError={() => setFailedSource(photo)} /> :
      <div className="speakers-section-initials"><span dir="auto">{initials || <Icon name="people" size={36} />}</span></div>}
  </div>
}

export function SpeakersSection({ speakers, sessions, onSelect, loading, error }: SpeakersProps) {
  const { t, language } = usePreferences()
  const titleId = useId()
  return <section className="speakers-section" id="guests" aria-labelledby={titleId} aria-busy={loading}>
    <div className="speakers-section-shell">
      <header className="speakers-section-heading"><p>{t('MEET THE EXPERTS')}</p><h2 id={titleId}>{t('The minds behind the ideas.')}</h2></header>
      {loading ? <p className="speakers-section-notice" role="status">{t('Loading speakers…')}</p> : error ? <p className="speakers-section-notice" role="alert">{t('Speaker profiles are currently unavailable.')}</p> : !speakers.length ? <p className="speakers-section-notice" role="status">{t('No speakers have been announced yet.')}</p> :
        <ul className="speakers-section-grid">
          {speakers.map(profile => {
            const session = sessions.get(profile.id)
            const title = session?.title || profile.session
            const endKind = programEndKind(session?.end ?? '')
            return <li key={profile.id}>
              <article className="speakers-section-profile">
                <SpeakerPortrait profile={profile} />
                <div className="speakers-section-body">
                  {profile.kind && <span className="speakers-section-kind">{t(profile.kind)}</span>}
                  <h3>{profile.name}</h3>
                  {profile.role && <p className="speakers-section-role">{profile.role}</p>}
                  {profile.org && <p className="speakers-section-affiliation">{profile.org}</p>}
                  {(session || title || profile.time) && <div className="speakers-section-session">
                    {title && <strong>{title}</strong>}
                    {session ? <p>{formatDay(session.day, language)}{session.time && <> · <bdi>{session.time}</bdi></>}{session.end && <>{endKind === 'end' ? ' — ' : ` · ${t(endKind === 'duration' ? 'Duration' : 'End time / duration')}: `}<bdi>{session.end}</bdi></>}</p> : profile.time && <p>{profile.time}</p>}
                    {session?.room && <p>{session.room}</p>}
                  </div>}
                  <button className="speakers-section-action" type="button" aria-haspopup="dialog" aria-label={`${t('View speaker profile')}: ${profile.name}`} onClick={() => onSelect(profile)}><span>{t('View speaker profile')}</span><Icon name="arrow" size={17} /></button>
                </div>
              </article>
            </li>
          })}
        </ul>}
    </div>
  </section>
}
