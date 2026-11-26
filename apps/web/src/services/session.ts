import { supabase } from '@/lib/supabase'

/**
 * Resolve the signed-in user id for insert payloads. RLS still enforces
 * ownership server-side: this value is a formality, never an authorization
 * decision.
 */
export async function requireUserId(): Promise<string> {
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
