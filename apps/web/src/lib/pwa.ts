/**
 * Progressive Web App support: install state and the static-only service worker.
 *
 * The browser fires `beforeinstallprompt` at most once per page load and only
 * when the app is installable, so the event is captured at startup (`initPwa`)
 * instead of inside the Settings card that shows the button. Everything here is
 * device state — no session, no financial data, nothing persisted.
 */

export type InstallPlatform =
  | 'ios'
  | 'safari-macos'
  | 'chromium-android'
  | 'chromium-desktop'
  | 'firefox-android'
  | 'unsupported'

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable'

export interface InstallState {
  /** A native install prompt was captured and can still be shown once. */
  canPrompt: boolean
  /** The app is already running as an installed app. */
  installed: boolean
  platform: InstallPlatform
  /** Whether this browser offers any install path at all. */
  supported: boolean
}

export interface InstallInstructions {
  title: string
  steps: string[]
}

/** The subset of the non-standard event we rely on. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const STANDALONE_QUERY = '(display-mode: standalone)'

const MANUAL_INSTRUCTIONS: Record<Exclude<InstallPlatform, 'unsupported'>, InstallInstructions> = {
  ios: {
    title: 'Add to Home Screen on iPhone or iPad',
    steps: [
      'Open KharchFlow in Safari.',
      'Tap the Share button in the toolbar.',
      'Scroll down and choose Add to Home Screen.',
      'Tap Add — KharchFlow appears on your Home Screen like any other app.',
    ],
  },
  'chromium-android': {
    title: 'Install on Android',
    steps: [
      'Open KharchFlow in Chrome.',
      'Tap the ⋮ menu in the top-right corner.',
      'Choose Add to Home screen (or Install app).',
      'Confirm with Install.',
    ],
  },
  'chromium-desktop': {
    title: 'Install on Windows, Linux, macOS or ChromeOS',
    steps: [
      'Look for the install icon in the address bar.',
      'If it is hidden, open the browser menu (⋮) and choose Install KharchFlow, or Apps → Install this site as an app.',
      'Confirm with Install — KharchFlow opens in its own window.',
    ],
  },
  'safari-macos': {
    title: 'Add to Dock on macOS',
    steps: [
      'Open KharchFlow in Safari 17 or later.',
      'Choose File → Add to Dock.',
      'Confirm with Add.',
    ],
  },
  'firefox-android': {
    title: 'Add to Home screen on Android',
    steps: [
      'Open KharchFlow in Firefox for Android.',
      'Open the ⋮ menu and choose Add to Home screen.',
      'Confirm with Add.',
    ],
  },
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let installedFlag = false
let initialised = false
let snapshot: InstallState | null = null
let snapshotKey = ''
const listeners = new Set<() => void>()

/**
 * Identify the platform from the user agent. iOS reports iPadOS as "MacIntel"
 * with touch support, so both signals are checked.
 */
export function detectInstallPlatform(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0,
): InstallPlatform {
  const isIpadOs = platform === 'MacIntel' && maxTouchPoints > 1
  if (/iPhone|iPad|iPod/i.test(userAgent) || isIpadOs) return 'ios'

  const isFirefox = /Firefox\/|FxiOS\//.test(userAgent)
  if (isFirefox) return /Android/i.test(userAgent) ? 'firefox-android' : 'unsupported'

  if (/Android/i.test(userAgent)) return 'chromium-android'
  if (/Chrome\/|Chromium\/|Edg\//.test(userAgent)) return 'chromium-desktop'
  if (/Safari\//.test(userAgent)) return 'safari-macos'
  return 'unsupported'
}

export function manualInstallInstructions(platform: InstallPlatform): InstallInstructions | null {
  return platform === 'unsupported' ? null : MANUAL_INSTRUCTIONS[platform]
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone
  return window.matchMedia(STANDALONE_QUERY).matches || iosStandalone === true
}

/**
 * Build (or reuse) the snapshot `useSyncExternalStore` reads. The cache key keeps
 * the object identical between renders unless something installation-related
 * actually changed, which is what React requires to avoid a render loop.
 */
export function getInstallState(): InstallState {
  const platform = detectInstallPlatform(
    window.navigator.userAgent,
    window.navigator.platform,
    window.navigator.maxTouchPoints,
  )
  const installed = installedFlag || isStandalone()
  const key = `${platform}:${deferredPrompt !== null}:${installed}`

  if (!snapshot || key !== snapshotKey) {
    snapshot = {
      canPrompt: deferredPrompt !== null,
      installed,
      platform,
      supported: platform !== 'unsupported',
    }
    snapshotKey = key
  }

  return snapshot
}

export function subscribeToInstallState(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function refresh(): void {
  snapshot = null
  for (const listener of listeners) listener()
}

/**
 * Show the native install dialog. The captured event is single-use, so it is
 * dropped before `prompt()` so a double click cannot open it twice.
 */
export async function promptInstall(): Promise<InstallOutcome> {
  const prompt = deferredPrompt
  if (!prompt) return 'unavailable'

  deferredPrompt = null
  try {
    await prompt.prompt()
    const { outcome } = await prompt.userChoice
    if (outcome === 'accepted') installedFlag = true
    return outcome
  } finally {
    refresh()
  }
}

/**
 * Attach the install listeners and register the service worker. Idempotent, and
 * safe to call on every load: it runs once before React renders (see main.tsx).
 */
export function initPwa(): void {
  if (initialised || typeof window === 'undefined') return
  initialised = true

  window.addEventListener('beforeinstallprompt', (event) => {
    // Suppress the browser's own mini-infobar; Settings is the entry point.
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    refresh()
  })

  window.addEventListener('appinstalled', () => {
    installedFlag = true
    deferredPrompt = null
    refresh()
  })

  window.matchMedia(STANDALONE_QUERY).addEventListener('change', (event) => {
    installedFlag = event.matches
    refresh()
  })

  registerServiceWorker()
}

/**
 * Register the static-asset service worker in production builds only: a warm
 * cache in development would serve stale modules while Vite hot-reloads.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  window.addEventListener('load', () => {
    // `updateViaCache: 'none'` makes the browser revalidate sw.js itself, so a
    // new deployment is noticed even behind an intermediary cache.
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
      // Offline support and installability are enhancements; a failed
      // registration must never affect the app itself.
    })
  })
}
