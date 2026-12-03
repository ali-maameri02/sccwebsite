import { useState } from 'react'
import { usePreferences } from '../../preferences'

export type WalkInDetails = { name: string; email: string; organization: string }
export function WalkInForm({ disabled, onSubmit }: { disabled: boolean; onSubmit: (values: WalkInDetails) => Promise<boolean> }) {
  const { t } = usePreferences()
  const [values, setValues] = useState<WalkInDetails>({ name: '', email: '', organization: '' })
  return <details className="reception-walkin"><summary>{t('Walk-in registration')}</summary>
    <p>{t('Create a walk-in registration and confirm attendance for the selected day.')}</p>
    <form onSubmit={e => { e.preventDefault(); void onSubmit(values).then(saved => { if (saved) setValues({ name: '', email: '', organization: '' }) }) }}>
      <fieldset disabled={disabled}>
        {(['name', 'email', 'organization'] as const).map(name => <label key={name}>{t({ name: 'Full name', email: 'Email address', organization: 'University / Organization' }[name])}<input name={name} required type={name === 'email' ? 'email' : 'text'} dir={name === 'email' ? 'ltr' : 'auto'} maxLength={{ name: 120, email: 254, organization: 160 }[name]} value={values[name]} onChange={e => setValues(previous => ({ ...previous, [name]: e.target.value }))} /></label>)}
        <button className="reception-primary" type="submit">{t('Register and check in')}</button>
      </fieldset>
    </form>
  </details>
}
