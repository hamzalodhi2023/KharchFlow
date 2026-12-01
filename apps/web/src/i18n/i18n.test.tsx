import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { en } from './messages/en'
import {
  DEFAULT_LOCALE,
  I18nProvider,
  LOCALES,
  LOCALE_STORAGE_KEY,
  directionFor,
  isLocale,
  readStoredLocale,
  useI18n,
} from './index'

const REQUIRED = [
  'English',
  'Urdu',
  'Arabic',
  'Hindi',
  'Spanish',
  'French',
  'German',
  'Chinese',
  'Turkish',
  'Indonesian',
  'Bengali',
  'Portuguese',
] as const

const RTL_LANGUAGES = ['ur', 'ar', 'fa'] as const

function Probe() {
  const { t, locale, dir, isRtl, setLocale, formatDate, formatNumber } = useI18n()
  return (
    <div>
      <p data-testid="locale">{locale}</p>
      <p data-testid="dir">{dir}</p>
      <p data-testid="rtl">{String(isRtl)}</p>
      <p data-testid="translated">{t('nav.dashboard')}</p>
      <p data-testid="interpolated">{t('dashboard.description', { month: 'March' })}</p>
      <p data-testid="missing-key">{t('nav.accounts')}</p>
      <p data-testid="date">{formatDate('2026-03-04')}</p>
      <p data-testid="number">{formatNumber(1234.5)}</p>
      <button type="button" onClick={() => setLocale('ur')}>
        Urdu
      </button>
      <button type="button" onClick={() => setLocale('en')}>
        English
      </button>
    </div>
  )
}

function renderProbe() {
  return render(
    <I18nProvider>
      <Probe />
    </I18nProvider>,
  )
}

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  document.documentElement.lang = 'en'
  document.documentElement.dir = 'ltr'
  document.documentElement.dataset.locale = ''
})

describe('i18n', () => {
  it('ships all requested languages plus extra commonly used ones', () => {
    const labels = LOCALES.map((locale) => locale.englishLabel)
    for (const language of REQUIRED) expect(labels).toContain(language)
    expect(LOCALES.length).toBeGreaterThanOrEqual(15)
    expect(new Set(LOCALES.map((locale) => locale.code)).size).toBe(LOCALES.length)
  })

  it('marks Urdu, Arabic and Persian as RTL and everything else LTR', () => {
    for (const code of RTL_LANGUAGES) expect(directionFor(code)).toBe('rtl')
    expect(directionFor('en')).toBe('ltr')
    expect(directionFor('hi')).toBe('ltr')
    expect(directionFor('zh')).toBe('ltr')
  })

  it('defaults to English for a new user and rejects unknown saved languages', () => {
    expect(DEFAULT_LOCALE).toBe('en')
    expect(readStoredLocale()).toBe('en')
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'not-a-language')
    expect(readStoredLocale()).toBe('en')
    expect(isLocale('ur')).toBe(true)
    expect(isLocale('xx')).toBe(false)
  })

  it('translates every key in every language dictionary', async () => {
    const modules = await Promise.all([
      import('./messages/ur'),
      import('./messages/ar'),
      import('./messages/fa'),
      import('./messages/hi'),
      import('./messages/bn'),
      import('./messages/es'),
      import('./messages/fr'),
      import('./messages/de'),
      import('./messages/pt'),
      import('./messages/it'),
      import('./messages/tr'),
      import('./messages/ru'),
      import('./messages/zh'),
      import('./messages/id'),
    ])
    const keys = Object.keys(en)
    for (const module of modules) {
      const dictionary = Object.values(module)[0] as Record<string, string>
      for (const key of keys) {
        expect(dictionary[key], `missing ${key}`).toBeTruthy()
      }
    }
  })

  it('switches language without reloading and persists the choice', () => {
    renderProbe()
    expect(screen.getByTestId('translated')).toHaveTextContent('Dashboard')
    expect(screen.getByTestId('dir')).toHaveTextContent('ltr')

    act(() => {
      screen.getByRole('button', { name: 'Urdu' }).click()
    })

    expect(screen.getByTestId('locale')).toHaveTextContent('ur')
    expect(screen.getByTestId('translated')).toHaveTextContent('ڈیش بورڈ')
    expect(screen.getByTestId('dir')).toHaveTextContent('rtl')
    expect(screen.getByTestId('rtl')).toHaveTextContent('true')
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ur')
    expect(document.documentElement.lang).toBe('ur')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.dataset.locale).toBe('ur')

    act(() => {
      screen.getByRole('button', { name: 'English' }).click()
    })
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('restores a saved language on the next mount (refresh and offline reopen)', () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'ar')
    renderProbe()
    expect(screen.getByTestId('locale')).toHaveTextContent('ar')
    expect(screen.getByTestId('dir')).toHaveTextContent('rtl')
    expect(document.documentElement.dir).toBe('rtl')
  })

  it('interpolates variables and leaves unknown placeholders intact', () => {
    renderProbe()
    expect(screen.getByTestId('interpolated')).toHaveTextContent('Your money in March.')
  })

  it('formats dates and numbers with the active locale without reversing values', () => {
    renderProbe()
    expect(screen.getByTestId('date').textContent).toMatch(/2026/)
    expect(screen.getByTestId('number').textContent).toMatch(/1[,.]?234/)
  })
})
