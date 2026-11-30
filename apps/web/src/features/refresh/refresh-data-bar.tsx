import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { useSyncStatus } from '@/offline/context'
import { refreshData } from './refresh-data'

function lastRefreshedLabel(iso: string | null): string {
  if (!iso) return 'Not refreshed yet'
  const date = new Date(iso)
  return `Last refreshed ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

/** Footer control on every page: one genuine refresh from Supabase. */
export function RefreshDataBar() {
  const { user } = useAuth()
  const status = useSyncStatus()
  const client = useQueryClient()
  const [isRefreshing, setIsRefreshing] = useState(false)

  const handleRefresh = async () => {
    if (!user || isRefreshing) return
    setIsRefreshing(true)
    try {
      const result = await refreshData(user.id, client)
      if (result.outcome === 'updated' || result.outcome === 'unchanged') toast.success(result.message)
      else if (result.outcome === 'offline') toast.warning(result.message)
      else toast.error(result.message)
    } catch {
      toast.error('Could not refresh your data. Check your connection and try again.')
    } finally {
      setIsRefreshing(false)
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-xs text-ink-muted">
        <p>{lastRefreshedLabel(status.lastSyncedAt)}</p>
        {!status.online ? <p className="mt-0.5 text-ink-subtle">You are offline — showing saved data.</p> : null}
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => void handleRefresh()}
        isLoading={isRefreshing}
        disabled={isRefreshing || !user}
        leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
        className="w-full sm:w-auto"
      >
        {isRefreshing ? 'Refreshing…' : 'Refresh data'}
      </Button>
    </div>
  )
}
