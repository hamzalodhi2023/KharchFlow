import { useEffect, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAppLock } from '@/hooks/use-app-lock'
import { lockNow } from '@/lib/app-lock'
import { LockScreen } from './lock-screen'

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const
const CHECK_INTERVAL_MS = 10_000

/**
 * Gates the authenticated shell.
 *
 * Two independent triggers, both driven by the saved settings:
 *   1. inactivity — a timer compared against the last interaction;
 *   2. backgrounding — locking as soon as the document is hidden.
 *
 * When locked, children are unmounted (not merely covered), so protected markup
 * is not in the DOM and no query runs while locked. The React Query cache is
 * cleared as well, so an unlocked screen never shows another session's rows.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const { enabled, locked, config } = useAppLock()
  const client = useQueryClient()
  const autoLockMinutes = config?.autoLockMinutes ?? 0
  const lockOnBackground = config?.lockOnBackground ?? false

  useEffect(() => {
    // Clear cached rows at the moment of locking so nothing survives in memory.
    if (locked) client.clear()
  }, [locked, client])

  useEffect(() => {
    if (!enabled || locked) return
    if (autoLockMinutes <= 0) return

    let lastActivity = Date.now()
    const bump = () => {
      lastActivity = Date.now()
    }

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, bump, { passive: true })
    }

    const timer = window.setInterval(() => {
      if (Date.now() - lastActivity >= autoLockMinutes * 60_000) lockNow()
    }, CHECK_INTERVAL_MS)

    return () => {
      for (const event of ACTIVITY_EVENTS) window.removeEventListener(event, bump)
      window.clearInterval(timer)
    }
  }, [enabled, locked, autoLockMinutes])

  useEffect(() => {
    if (!enabled || locked || !lockOnBackground) return

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') lockNow()
    }
    // `pagehide` also covers iOS Safari bfcache and app switching, where
    // visibilitychange is not always delivered.
    const onPageHide = () => lockNow()

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [enabled, locked, lockOnBackground])

  if (enabled && locked) return <LockScreen />
  return <>{children}</>
}
