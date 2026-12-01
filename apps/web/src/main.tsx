import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { applyInitialTheme } from './app/providers/theme-provider'
import { applyInitialLocale } from './i18n'
import { initPwa } from './lib/pwa'
import './index.css'

// Apply the saved palette before paint so a reload never flashes a default
// theme, and capture beforeinstallprompt before React mounts. Both are no-ops
// in browsers without support.
applyInitialTheme()
// Language and text direction are applied before render so Urdu/Arabic never
// flash as English/LTR on a refresh.
applyInitialLocale()
initPwa()

const container = document.getElementById('root')
if (!container) throw new Error('Root element #root is missing from index.html')

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
