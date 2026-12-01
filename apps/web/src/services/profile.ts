import {
  DEFAULT_CURRENCY,
  DEFAULT_TIMEZONE,
  type Profile,
  type ProfileSettingsInput,
} from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { isNetworkError, isOffline, nowIso, runUpdate } from '@/offline/api'
import { putRow, readCachedProfile, writeCachedProfile } from '@/offline/db'

/**
 * Profile reads must never depend on the network.
 *
 * Settings is a shell of local preferences (language, theme, security, install)
 * plus one profile row. Waiting for Supabase before rendering that shell made
 * the whole page unreachable offline, so the row is cached in two places:
 *
 *   localStorage  — small, synchronous, survives IndexedDB being unavailable
 *   IndexedDB meta — the offline mirror's own copy, per signed-in user
 *
 * A successful online read refreshes both. When the request cannot leave the
 * device, the cached row is used; if this device has never seen one, a minimal
 * profile is built from the persisted Supabase session, so the page still
 * renders and every local preference card keeps working.
 */

const CACHE_PREFIX = 'spendwise:profile:v1:'

function cacheKey(userId: string): string {
  return `${CACHE_PREFIX}${userId}`
}

function readLocalProfile(userId: string): Profile | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(cacheKey(userId))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const value = parsed as Partial<Profile>
    if (typeof value.id !== 'string' || typeof value.email !== 'string') return null
    return value as Profile
  } catch {
    return null
  }
}

function writeLocalProfile(profile: Profile): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(cacheKey(profile.id), JSON.stringify(profile))
  } catch {
    // Private mode: IndexedDB still holds the copy.
  }
}

function persistProfile(profile: Profile): void {
  if (!profile?.id) return
  writeLocalProfile(profile)
  void writeCachedProfile(profile.id, profile).catch(() => undefined)
  void putRow(profile.id, 'profiles', profile).catch(() => undefined)
}

/** A usable profile from the persisted session, for a first-ever offline visit. */
async function profileFromSession(userId: string): Promise<Profile> {
  const fallback: Profile = {
    id: userId,
    full_name: '',
    email: '',
    preferred_currency: DEFAULT_CURRENCY,
    timezone: DEFAULT_TIMEZONE,
    created_at: nowIso(),
    updated_at: nowIso(),
  }

  try {
    const { data } = await supabase.auth.getSession()
    const user = data.session?.user
    if (!user || user.id !== userId) return fallback
    return {
      ...fallback,
      email: user.email ?? '',
      full_name:
        typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '',
      created_at: user.created_at ?? fallback.created_at,
    }
  } catch {
    return fallback
  }
}

/**
 * The offline answer: mirror copy first (authoritative for this user), then the
 * localStorage copy written by the last successful read, then the session.
 */
export async function offlineProfile(userId: string): Promise<Profile> {
  const mirrored = await readCachedProfile(userId).catch(() => null)
  const cached = mirrored ?? readLocalProfile(userId)
  if (cached) {
    writeLocalProfile(cached)
    void putRow(userId, 'profiles', cached).catch(() => undefined)
    return cached
  }

  const profile = await profileFromSession(userId)
  persistProfile(profile)
  return profile
}

/** Make sure a local row exists before an offline update is queued. */
async function ensureProfileRow(userId: string): Promise<void> {
  const existing = await readCachedProfile(userId).catch(() => null)
  if (existing) return
  const profile = (readLocalProfile(userId) ?? (await profileFromSession(userId))) as Profile
  persistProfile(profile)
}

export async function fetchProfile(userId: string): Promise<Profile> {
  if (isOffline()) return offlineProfile(userId)

  try {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single()
    if (error) throw error
    const profile = data as Profile
    persistProfile(profile)
    return profile
  } catch (error) {
    // A transport failure is not a broken profile: serve the cached copy.
    if (!isNetworkError(error)) throw error
    return offlineProfile(userId)
  }
}

export async function updateProfile(
  userId: string,
  input: ProfileSettingsInput,
): Promise<Profile> {
  const patch = {
    full_name: input.full_name.trim(),
    preferred_currency: input.preferred_currency,
    timezone: input.timezone,
  }

  if (!isOffline()) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', userId)
        .select('*')
        .single()
      if (error) throw error
      const profile = data as Profile
      persistProfile(profile)
      return profile
    } catch (error) {
      if (!isNetworkError(error)) throw error
    }
  }

  // Offline: merge into the cached row and queue the same patch. The outbox
  // replays it under the user's own JWT when connectivity returns.
  await ensureProfileRow(userId)
  const saved = await runUpdate<Profile>({
    userId,
    table: 'profiles',
    id: userId,
    patch,
    server: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', userId)
        .select('*')
        .single()
      if (error) throw error
      return data as Profile
    },
  })
  persistProfile(saved)
  return saved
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
