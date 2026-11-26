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
