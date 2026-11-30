import type { ReactNode } from 'react'
import { useAppLock } from '@/hooks/use-app-lock'
import { LockScreen } from './lock-screen'

/**
 * Shows the lock screen instead of the app shell while App Lock is enabled and
 * locked. While locked, no layout, query or financial row is mounted, so nothing
 * sensitive is rendered or fetched.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const { enabled, locked } = useAppLock()

  if (enabled && locked) return <LockScreen />

  return <>{children}</>
}
