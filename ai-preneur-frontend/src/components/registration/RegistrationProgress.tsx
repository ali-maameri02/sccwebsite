import { registrationSteps, type RegistrationStep } from '../../registration'
import { usePreferences } from '../../preferences'
import { Icon } from '../Icon'

export function RegistrationProgress({ step, disabled, onBack }: { step: RegistrationStep; disabled: boolean; onBack: (step: RegistrationStep) => void }) {
  const { t, language } = usePreferences()
  return <nav className="registration-journey-progress" aria-label={t('Registration progress')}>
    <ol>{registrationSteps.map((title, index) => <li key={title} data-state={index === step ? 'current' : index < step ? 'complete' : 'upcoming'}>
      <button type="button" aria-current={index === step ? 'step' : undefined} disabled={disabled || index > step} onClick={() => onBack(index as RegistrationStep)}>
        <span className="registration-journey-step-number" dir="ltr" aria-hidden="true">{index < step ? <Icon name="check" size={16} /> : new Intl.NumberFormat(language, { minimumIntegerDigits: 2 }).format(index + 1)}</span>
        <span>{t(title)}{index < step && <span className="registration-journey-sr"> · {t('Completed')}</span>}</span>
      </button>
    </li>)}</ol>
  </nav>
}
