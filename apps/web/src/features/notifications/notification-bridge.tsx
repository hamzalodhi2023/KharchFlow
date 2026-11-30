import { useEffect, useRef } from 'react'
import { useAuth } from '@/features/auth/auth-context'
import { useSyncStatus } from '@/offline/context'
import { primeNotificationSound } from './sound'
import { pushNotification, setNotificationUser } from './store'

/**
 * Connects the notification store to the signed-in user and records sync
 * outcomes. It renders nothing. Sounds are primed on the first interaction,
 * which is the only reliable way to satisfy browser autoplay policies.
 */
export function NotificationBridge() {
  const { user } = useAuth()
  const status = useSyncStatus()
  const userId = user?.id ?? null
  const previous = useRef(status)

  useEffect(() => {
    setNotificationUser(userId)
  }, [userId])

  useEffect(() => {
    const before = previous.current
    previous.current = status

    if (status.phase === 'auth-required') {
      pushNotification({
        key: 'sync-auth-required',
        tone: 'warning',
        title: 'Sign in to finish syncing',
        message: status.error ?? 'Your session expired. Your changes are saved on this device.',
      })
      return
    }

    if (status.phase === 'error') {
      pushNotification({
        key: 'sync-failed',
        tone: 'error',
        title: 'Sync failed',
        message: status.error ?? 'Your changes are saved on this device and will retry automatically.',
      })
      return
    }

    if (status.phase === 'idle' && before.pending > 0 && status.pending === 0) {
      const count = before.pending
      pushNotification({
        title: 'Changes synced',
        tone: 'success',
        message: `${count} saved ${count === 1 ? 'change was' : 'changes were'} uploaded to your account.`,
      })
    }
  }, [status])

  useEffect(() => {
    const prime = () => {
      primeNotificationSound()
      window.removeEventListener('pointerdown', prime)
      window.removeEventListener('keydown', prime)
    }
    window.addEventListener('pointerdown', prime, { passive: true })
    window.addEventListener('keydown', prime)
    return () => {
      window.removeEventListener('pointerdown', prime)
      window.removeEventListener('keydown', prime)
    }
  }, [])

  return null
}
