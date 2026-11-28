import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'
import translations from './translations.json'

const languages = ['en', 'fr', 'ar'] as const
type Language = typeof languages[number]
const catalog: Record<string, string[]> = translations

const PreferencesContext = createContext({
  language: 'en' as Language,
  dark: false,
  t: (text: string) => text,
  setLanguage: (_language: Language) => {},
  setDark: (_dark: boolean) => {},
})

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('ai-preneur-language')
    return languages.find(value => value === saved) ?? 'en'
  })
  const [dark, setDark] = useState(() => localStorage.getItem('ai-preneur-theme') === 'dark')
  useLayoutEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('ai-preneur-language', language)
    localStorage.setItem('ai-preneur-theme', dark ? 'dark' : 'light')
  }, [language, dark])
  const t = (text: string) => language === 'en' ? text : catalog[text]?.[language === 'fr' ? 0 : 1] ?? text
  return <PreferencesContext.Provider value={{ language, dark, t, setLanguage, setDark }}>{children}</PreferencesContext.Provider>
}

export const usePreferences = () => useContext(PreferencesContext)

export function PreferenceControls() {
  const { language, setLanguage, dark, setDark, t } = usePreferences()
  const themeLabel = t(dark ? 'Switch to light theme' : 'Switch to dark theme')
  return <div className="preference-controls">
    <select value={language} aria-label={t('Language')} onChange={e => setLanguage(e.target.value as Language)}>
      <option value="en" lang="en">EN</option>
      <option value="fr" lang="fr">FR</option>
      <option value="ar" lang="ar">العربية</option>
    </select>
    <button type="button" aria-label={themeLabel} title={themeLabel} onClick={() => setDark(!dark)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></> : <path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z" />}
      </svg>
    </button>
  </div>
}
