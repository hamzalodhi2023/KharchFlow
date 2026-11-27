import type { PostgrestError } from '@supabase/supabase-js'

interface ErrorLike {
  message?: string
  code?: string
  details?: string | null
  hint?: string | null
}

/**
 * Translate database and network failures into messages a user can act on.
 * RLS denials, constraint violations and duplicate keys all surface as raw
 * PostgREST text, which is not useful in a toast.
 */
export function describeError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!error) return fallback

  if (typeof error === 'string') return error

  const candidate = error as ErrorLike & { name?: string }

  if (candidate.name === 'AuthRetryableFetchError' || candidate.name === 'TypeError') {
    return 'Could not reach the server. Check your connection and try again.'
  }

  const message = candidate.message ?? ''
  const code = candidate.code ?? ''

  switch (code) {
    case '23505':
      return 'That name is already in use. Choose a different one.'
    case '23503':
      return 'This record is still referenced by other data, so it cannot be removed.'
    case '23514':
      return 'Some of the values are not allowed. Review the form and try again.'
    case '23P01':
      return message.includes('reassign')
        ? 'Cannot reassign: the target category already has an overlapping budget.'
        : 'An overlapping budget already exists for that period.'
    case '42501':
      return 'You do not have permission to do that.'
    case '22023':
    case '22007':
      return 'Some of the values are invalid. Review the form and try again.'
    case 'PGRST116':
      return 'The requested record was not found.'
    case 'PGRST202':
      return 'Account deletion is not enabled on this deployment yet.'
    case 'PGRST301':
    case 'PGRST302':
      return 'Your session expired. Please sign in again.'
    default:
      break
  }

  if (/row-level security|permission denied/i.test(message)) {
    return 'You do not have permission to do that.'
  }
  if (/duplicate key/i.test(message)) {
    return 'That name is already in use. Choose a different one.'
  }
  if (/violates foreign key/i.test(message)) {
    return 'This record is still referenced by other data, so it cannot be removed.'
  }
  if (/cannot reassign budgets/i.test(message)) {
    return 'Cannot reassign: the target category already has an overlapping budget.'
  }
  if (/overlapping budget/i.test(message)) {
    return 'An overlapping budget already exists for that period.'
  }
  if (/must cover exactly one calendar month/i.test(message)) {
    return 'A monthly budget must cover exactly one calendar month.'
  }
  if (/in use|assigned to/i.test(message) && /categor/i.test(message)) {
    return message
  }
  if (/Invalid login credentials/i.test(message)) {
    return 'Incorrect email or password.'
  }
  if (/Email not confirmed/i.test(message)) {
    return 'Confirm your email address before signing in. Check your inbox for the link.'
  }
  if (/Password should be at least/i.test(message)) {
    return 'Password must be at least 8 characters.'
  }
  if (/rate limit|too many requests/i.test(message)) {
    return 'Too many attempts. Wait a moment and try again.'
  }
  if (/Failed to fetch|NetworkError|fetch failed/i.test(message)) {
    return 'Could not reach the server. Check your connection and try again.'
  }

  return message || fallback
}

export function isPostgrestError(error: unknown): error is PostgrestError {
  return typeof error === 'object' && error !== null && 'code' in error && 'message' in error
}

/** True when the failure is a unique-constraint conflict on a name column. */
export function isDuplicateName(error: unknown): boolean {
  return isPostgrestError(error) && error.code === '23505'
}
