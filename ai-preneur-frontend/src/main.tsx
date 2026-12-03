import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import Control from './Control.tsx'
import './index.css'
import './experience.css'
import { PreferencesProvider } from './preferences'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {window.location.pathname.replace(/\/$/,'') === '/control' ? <PreferencesProvider><Control /></PreferencesProvider> : <PreferencesProvider><App /></PreferencesProvider>}
  </React.StrictMode>,
)
