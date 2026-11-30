import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database.types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined

/**
 * Set when the build is missing its public Supabase configuration. The app
 * renders a setup notice instead of failing with an opaque runtime error.
 */
export const supabaseConfigError: string | null =
  !url || !publishableKey
    ? 'Missing Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local (see .env.example) and restart the dev server.'
    : null

/**
 * Auth-link parameters present at first load. Supabase's client consumes and
 * clears the URL fragment when it detects a session, so the callback page reads
 * this snapshot instead of a hash that may already be gone.
 */
export const initialAuthHashParams =
  typeof window === 'undefined'
    ? new URLSearchParams()
    : new URLSearchParams(window.location.hash.replace(/^#/, ''))

/**
 * The single Supabase client for the whole app. It only ever receives the
 * public project URL and publishable key: RLS is the security boundary, and no
 * service-role or secret key may be bundled into browser code.
 */
export const supabase = createClient<Database>(
  url ?? 'http://127.0.0.1:54321',
  publishableKey ?? 'missing-publishable-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'spendwise-auth',
    },
  },
)

/** Absolute URL of a deployed Edge Function, or null when unconfigured. */
export function functionUrl(name: string): string | null {
  if (!url) return null
  return `${url.replace(/\/+$/, '')}/functions/v1/${name}`
}

/** Public publishable key, needed for the `apikey` header on function calls. */
export const publicApiKey = publishableKey ?? ''
