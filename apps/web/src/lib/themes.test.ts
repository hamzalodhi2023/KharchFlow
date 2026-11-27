import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DARK_THEMES,
  LIGHT_THEMES,
  THEMES,
  defaultThemeForMode,
  normalizeStoredTheme,
  themeMode,
} from './themes'

describe('theme catalogue', () => {
  it('offers five light and five dark themes with unique ids', () => {
    expect(LIGHT_THEMES).toHaveLength(5)
    expect(DARK_THEMES).toHaveLength(5)
    expect(new Set(THEMES.map((theme) => theme.id)).size).toBe(THEMES.length)
  })

  it('has a CSS token block for every theme', () => {
    // Vitest runs from apps/web, but resolve from the repo root too so the test
    // is not tied to one working directory.
    const cssPath = ['src/index.css', 'apps/web/src/index.css']
      .map((candidate) => resolve(process.cwd(), candidate))
      .find((candidate) => existsSync(candidate))
    expect(cssPath).toBeTruthy()
    const css = readFileSync(cssPath!, 'utf8')
    for (const theme of THEMES) {
      expect(css, `missing tokens for ${theme.id}`).toContain(`[data-theme='${theme.id}']`)
    }
  })

  it('derives the mode from the palette so dark: utilities cannot disagree', () => {
    for (const theme of THEMES) {
      expect(themeMode(theme.id)).toBe(theme.mode)
    }
  })

  it('migrates legacy saved values without changing the look', () => {
    expect(normalizeStoredTheme('light')).toBe('classic-light')
    expect(normalizeStoredTheme('dark')).toBe('classic-dark')
    expect(normalizeStoredTheme('system')).toBe('system')
    expect(normalizeStoredTheme('midnight')).toBe('midnight')
    expect(normalizeStoredTheme('nonsense')).toBe('system')
    expect(normalizeStoredTheme(null)).toBe('system')
  })

  it('falls back to the classic palette for each mode', () => {
    expect(defaultThemeForMode('light')).toBe('classic-light')
    expect(defaultThemeForMode('dark')).toBe('classic-dark')
  })
})
