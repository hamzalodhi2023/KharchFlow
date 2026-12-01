import { useCallback, type ReactNode } from 'react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'
import { AlertTriangle, Home, RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/lib/use-online'
import { asRouteChunkError, clearReloadAttempt, reloadApp } from '@/lib/route-chunk'

/**
 * A manual retry always clears the automatic reload guard, so the user — never
 * the page itself — decides when to try once more.
 */
function useRetry() {
  const online = useOnline()
  const retry = useCallback(() => {
    if (navigator.onLine === false) return
    clearReloadAttempt()
    reloadApp()
  }, [])
  return { online, retry }
}

/** The way out of every non-fatal state: back into the app's own home screen. */
function HomeLink() {
  return (
    <Link
      to="/dashboard"
      className="inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-brand hover:underline"
    >
      <Home className="size-4" aria-hidden="true" />
      Return home
    </Link>
  )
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
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{props.action}</div>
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
function OfflineRecovery() {
  const { online, retry } = useRetry()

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
        <>
          <Button onClick={retry} disabled={!online}>
            <RefreshCw className="size-4" aria-hidden="true" />
            {online ? 'Try again' : 'Waiting for a connection…'}
          </Button>
          <HomeLink />
        </>
      }
    />
  )
}

/** The page in this tab is from an older deployment than the server. */
function StaleRecovery({ details }: { details?: string }) {
  const { retry } = useRetry()

  return (
    <RecoveryFrame
      icon={<AlertTriangle className="size-5 text-ink-muted" aria-hidden="true" />}
      title="SpendWise was updated"
      body="This page was loaded from an older version of the app and one of its files is no longer
        available. Reloading fetches the current version; nothing saved on this device is affected."
      action={
        <>
          <Button onClick={retry}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Reload SpendWise
          </Button>
          <HomeLink />
        </>
      }
      details={details}
    />
  )
}

/** The host could not be reached at all, so reloading would only fail again. */
function UnreachableRecovery({ details }: { details?: string }) {
  const { online, retry } = useRetry()

  return (
    <RecoveryFrame
      icon={<WifiOff className="size-5 text-ink-muted" aria-hidden="true" />}
      title="SpendWise cannot be reached"
      body={
        <>
          The server did not answer, so this page could not be downloaded. Your saved data on this
          device is untouched. Check your connection and try again, or go back to a screen that is
          already stored on this device.
        </>
      }
      action={
        <>
          <Button onClick={retry} disabled={!online}>
            <RefreshCw className="size-4" aria-hidden="true" />
            {online ? 'Try again' : 'Waiting for a connection…'}
          </Button>
          <HomeLink />
        </>
      }
      details={details}
    />
  )
}

/** The server is reachable and serving this build, but the file is missing. */
function UnavailableRecovery({ details }: { details?: string }) {
  const { retry } = useRetry()

  return (
    <RecoveryFrame
      icon={<AlertTriangle className="size-5 text-ink-muted" aria-hidden="true" />}
      title="This screen could not be loaded"
      body="SpendWise is running the version the server is serving, but one of this screen's files
        is missing. Nothing saved on this device was affected."
      action={
        <>
          <Button onClick={retry}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
          <HomeLink />
        </>
      }
      details={details}
    />
  )
}

/**
 * Root `errorElement` for the router: every lazy route failure, loader error
 * and rendering error lands here, so users never see React Router's default
 * error screen and their local data is never touched.
 *
 * Chunk failures that escaped `loadRouteChunk` (a nested lazy import, for
 * example) are normalised here, so they get the same recovery screen instead of
 * the generic branch.
 */
export function RouteErrorPage() {
  const error = useRouteError()
  const chunkError = asRouteChunkError(error)
  const details =
    (chunkError ?? (error instanceof Error ? error : undefined))?.message ?? undefined

  if (chunkError?.reason === 'offline') {
    return <OfflineRecovery />
  }

  if (chunkError?.reason === 'stale') {
    return <StaleRecovery details={details} />
  }

  if (chunkError?.reason === 'unreachable') {
    return <UnreachableRecovery details={details} />
  }

  if (chunkError?.reason === 'unavailable') {
    return <UnavailableRecovery details={details} />
  }

  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <RecoveryFrame
        icon={<AlertTriangle className="size-5 text-ink-muted" aria-hidden="true" />}
        title="Page not found"
        body="That address does not belong to any part of SpendWise."
        action={<HomeLink />}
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
          <HomeLink />
        </>
      }
      details={details}
    />
  )
}
