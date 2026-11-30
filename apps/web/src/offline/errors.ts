/** Transport/auth/duplicate classification shared by the offline modules. */

export function isOffline(): boolean {
  return typeof navigator === 'undefined' ? false : navigator.onLine === false
}

export function isNetworkError(error: unknown): boolean {
  if (isOffline()) return true
  if (!error || typeof error !== 'object') return false
  const value = error as { name?: string; message?: string; code?: string; details?: string }
  const message = `${value.message ?? ''} ${value.details ?? ''}`
  if (value.name === 'TypeError') return true
  if (value.code === 'NETWORK_ERROR' || value.code === 'ECONNREFUSED') return true
  return /Failed to fetch|NetworkError|Load failed|fetch failed|network error|timed? ?out|ERR_NETWORK|offline/i.test(
    message,
  )
}

export function isAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const value = error as { message?: string; code?: string; status?: number }
  if (value.status === 401) return true
  if (value.code === 'PGRST301' || value.code === '401') return true
  return /JWT|session has expired|not authenticated|invalid claim|refresh token/i.test(
    `${value.message ?? ''}`,
  )
}

export function isDuplicateError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const value = error as { code?: string; message?: string }
  if (value.code === '23505') return true
  return /duplicate key value/i.test(`${value.message ?? ''}`)
}

/** 42883 = function missing, PGRST202 = unknown RPC in PostgREST. */
export function isMissingFunctionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const value = error as { code?: string; message?: string }
  if (value.code === '42883' || value.code === 'PGRST202') return true
  return /could not find the function|function .* does not exist/i.test(`${value.message ?? ''}`)
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message ?? 'Unknown error')
  }
  return 'Unknown error'
}

export function newId(): string {
  const engine = globalThis.crypto
  if (engine && typeof engine.randomUUID === 'function') return engine.randomUUID()
  const bytes = new Uint8Array(16)
  ;(engine ?? globalThis.crypto).getRandomValues(bytes)
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function nowIso(): string {
  return new Date().toISOString()
}
