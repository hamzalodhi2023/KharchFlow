import { supabase } from '@/lib/supabase'
import { prepareSignOut } from '@/offline/sync'
import { signOut } from './api'

export interface SignOutResult {
  /** Local changes that are still saved on this device and will upload later. */
  pending: number
}

/**
 * Sign-out never discards local data. Anything queued is uploaded first when
 * possible; otherwise the per-user database is left intact for the next sign-in
 * and the caller tells the user how many changes are waiting.
 */
export async function signOutSafely(): Promise<SignOutResult> {
  let userId: string | null = null
  try {
    const { data } = await supabase.auth.getSession()
    userId = data.session?.user.id ?? null
  } catch {
    // An unreadable session still signs out; there is nothing to sync.
  }

  const pending = await prepareSignOut(userId)
  await signOut()
  return { pending }
}
