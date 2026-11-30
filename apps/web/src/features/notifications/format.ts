/** Relative time for notification rows, stable enough for tests. */
export function formatNotificationTime(
  iso: string,
  now: number = Date.now(),
): string {
  const time = new Date(iso).getTime()
  if (!Number.isFinite(time)) return ''

  const elapsed = Math.max(0, now - time)
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`

  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`

  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: new Date(iso).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric',
  })
}
