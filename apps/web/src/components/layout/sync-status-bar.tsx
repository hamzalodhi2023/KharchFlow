import { AlertTriangle, CheckCircle2, CloudOff, RefreshCw, UploadCloud } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useAuth } from '@/features/auth/auth-context'
import { useSyncStatus } from '@/offline/context'
import { syncNow } from '@/offline/sync'
import { Button } from '@/components/ui/button'

/**
 * One honest line about local data and uploads. It is deliberately part of the
 * page flow rather than a floating toast, so the state cannot be missed and can
 * never claim "synced" before Supabase confirmed every queued change.
 */
export function SyncStatusBar() {
  const status = useSyncStatus()
  const { user } = useAuth()

  const busy = status.phase === 'syncing'
  const hasFailure = status.failed > 0 || status.phase === 'error' || status.phase === 'auth-required'
  const isOffline = !status.online || status.phase === 'offline'

  if (!isOffline && !busy && !hasFailure && status.pending === 0) {
    if (!status.lastSyncedAt) return null
    return (
      <div
        className="mb-4 flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink-muted"
        role="status"
      >
        <CheckCircle2 className="size-3.5 shrink-0 text-positive" aria-hidden="true" />
        <span>All changes synced</span>
        <span className="text-ink-subtle">
          · last checked {new Date(status.lastSyncedAt).toLocaleTimeString()}
        </span>
      </div>
    )
  }

  const label = isOffline
    ? status.pending > 0
      ? `Offline — ${status.pending} ${status.pending === 1 ? 'change' : 'changes'} saved on this device`
      : 'Offline — showing your saved data'
    : busy
      ? `Syncing${status.pending > 0 ? ` ${status.pending} ${status.pending === 1 ? 'change' : 'changes'}` : ''}…`
      : hasFailure
        ? `${status.failed > 0 ? `${status.failed} ${status.failed === 1 ? 'change' : 'changes'} could not sync` : status.error ?? 'Sync needs attention'}`
        : `${status.pending} ${status.pending === 1 ? 'change' : 'changes'} waiting to sync`

  const Icon = isOffline ? CloudOff : hasFailure ? AlertTriangle : busy ? RefreshCw : UploadCloud

  return (
    <div
      className={cn(
        'mb-4 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs',
        hasFailure
          ? 'border-caution/30 bg-caution-soft text-caution'
          : isOffline
            ? 'border-line bg-canvas text-ink-muted'
            : 'border-brand/25 bg-brand-soft text-brand',
      )}
      role="status"
      aria-live="polite"
    >
      <Icon
        className={cn('size-3.5 shrink-0', busy && 'animate-spin')}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">{label}</span>
      {status.error && hasFailure ? (
        <span className="w-full text-[11px] text-ink-muted sm:w-auto">{status.error}</span>
      ) : null}
      {!isOffline && (status.pending > 0 || hasFailure) ? (
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2 text-[11px]"
          onClick={() => {
            if (user) void syncNow(user.id)
          }}
          disabled={busy}
        >
          Retry sync
        </Button>
      ) : null}
    </div>
  )
}
