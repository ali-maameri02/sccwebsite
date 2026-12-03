import type { FieldErrors } from '../../api'
import { activities, profiles, hackathon, registrationLimits, registrationLabels, registrationErrorText, type RegistrationDetails, type RegistrationStep } from '../../registration'
import { usePreferences } from '../../preferences'
import { Icon } from '../Icon'

type Feedback = { errors: FieldErrors }
function FieldError({ name, errors }: Feedback & { name: string }) {
  const { t } = usePreferences()
  return errors[name] ? <span className="registration-field-error" id={`registration-error-${name}`}>{errors[name].map(message => t(registrationErrorText(message))).join(' ')}</span> : null
}
function fieldProps(name: string, errors: FieldErrors, help?: string) {
  return { id: `registration-${name}`, 'aria-invalid': !!errors[name] || undefined, 'aria-describedby': [errors[name] ? `registration-error-${name}` : '', help ?? ''].filter(Boolean).join(' ') || undefined }
}

const activityDescriptions = [
  'General event participation category.',
  'Conference and exhibition participation category.',
  'Workshop participation category. Individual sessions are not selected in this form.',
  'Hackathon participation category. A computer science club is required.',
]

export function ParticipationStep({ profile, selected, onProfile, onActivities, clubRequired, errors }: Feedback & {
  profile: string; selected: string[]; onProfile: (profile: string) => void; onActivities: (selected: string[]) => void; clubRequired: boolean
}) {
  const { t } = usePreferences()
  return <div className="registration-journey-step-content">
    <label className="registration-journey-field">{t('Participation profile')}<span className="registration-journey-required">{t('Required')}</span>
      <select name="profile" value={profile} onChange={e => onProfile(e.target.value)} {...fieldProps('profile', errors, 'registration-profile-help')}>{profiles.map(value => <option key={value} value={value}>{t(value)}</option>)}</select>
      <span className="registration-journey-help" id="registration-profile-help">{t('Choose the profile that best describes your participation.')}</span><FieldError name="profile" errors={errors} />
    </label>
    <fieldset className="registration-journey-activities" tabIndex={-1} {...fieldProps('activities', errors, 'registration-activities-help')}>
      <legend>{t('Choose activities')}</legend><p id="registration-activities-help" className="registration-journey-help">{t('Select at least one category. Your selection from the event page is kept.')}</p>
      <div className="registration-journey-activity-grid">{activities.map((activity, index) => <label className="registration-journey-activity" data-selected={selected.includes(activity)} key={activity}>
        <input type="checkbox" value={activity} checked={selected.includes(activity)} disabled={profile === profiles[2] && activity === hackathon} onChange={e => onActivities(e.target.checked ? [...selected, activity] : selected.filter(value => value !== activity))} />
        <span><strong>{t(activity)}</strong><small>{t(activityDescriptions[index])}</small>{profile === profiles[2] && activity === hackathon && <small className="registration-journey-included">{t('Required for your participation profile')}</small>}</span>
      </label>)}</div><FieldError name="activities" errors={errors} />
    </fieldset>
    {clubRequired && <p className="registration-journey-club-note"><Icon name="people" size={20} /><span>{t('A computer science club is required for this selection. You will enter it in the next step.')}</span></p>}
  </div>
}

export function PersonalDetailsStep({ details, onChange, clubRequired, errors }: Feedback & {
  details: RegistrationDetails; onChange: (name: keyof RegistrationDetails, value: string) => void; clubRequired: boolean
}) {
  const { t } = usePreferences()
  function field(name: keyof RegistrationDetails, required: boolean, type = 'text', autoComplete?: string) {
    return <label className="registration-journey-field" key={name}>{t(registrationLabels[name])}<span className="registration-journey-required">{t(required ? 'Required' : 'Optional')}</span>
      <input name={name} value={details[name]} onChange={e => onChange(name, e.target.value)} required={required} type={type} maxLength={registrationLimits[name]} autoComplete={autoComplete} dir={['email', 'phone', 'student_id'].includes(name) ? 'ltr' : 'auto'} {...fieldProps(name, errors, name === 'phone' ? 'registration-phone-help' : undefined)} />
      {name === 'phone' && <span className="registration-journey-help" id="registration-phone-help">{t('Phone: 7–15 digits; spaces, +, parentheses, dots and hyphens are accepted.')}</span>}<FieldError name={name} errors={errors} />
    </label>
  }
  return <div className="registration-journey-step-content">
    <div className="registration-journey-fields">{field('name', true, 'text', 'name')}{field('email', true, 'email', 'email')}{field('phone', true, 'tel', 'tel')}{field('organization', true, 'text', 'organization')}</div>
    <div className="registration-journey-fields registration-journey-optional">{field('club', clubRequired)}{field('student_id', false)}</div>
    {clubRequired && <p className="registration-journey-help">{t('Your selected profile or activities require a computer science club.')}</p>}
  </div>
}

export function ReviewStep({ details, profile, selected, consent, onConsent, onEdit, errors }: Feedback & {
  details: RegistrationDetails; profile: string; selected: string[]; consent: boolean; onConsent: (value: boolean) => void; onEdit: (step: RegistrationStep) => void
}) {
  const { t } = usePreferences()
  return <div className="registration-journey-step-content">
    <section className="registration-journey-review" aria-labelledby="registration-review-participation">
      <div className="registration-journey-review-heading"><h3 id="registration-review-participation">{t('Participation')}</h3><button type="button" aria-label={t('Edit participation')} onClick={() => onEdit(0)}>{t('Edit')}</button></div>
      <dl><div><dt>{t('Participation profile')}</dt><dd>{t(profile)}</dd></div><div><dt>{t('Choose activities')}</dt><dd><ul>{selected.map(activity => <li key={activity}>{t(activity)}</li>)}</ul></dd></div></dl>
    </section>
    <section className="registration-journey-review" aria-labelledby="registration-review-details">
      <div className="registration-journey-review-heading"><h3 id="registration-review-details">{t('Personal details')}</h3><button type="button" aria-label={t('Edit personal details')} onClick={() => onEdit(1)}>{t('Edit')}</button></div>
      <dl>{(Object.keys(details) as (keyof RegistrationDetails)[]).filter(name => details[name].trim()).map(name => <div key={name}><dt>{t(registrationLabels[name])}</dt><dd><bdi dir={['email', 'phone', 'student_id'].includes(name) ? 'ltr' : 'auto'}>{details[name].trim()}</bdi></dd></div>)}</dl>
    </section>
    <label className="registration-journey-consent"><input name="consent" type="checkbox" required checked={consent} onChange={e => onConsent(e.target.checked)} {...fieldProps('consent', errors)} /><span>{t('I agree to receive event updates and accept the participant terms.')}</span></label><FieldError name="consent" errors={errors} />
  </div>
}
