import type { Profile, ProfileSettingsInput } from '@spendwise/shared'
import { supabase } from '@/lib/supabase'

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single()
  if (error) throw error
  return data as Profile
}

export async function updateProfile(userId: string, input: ProfileSettingsInput): Promise<Profile> {
  // Only columns that exist on public.profiles are writable.
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: input.full_name.trim(),
      preferred_currency: input.preferred_currency,
      timezone: input.timezone,
    })
    .eq('id', userId)
    .select('*')
    .single()
  if (error) throw error
  return data as Profile
}

/**
 * Permanently deletes the signed-in user's account.
 *
 * The current password is verified by signing in again through GoTrue, so a
 * stolen session alone cannot destroy the account. The database function then
 * derives the user from auth.uid(), so the browser never sends — and cannot
 * choose — an id. No service-role key is involved: the function runs with
 * definer rights inside Postgres. Deleting the auth row also revokes refresh
 * tokens, so the local session is cleared afterwards.
 */
export async function deleteAccount(currentPassword: string): Promise<void> {
  if (!currentPassword) throw new Error('Enter your current password to continue.')

  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user?.email) throw new Error('Your session has expired. Please sign in again.')

  // Re-authenticate exactly like a password change: only a real password reaches
  // the RPC. Anything else (rate limits, network) is reported as itself so the
  // user is never told their password is wrong when it is not.
  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: data.user.email,
    password: currentPassword,
  })
  if (reauthError) {
    if (/invalid login credentials|invalid_grant/i.test(reauthError.message)) {
      throw new Error('Your current password is incorrect.')
    }
    throw reauthError
  }

  const { error: deleteError } = await supabase.rpc('delete_own_account')
  if (deleteError) throw deleteError

  // The user no longer exists, so a server-side sign-out would fail; clearing
  // the local session is best-effort and must not mask a successful deletion.
  try {
    await supabase.auth.signOut({ scope: 'local' })
  } catch {
    // Ignored on purpose: the account is already gone.
  }
}

/** Re-authenticate before a password change so a hijacked session cannot rotate it. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user?.email) throw new Error('Your session has expired. Please sign in again.')

  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: userData.user.email,
    password: currentPassword,
  })
  if (reauthError) throw new Error('Your current password is incorrect.')

  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) throw error
}
