/**
 * Theme catalogue.
 *
 * Ten professionally paired light and dark palettes. A theme is identified by
 * one id used in three places: `data-theme` on <html>, the CSS token block in
 * index.css, and the persisted localStorage value. The light/dark *mode* is
 * derived from the theme itself, so Tailwind's `dark:` variant can never
 * disagree with the palette.
 */

export interface ThemeMeta {
  id: string
  name: string
  mode: 'light' | 'dark'
  /** Short description shown under the name in the picker. */
  description: string
  /** Colours used to draw the miniature preview card. Must match index.css. */
  preview: { canvas: string; surface: string; brand: string; ink: string }
}

export const THEMES = [
  {
    id: 'classic-light',
    name: 'Classic Light',
    mode: 'light',
    description: 'The original KharchFlow palette — soft green canvas, emerald accents.',
    preview: { canvas: '#f5f8f6', surface: '#ffffff', brand: '#047857', ink: '#0b1a14' },
  },
  {
    id: 'emerald',
    name: 'Emerald',
    mode: 'light',
    description: 'A deeper green wash for a calm, focused ledger.',
    preview: { canvas: '#eef7f2', surface: '#ffffff', brand: '#065f46', ink: '#071711' },
  },
  {
    id: 'ocean-blue',
    name: 'Ocean Blue',
    mode: 'light',
    description: 'Cool blue accents on a pale, high-contrast canvas.',
    preview: { canvas: '#f3f7fd', surface: '#ffffff', brand: '#1d4ed8', ink: '#0b1220' },
  },
  {
    id: 'lavender',
    name: 'Lavender',
    mode: 'light',
    description: 'Soft violet, easy on the eyes for long review sessions.',
    preview: { canvas: '#f7f5fd', surface: '#ffffff', brand: '#6d28d9', ink: '#16101f' },
  },
  {
    id: 'warm-sand',
    name: 'Warm Sand',
    mode: 'light',
    description: 'Warm paper tones with amber accents.',
    preview: { canvas: '#faf5ee', surface: '#fffdf9', brand: '#9a4a06', ink: '#241a10' },
  },
  {
    id: 'classic-dark',
    name: 'Classic Dark',
    mode: 'dark',
    description: 'The original dark palette — near-black green with mint accents.',
    preview: { canvas: '#070f0c', surface: '#0d1714', brand: '#34d399', ink: '#e8f0eb' },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    mode: 'dark',
    description: 'Deep navy with a bright blue accent.',
    preview: { canvas: '#0b1120', surface: '#111a2e', brand: '#60a5fa', ink: '#e2e8f5' },
  },
  {
    id: 'dark-emerald',
    name: 'Dark Emerald',
    mode: 'dark',
    description: 'Rich forest green with a luminous emerald accent.',
    preview: { canvas: '#05120c', surface: '#0a1b13', brand: '#34d399', ink: '#e6f3ec' },
  },
  {
    id: 'deep-ocean',
    name: 'Deep Ocean',
    mode: 'dark',
    description: 'Teal-black surfaces with a cyan accent.',
    preview: { canvas: '#04121a', surface: '#071d29', brand: '#22d3ee', ink: '#e0eef4' },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    mode: 'dark',
    description: 'Neutral charcoal — no colour cast, maximum focus.',
    preview: { canvas: '#0c0c0e', surface: '#161619', brand: '#e4e4e7', ink: '#f4f4f5' },
  },
] as const satisfies readonly ThemeMeta[]

export type ThemeId = (typeof THEMES)[number]['id']

export const LIGHT_THEMES = THEMES.filter((theme) => theme.mode === 'light')
export const DARK_THEMES = THEMES.filter((theme) => theme.mode === 'dark')

export const DEFAULT_LIGHT_THEME: ThemeId = 'classic-light'
export const DEFAULT_DARK_THEME: ThemeId = 'classic-dark'

const THEME_IDS = new Set<string>(THEMES.map((theme) => theme.id))

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_IDS.has(value)
}

export function getTheme(id: ThemeId): ThemeMeta {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0]
}

export function themeMode(id: ThemeId): 'light' | 'dark' {
  return getTheme(id).mode
}

export function defaultThemeForMode(mode: 'light' | 'dark'): ThemeId {
  return mode === 'dark' ? DEFAULT_DARK_THEME : DEFAULT_LIGHT_THEME
}

/**
 * Older builds stored only `light`, `dark` or `system`. Those choices still
 * resolve to the classic palettes so an upgrade never resets the look.
 */
export function normalizeStoredTheme(value: string | null): ThemeId | 'system' {
  if (value === 'light') return 'classic-light'
  if (value === 'dark') return 'classic-dark'
  if (value === 'system') return 'system'
  if (isThemeId(value)) return value
  return 'system'
}
