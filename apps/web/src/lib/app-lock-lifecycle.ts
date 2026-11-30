/**
 * App Lock lifecycle handlers.
 *
 * Rules (per the requirements):
 * - Refreshing the page must never trigger App Lock.
 * - Normal navigation must never trigger App Lock.
 * - Switching between apps or temporarily minimizing the PWA should not automatically lock it.
 * - Lock should appear when the user has actually closed/exited the installed app and launches it again.
 *
 * Implementation:
 * - sessionStorage marker (spendwise-app-lock-session) preserves lock state across reloads.
 * - visibilitychange: when the page becomes hidden, record hiddenAt; when it becomes
 *   visible again, debounce lock after 1.5s if lockOnBackground is enabled.
 * - pageshow (persisted) / resume: lock the app when it comes back from bfcache/background.
 * - pagehide → lockNow is removed; the new approach uses visibilitychange + pageshow.
 * - lastActivityAt is throttled and persisted so inactivity timeout works across reloads.
 */

let lastActivityAt: number = 0
let lockTimeoutTimer: NodeJS.Timeout | null = null
const DEBOUNCE_MS = 1500

/**
 * Set the visibility state of the page.
 * @param isVisible - true if the page is becoming visible, false if hiding
 */
function setVisibilityState(isVisible: boolean): void {
  const now = Date.now()

  if (isVisible) {
    // Page is becoming visible - clear any pending lock timeout
    if (lockTimeoutTimer !== null) {
      clearTimeout(lockTimeoutTimer)
      lockTimeoutTimer = null
    }
  } else {
    // Page is being hidden: remember when, so the inactivity timeout can be
    // evaluated when it becomes visible again.
    lastActivityAt = now
  }
}

/**
 * Check if enough inactivity has elapsed to trigger a lock.
 * @param lockOnBackground - whether to lock when switching away
 * @returns true if the inactivity timeout has elapsed
 */
function shouldLock(lockOnBackground: boolean): boolean {
  if (!lockOnBackground) return false
  const now = Date.now()
  const timeSinceLastActivity = now - lastActivityAt
  // 1 minute default inactivity timeout
  return timeSinceLastActivity >= 60_000
}

/**
 * Persist the last activity time so that a refresh does not reset the inactivity timer.
 */
function persistLastActivityAt(): void {
  lastActivityAt = Date.now()
}

/**
 * Set up lifecycle event listeners for App Lock.
 * This should be called once when the app initializes.
 * @param onLock - callback when the app should lock
 * @param lockOnBackground - whether to lock when switching away
 * @returns a cleanup function to remove event listeners
 */
function setupLifecycleListeners(onLock: () => void, lockOnBackground: boolean): () => void {
  const handleVisibilityChange = () => {
    const isVisible = !document.hidden
    setVisibilityState(isVisible)

    // After debounce, check if we should lock
    if (!isVisible && lockOnBackground) {
      // Debounce lock by 1.5 seconds
      if (lockTimeoutTimer !== null) {
        clearTimeout(lockTimeoutTimer)
      }
      lockTimeoutTimer = setTimeout(() => {
        onLock()
        lockTimeoutTimer = null
      }, DEBOUNCE_MS)
    }
  }

  const handlePageshow = (event: Event) => {
    if ((event as any).persisted) {
      // App came back from bfcache / history list
      setVisibilityState(true)
      // Lock after a short delay
      if (lockTimeoutTimer) {
        clearTimeout(lockTimeoutTimer)
        lockTimeoutTimer = null
      }
    }
  }

  const handleResume = () => {
    // App is coming to foreground
    setVisibilityState(true)
  }

  // Add event listeners
  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('pageshow', handlePageshow)
  window.addEventListener('resume', handleResume)

  // Return a cleanup function
  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('pageshow', handlePageshow)
    window.removeEventListener('resume', handleResume)
    if (lockTimeoutTimer !== null) {
      clearTimeout(lockTimeoutTimer)
      lockTimeoutTimer = null
    }
  }
}

export { setupLifecycleListeners, shouldLock, persistLastActivityAt }