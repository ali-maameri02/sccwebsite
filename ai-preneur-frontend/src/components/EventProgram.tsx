import { useId } from 'react'
import { formatDay, type ProgramItem, type Speaker } from '../event'
import { usePreferences } from '../preferences'
import { Icon } from './Icon'
import { programEndKind, sessionsForDay } from './programSchedule'
import './event-program.css'

type ProgramProps = {
  days: string[]
  selectedDay: number
  onDayChange: (day: number) => void
  items: ProgramItem[]
  speakers: Map<number, Speaker>
  onSelect: (session: ProgramItem) => void
  canRegister: boolean
  onRegister: () => void
}

export function EventProgram({ days, selectedDay, onDayChange, items, speakers, onSelect, canRegister, onRegister }: ProgramProps) {
  const { t, language } = usePreferences()
  const titleId = useId()
  const scheduleId = useId()
  const date = days[selectedDay]
  const sessions = sessionsForDay(items, date)
  const locale = language === 'en' ? 'en-GB' : language
  const dayNumber = new Intl.DateTimeFormat(locale, { day: '2-digit', timeZone: 'UTC' })
  const monthName = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const yearNumber = new Intl.DateTimeFormat(locale, { year: 'numeric', timeZone: 'UTC' })

  return <section className="event-program" id="program" aria-labelledby={titleId}>
    <div className="event-program-shell">
      <header className="event-program-heading">
        <div><p className="event-program-kicker">{t('FOUR DAYS OF POSSIBILITY')}</p><h2 id={titleId}>{t('The official program.')}</h2></div>
        <p className="event-program-intro">{t('Conferences to expand your thinking. Workshops to sharpen your skills. A 48-hour national stage to test your boldest ideas.')}</p>
      </header>
      <div className="event-program-dates" role="group" aria-label={t('Program dates')}>
        {days.map((day, index) => {
          const value = new Date(day + 'T12:00:00Z')
          return <button key={day} type="button" aria-pressed={selectedDay === index} aria-label={formatDay(day, language)} aria-controls={scheduleId} onClick={() => onDayChange(index)}>
            <time dateTime={day}><span>{dayNumber.format(value)}</span><span>{monthName.format(value)}<small>{yearNumber.format(value)}</small></span></time>
          </button>
        })}
      </div>
      <div id={scheduleId} className="event-program-schedule" role="region" aria-label={date ? formatDay(date, language) : t('Program dates')}>
        {!days.length ? <p className="event-program-empty" role="status">{t('Loading program…')}</p> : !sessions.length ? <p className="event-program-empty" role="status">{t('No sessions are scheduled for this day.')}</p> :
          <ol className="event-program-timeline">
            {sessions.map(item => {
              const linkedSpeakers = (item.speakers ?? []).map(id => speakers.get(id)?.name?.trim()).filter(Boolean).join(' · ')
              const speaker = linkedSpeakers || item.speaker?.trim()
              return <li className="event-program-session" key={item.id}>
                <div className="event-program-time">
                  {item.time?.trim() ? <div className="event-program-start-time"><span className="event-program-sr-only">{t('Start time')}: </span><bdi>{item.time}</bdi></div> : <small>{t('Time to be announced')}</small>}
                  {item.end?.trim() && <div className="event-program-end-time"><span className="event-program-sr-only">{t(programEndKind(item.end) === 'end' ? 'End time' : programEndKind(item.end) === 'duration' ? 'Duration' : 'End time / duration')}: </span><bdi>{item.end}</bdi></div>}
                </div>
                <article className="event-program-body">
                  {item.type?.trim() && <span className="event-program-category">{t(item.type)}</span>}
                  <h3><button type="button" aria-haspopup="dialog" onClick={() => onSelect(item)}>{item.title?.trim() || t('View activity')}<Icon name="arrow" size={18} /></button></h3>
                  {(speaker || item.room?.trim()) && <div className="event-program-meta">
                    {speaker && <span><Icon name="people" size={16} /><span>{speaker}</span></span>}
                    {item.room?.trim() && <span><Icon name="location" size={16} /><span>{item.room}</span></span>}
                  </div>}
                </article>
              </li>
            })}
          </ol>}
      </div>
      <div className="event-program-reception"><p><strong>{t('Delegation reception:')}</strong> {t('12 December, 14:00—17:00 at the Central Restaurant, Université Constantine 2.')}</p><button type="button" disabled={!canRegister} onClick={onRegister}>{t('Reserve your place')}<Icon name="arrow" size={18} /></button></div>
    </div>
  </section>
}
