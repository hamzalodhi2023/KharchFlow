import { supabase } from '@/lib/supabase'

/**
 * Resolve the signed-in user id for insert payloads. `getSession` reads the
 * persisted session first, so this still works offline; RLS remains the real
 * authorization boundary server-side.
 */
export async function requireUserId(): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession()
  const cached = sessionData.session?.user.id
  if (cached) return cached

  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) {
    throw new Error('Your session has expired. Please sign in again.')
  }
  return data.user.id
}

/** Trimmed string or null, for optional text columns. */
export function optionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}
