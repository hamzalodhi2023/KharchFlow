/**
 * Browser notification capability, reported honestly.
 *
 * Web pages cannot schedule a notification for a future date. A reminder is
 * only delivered while the app is open (or being opened), through the
 * Notification API when permission was granted, and through the in-app
 * notification centre otherwise. Nothing here claims background delivery: the
 * UI repeats this limitation wherever it offers the permission prompt.
 */

export type NotificationCapability = 'unsupported' | 'default' | 'granted' | 'denied'

export function notificationCapability(): NotificationCapability {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  const permission = window.Notification.permission
  if (permission === 'granted' || permission === 'denied') return permission
  return 'default'
}

export async function requestNotificationPermission(): Promise<NotificationCapability> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  try {
    const permission = await window.Notification.requestPermission()
    return permission === 'granted' || permission === 'denied' ? permission : 'default'
  } catch {
    return 'default'
  }
}

/**
 * Show a system notification when allowed. `tag` is the reminder key, so the
 * browser itself collapses repeats of the same bill cycle.
 */
export function showBrowserNotification(title: string, body: string, tag: string): void {
  if (notificationCapability() !== 'granted') return
  try {
    new window.Notification(title, { body, tag, icon: '/icons/icon-192.png' })
  } catch {
    // Some platforms only allow notifications from a service worker; the
    // in-app notification is still there.
  }
}
