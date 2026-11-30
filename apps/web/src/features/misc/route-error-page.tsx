import { useCallback, useSyncExternalStore, type ReactNode } from 'react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { clearReloadAttempt, reloadApp, RouteChunkError } from '@/lib/route-chunk'

function subscribeToConnectivity(listener: () => void): () => void {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeToConnectivity,
    () => navigator.onLine,
    () => true,
  )
}

/**
 * One retry rule for every screen below: a manual retry clears the automatic
 * reload guard and navigates, so the user — never the page itself — decides
 * when to try again.
 */
function useRetry(route: string) {
  const online = useOnline()
  const retry = useCallback(() => {
    if (navigator.onLine === false) return
    clearReloadAttempt(route)
    reloadApp()
  }, [route])
  return { online, retry }
}

function RecoveryFrame(props: {
  icon: ReactNode
  title: string
  body: ReactNode
  action: ReactNode
  details?: string
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-5 py-10">
      <div className="w-full max-w-md rounded-card border border-line bg-surface p-6 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-canvas">
          {props.icon}
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">{props.title}</h1>
        <div className="mt-2 text-sm leading-relaxed text-ink-muted">{props.body}</div>
        <div className="mt-5 flex justify-center">{props.action}</div>
        {props.details ? (
          <details className="mt-5 text-left">
            <summary className="cursor-pointer text-xs text-ink-subtle">Technical details</summary>
            <p className="mt-2 break-words rounded-lg bg-canvas p-2 font-mono text-[11px] leading-relaxed text-ink-muted">
              {props.details}
            </p>
          </details>
        ) : null}
      </div>
    </div>
  )
}

/** The requested route chunk lives only on the server and the network is down. */
function OfflineRecovery({ route }: { route: string }) {
  const { online, retry } = useRetry(route)

  return (
    <RecoveryFrame
      icon={<WifiOff className="size-5 text-ink-muted" aria-hidden="true" />}
      title="You are offline"
      body={
        <>
          This part of SpendWise has not been downloaded to this device yet, and there is no
          connection to fetch it. Everything you saved locally — including changes still waiting to
          upload — is safe.
        </>
      }
      action={
        <Button onClick={retry} disabled={!online}>
          <RefreshCw className="size-4" aria-hidden="true" />
          {online ? 'Try again' : 'Waiting for a connection…'}
        </Button>
      }
    />
  )
}

/** The page in this tab is from an older deployment than the server. */
function StaleRecovery({ route, details }: { route: string; details?: string }) {
  const { retry } = useRetry(route)

  return (
    <RecoveryFrame
      icon={<AlertTriangle className="size-5 text-ink-muted" aria-hidden="true" />}
      title="SpendWise was updated"
      body="This page was loaded from an older version of the app and one of its files is no longer
        available. Reloading fetches the current version; nothing saved on this device is affected."
      action={
        <Button onClick={retry}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Reload SpendWise
        </Button>
      }
      details={details}
    />
  )
}

/**
 * Root `errorElement` for the router: every lazy route failure, loader error
 * and rendering error lands here, so users never see React's developer error
 * screen and their local data is never touched.
 */
export function RouteErrorPage() {
  const error = useRouteError()
  const route = error instanceof RouteChunkError ? error.route : 'unknown'
  const details = error instanceof Error ? error.message : undefined

  if (error instanceof RouteChunkError && error.reason === 'offline') {
    return <OfflineRecovery route={route} />
  }

  if (error instanceof RouteChunkError && error.reason === 'stale') {
    return <StaleRecovery route={route} details={details} />
  }

  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <RecoveryFrame
        icon={<AlertTriangle className="size-5 text-ink-muted" aria-hidden="true" />}
        title="Page not found"
        body="That address does not belong to any part of SpendWise."
        action={<Link to="/dashboard">Go to the dashboard</Link>}
      />
    )
  }

  return (
    <RecoveryFrame
      icon={<AlertTriangle className="size-5 text-ink-muted" aria-hidden="true" />}
      title="Something went wrong"
      body={
        <>
          This screen could not be opened. Your accounts, transactions and any unsynced changes on
          this device are untouched.
        </>
      }
      action={
        <>
          <Button onClick={reloadApp}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Reload SpendWise
          </Button>
          <Link
            to="/dashboard"
            className="inline-flex items-center rounded-lg px-3 py-2 text-sm font-medium text-brand hover:underline"
          >
            Dashboard
          </Link>
        </>
      }
      details={details}
    />
  )
}
