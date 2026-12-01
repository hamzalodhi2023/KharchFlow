import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { en, type MessageKey } from './messages/en'
import { ur } from './messages/ur'
import { ar } from './messages/ar'
import { hi } from './messages/hi'
import { es } from './messages/es'
import { fr } from './messages/fr'
import { de } from './messages/de'
import { zh } from './messages/zh'
import { tr } from './messages/tr'
import { id } from './messages/id'
import { bn } from './messages/bn'
import { pt } from './messages/pt'
import { ru } from './messages/ru'
import { fa } from './messages/fa'
import { it } from './messages/it'

export type Locale =
  | 'en'
  | 'ur'
  | 'ar'
  | 'hi'
  | 'es'
  | 'fr'
  | 'de'
  | 'zh'
  | 'tr'
  | 'id'
  | 'bn'
  | 'pt'
  | 'ru'
  | 'fa'
  | 'it'

export type Direction = 'ltr' | 'rtl'

export interface LocaleMeta {
  code: Locale
  /** Name written in the language itself. */
  label: string
  englishLabel: string
  dir: Direction
}

/** Order is intentional: English first, then RTL, then the rest. */
export const LOCALES: readonly LocaleMeta[] = [
  { code: 'en', label: 'English', englishLabel: 'English', dir: 'ltr' },
  { code: 'ur', label: 'اردو', englishLabel: 'Urdu', dir: 'rtl' },
  { code: 'ar', label: 'العربية', englishLabel: 'Arabic', dir: 'rtl' },
  { code: 'fa', label: 'فارسی', englishLabel: 'Persian', dir: 'rtl' },
  { code: 'hi', label: 'हिन्दी', englishLabel: 'Hindi', dir: 'ltr' },
  { code: 'bn', label: 'বাংলা', englishLabel: 'Bengali', dir: 'ltr' },
  { code: 'es', label: 'Español', englishLabel: 'Spanish', dir: 'ltr' },
  { code: 'fr', label: 'Français', englishLabel: 'French', dir: 'ltr' },
  { code: 'de', label: 'Deutsch', englishLabel: 'German', dir: 'ltr' },
  { code: 'pt', label: 'Português', englishLabel: 'Portuguese', dir: 'ltr' },
  { code: 'it', label: 'Italiano', englishLabel: 'Italian', dir: 'ltr' },
  { code: 'tr', label: 'Türkçe', englishLabel: 'Turkish', dir: 'ltr' },
  { code: 'ru', label: 'Русский', englishLabel: 'Russian', dir: 'ltr' },
  { code: 'zh', label: '中文', englishLabel: 'Chinese', dir: 'ltr' },
  { code: 'id', label: 'Bahasa Indonesia', englishLabel: 'Indonesian', dir: 'ltr' },
]

const MESSAGES: Record<Locale, Partial<Record<MessageKey, string>>> = {
  en,
  ur,
  ar,
  fa,
  hi,
  bn,
  es,
  fr,
  de,
  pt,
  it,
  tr,
  ru,
  zh,
  id,
}

export const DEFAULT_LOCALE: Locale = 'en'
export const LOCALE_STORAGE_KEY = 'spendwise-language'

const LOCALE_CODES = new Set<string>(LOCALES.map((locale) => locale.code))

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && LOCALE_CODES.has(value)
}

export function localeMeta(code: Locale): LocaleMeta {
  return LOCALES.find((locale) => locale.code === code) ?? LOCALES[0]!
}

export function directionFor(code: Locale): Direction {
  return localeMeta(code).dir
}

/** Read the saved choice. Unknown or unreadable values fall back to English. */
export function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return DEFAULT_LOCALE
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    return isLocale(stored) ? stored : DEFAULT_LOCALE
  } catch {
    return DEFAULT_LOCALE
  }
}

function writeStoredLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Private browsing can refuse writes; the in-memory choice still applies.
  }
}

/**
 * Apply language and direction before React paints, so a refresh never flashes
 * English/LTR for a moment when the saved language is Urdu or Arabic.
 */
export function applyInitialLocale(): void {
  applyDocumentLocale(readStoredLocale())
}

function applyDocumentLocale(locale: Locale): void {
  if (typeof document === 'undefined') return
  const meta = localeMeta(locale)
  const root = document.documentElement
  root.lang = meta.code
  root.dir = meta.dir
  root.dataset.locale = meta.code
}

/** CLDR/ISO codes only differ for a couple of labels; Intl accepts ours. */
function intlLocale(code: Locale): string {
  return code === 'ur' ? 'ur-PK' : code === 'bn' ? 'bn-BD' : code === 'pt' ? 'pt-BR' : code
}

export interface TranslateVars {
  [name: string]: string | number
}

export type Translate = (key: MessageKey, vars?: TranslateVars) => string

function interpolate(template: string, vars?: TranslateVars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name]
    return value === undefined ? match : String(value)
  })
}

interface I18nContextValue {
  locale: Locale
  meta: LocaleMeta
  dir: Direction
  isRtl: boolean
  setLocale: (locale: Locale) => void
  t: Translate
  formatDate: (isoDate: string) => string
  formatNumber: (value: number) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => readStoredLocale())

  const meta = localeMeta(locale)

  useEffect(() => {
    applyDocumentLocale(locale)
  }, [locale])

  const setLocale = useCallback((next: Locale) => {
    if (!isLocale(next)) return
    setLocaleState(next)
    writeStoredLocale(next)
  }, [])

  const value = useMemo<I18nContextValue>(() => {
    const dictionary = MESSAGES[locale] ?? {}
    const t: Translate = (key, vars) => interpolate(dictionary[key] ?? en[key] ?? key, vars)
    const intl = intlLocale(locale)

    const formatDate = (isoDate: string): string => {
      const parsed = new Date(`${isoDate}T00:00:00Z`)
      if (Number.isNaN(parsed.getTime())) return isoDate
      return new Intl.DateTimeFormat(intl, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }).format(parsed)
    }

    const formatNumber = (numeric: number): string =>
      new Intl.NumberFormat(intl, { maximumFractionDigits: 2 }).format(numeric)

    return {
      locale,
      meta,
      dir: meta.dir,
      isRtl: meta.dir === 'rtl',
      setLocale,
      t,
      formatDate,
      formatNumber,
    }
  }, [locale, meta, setLocale])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used inside I18nProvider')
  return context
}

export type { MessageKey }
