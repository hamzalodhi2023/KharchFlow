/**
 * Sync status store consumed with useSyncExternalStore.
 *
 * The app shows one honest line: offline, how many changes are waiting, whether
 * a sync is running, whether it finished, or whether something failed. Nothing
 * is ever reported as "synced" before Supabase confirmed it.
 */

export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'auth-required' | 'error'

export interface SyncStatus {
  online: boolean
  phase: SyncPhase
  pending: number
  failed: number
  lastSyncedAt: string | null
  error: string | null
}

const initial: SyncStatus = {
  online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  phase: typeof navigator === 'undefined' || navigator.onLine !== false ? 'idle' : 'offline',
  pending: 0,
  failed: 0,
  lastSyncedAt: null,
  error: null,
}

let state: SyncStatus = initial
const listeners = new Set<() => void>()

export function getSyncStatus(): SyncStatus {
  return state
}

export function subscribeToSyncStatus(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function updateSyncStatus(patch: Partial<SyncStatus>): void {
  const next: SyncStatus = { ...state, ...patch }
  if (!next.online) next.phase = next.phase === 'syncing' ? 'syncing' : 'offline'
  state = next
  for (const listener of listeners) listener()
}

export function resetSyncStatusForTests(): void {
  state = { ...initial }
  for (const listener of listeners) listener()
}
