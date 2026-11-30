import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AlertTriangle } from 'lucide-react'
import { AuthProvider } from '@/features/auth/auth-context'
import { OfflineSyncProvider } from '@/offline/context'
import { NotificationBridge } from '@/features/notifications/notification-bridge'
import { AppErrorBoundary } from '@/components/common/error-boundary'
import { supabaseConfigError } from '@/lib/supabase'
import { ThemeProvider } from './providers/theme-provider'
import { QueryProvider } from './providers/query-provider'
import { router } from './router'

function ConfigNotice({ message }: { message: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center px-5">
      <div className="max-w-lg rounded-card border border-caution/30 bg-caution-soft p-6">
        <div className="flex items-center gap-2 text-caution">
          <AlertTriangle className="size-5" aria-hidden="true" />
          <h1 className="text-base font-semibold text-ink">Supabase is not configured</h1>
        </div>
        <p className="mt-2 text-sm text-ink-muted">{message}</p>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-surface p-3 text-xs text-ink">
          {'VITE_SUPABASE_URL=https://<project-ref>.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>'}
        </pre>
      </div>
    </div>
  )
}

export function App() {
  if (supabaseConfigError) {
    return (
      <ThemeProvider>
        <ConfigNotice message={supabaseConfigError} />
      </ThemeProvider>
    )
  }

  return (
    <ThemeProvider>
      <QueryProvider>
        <AuthProvider>
          <OfflineSyncProvider>
            <NotificationBridge />
            <AppErrorBoundary>
              <RouterProvider router={router} />
            </AppErrorBoundary>
            <Toaster
              position="top-right"
              richColors
              closeButton
              toastOptions={{ className: 'text-sm' }}
            />
          </OfflineSyncProvider>
        </AuthProvider>
      </QueryProvider>
    </ThemeProvider>
  )
}
