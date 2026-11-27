import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  DEFAULT_DARK_THEME,
  DEFAULT_LIGHT_THEME,
  defaultThemeForMode,
  isThemeId,
  normalizeStoredTheme,
  themeMode,
  type ThemeId,
} from '@/lib/themes'

/** `system` follows the OS; every other value is a concrete palette id. */
export type ThemeChoice = ThemeId | 'system'
export type ThemeMode = 'light' | 'dark'

interface ThemeContextValue {
  /** The saved choice (may be `system`). */
  theme: ThemeChoice
  /** The palette actually applied right now (never `system`). */
  resolved: ThemeId
  mode: ThemeMode
  setTheme: (theme: ThemeChoice) => void
  /** Apply a palette temporarily without saving it (hover/focus preview). */
  previewTheme: (theme: ThemeId | null) => void
  previewing: ThemeId | null
  /** Persist an explicit theme and keep it in the current mode's slot. */
  toggleMode: () => void
}

const STORAGE_KEY = 'spendwise-theme'
/** Remembered palette for each mode so toggling back restores the user's pick. */
const LIGHT_KEY = 'spendwise-theme-light'
const DARK_KEY = 'spendwise-theme-dark'

const ThemeContext = createContext<ThemeContextValue | null>(null)

function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Private browsing can refuse writes; the in-memory choice still applies.
  }
}

function readStoredTheme(): ThemeChoice {
  return normalizeStoredTheme(readStorage(STORAGE_KEY))
}

function readModeTheme(mode: ThemeMode): ThemeId {
  const stored = readStorage(mode === 'dark' ? DARK_KEY : LIGHT_KEY)
  if (isThemeId(stored) && themeMode(stored) === mode) return stored
  return defaultThemeForMode(mode)
}

function systemMode(): ThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyTheme(theme: ThemeId): void {
  const root = document.documentElement
  const mode = themeMode(theme)
  root.dataset.theme = theme
  // `dark:` utilities must follow the palette, not the user's OS setting.
  root.classList.toggle('dark', mode === 'dark')
  root.style.colorScheme = mode
}

/** Runs before React paints so a reload never flashes the wrong palette. */
export function applyInitialTheme(): void {
  const stored = readStoredTheme()
  const resolved = stored === 'system' ? defaultThemeForMode(systemMode()) : stored
  applyTheme(resolved)
}

/**
 * Theme is a device preference: the backend has no theme column, so the choice
 * is stored in localStorage rather than invented in the database.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(() => readStoredTheme())
  const [osMode, setOsMode] = useState<ThemeMode>(() => systemMode())
  const [previewing, setPreviewing] = useState<ThemeId | null>(null)

  const resolved: ThemeId = theme === 'system' ? (osMode === 'dark' ? readModeTheme('dark') : readModeTheme('light')) : theme
  const mode = themeMode(resolved)

  useEffect(() => {
    applyTheme(previewing ?? resolved)
  }, [previewing, resolved])

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = (event: MediaQueryListEvent) => setOsMode(event.matches ? 'dark' : 'light')
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [])

  const setTheme = useCallback((next: ThemeChoice) => {
    setThemeState(next)
    setPreviewing(null)
    writeStorage(STORAGE_KEY, next)
    if (next !== 'system') {
      writeStorage(themeMode(next) === 'dark' ? DARK_KEY : LIGHT_KEY, next)
    }
  }, [])

  const toggleMode = useCallback(() => {
    const nextMode: ThemeMode = themeMode(resolved) === 'dark' ? 'light' : 'dark'
    setTheme(readModeTheme(nextMode))
  }, [resolved, setTheme])

  const previewTheme = useCallback((next: ThemeId | null) => {
    setPreviewing(next)
  }, [])

  const value = useMemo(
    () => ({ theme, resolved, mode, setTheme, previewTheme, previewing, toggleMode }),
    [theme, resolved, mode, setTheme, previewTheme, previewing, toggleMode],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used inside ThemeProvider')
  return context
}

export { DEFAULT_LIGHT_THEME, DEFAULT_DARK_THEME }
