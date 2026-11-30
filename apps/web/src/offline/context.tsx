import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { useAuth } from '@/features/auth/auth-context'
import { hydrateMirror, refreshCounts, syncNow } from './sync'
import { getSyncStatus, subscribeToSyncStatus, updateSyncStatus, type SyncStatus } from './status'

const RETRY_INTERVAL_MS = 30_000

/**
 * Wires the sync engine to the signed-in user and the browser's connectivity.
 * Rendering never blocks on it: reads fall back to the mirror immediately.
 */
export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id ?? null

  useEffect(() => {
    if (!userId) return

    void hydrateMirror(userId)

    const handleOnline = () => {
      updateSyncStatus({ online: true })
      void syncNow(userId)
    }
    const handleOffline = () => {
      updateSyncStatus({ online: false, phase: 'offline', error: null })
    }
    const handleFocus = () => {
      if (navigator.onLine && getSyncStatus().pending > 0) void syncNow(userId)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleFocus)

    const timer = window.setInterval(() => {
      if (!navigator.onLine) return
      if (getSyncStatus().pending > 0) void syncNow(userId)
      else void refreshCounts(userId)
    }, RETRY_INTERVAL_MS)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleFocus)
      window.clearInterval(timer)
    }
  }, [userId])

  return <>{children}</>
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribeToSyncStatus, getSyncStatus, getSyncStatus)
}
