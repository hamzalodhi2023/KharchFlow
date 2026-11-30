import { describe, expect, it } from 'vitest'
import {
  CANONICAL_PRODUCTION_ORIGIN,
  authRedirectUrl,
  isAllowedAuthOrigin,
  safeNextPath,
} from './redirects'

describe('isAllowedAuthOrigin', () => {
  it('accepts the local dev origin and both production domains', () => {
    expect(isAllowedAuthOrigin('http://127.0.0.1:5173')).toBe(true)
    expect(isAllowedAuthOrigin('http://localhost:5173')).toBe(true)
    expect(isAllowedAuthOrigin('https://spendwise-finance-app.vercel.app')).toBe(true)
    expect(isAllowedAuthOrigin('https://spendwise-hq.vercel.app')).toBe(true)
  })

  it('rejects unknown origins and localhost on other ports', () => {
    expect(isAllowedAuthOrigin('http://127.0.0.1:4173')).toBe(false)
    expect(isAllowedAuthOrigin('https://spendwise-git-preview.vercel.app')).toBe(false)
    expect(isAllowedAuthOrigin('https://example.com')).toBe(false)
    expect(isAllowedAuthOrigin('not a url')).toBe(false)
  })
})

describe('authRedirectUrl', () => {
  it('keeps the origin the user is actually on', () => {
    expect(authRedirectUrl('/auth/callback', 'http://127.0.0.1:5173')).toBe(
      'http://127.0.0.1:5173/auth/callback',
    )
    expect(authRedirectUrl('/auth/callback', 'https://spendwise-hq.vercel.app')).toBe(
      'https://spendwise-hq.vercel.app/auth/callback',
    )
  })

  it('never sends a production user to localhost', () => {
    expect(authRedirectUrl('/auth/callback', 'https://preview-abc.vercel.app')).toBe(
      `${CANONICAL_PRODUCTION_ORIGIN}/auth/callback`,
    )
  })
})

describe('safeNextPath', () => {
  it('only allows in-app paths', () => {
    expect(safeNextPath('/dashboard')).toBe('/dashboard')
    expect(safeNextPath('/reset-password')).toBe('/reset-password')
    expect(safeNextPath('https://evil.example')).toBe('/dashboard')
    expect(safeNextPath('//evil.example')).toBe('/dashboard')
    expect(safeNextPath(null)).toBe('/dashboard')
  })
})
