/**
 * Auth redirects.
 *
 * The origin is always the one the user is actually using, but only known
 * origins are trusted: the local dev origin and the two production domains.
 * Anything else (a preview deployment, a typo) falls back to the canonical
 * production domain, so a production email can never point at localhost.
 */

export const PRODUCTION_ORIGINS = [
  'https://spendwise-finance-app.vercel.app',
  'https://spendwise-hq.vercel.app',
] as const

export const CANONICAL_PRODUCTION_ORIGIN = PRODUCTION_ORIGINS[0]

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])
const LOCAL_PORT = '5173'

export function isAllowedAuthOrigin(origin: string): boolean {
  try {
    const url = new URL(origin)
    if (url.protocol === 'https:') {
      return (PRODUCTION_ORIGINS as readonly string[]).includes(url.origin)
    }
    if (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)) {
      return url.port === LOCAL_PORT
    }
    return false
  } catch {
    return false
  }
}

/** Absolute callback URL for Supabase emails. */
export function authRedirectUrl(path = '/auth/callback', origin?: string): string {
  const candidate =
    origin ?? (typeof window === 'undefined' ? CANONICAL_PRODUCTION_ORIGIN : window.location.origin)
  const base = isAllowedAuthOrigin(candidate) ? new URL(candidate).origin : CANONICAL_PRODUCTION_ORIGIN
  return `${base}${path}`
}

/** Only same-app paths are accepted after verification, never an external URL. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return '/dashboard'
  if (!next.startsWith('/') || next.startsWith('//')) return '/dashboard'
  return next
}
