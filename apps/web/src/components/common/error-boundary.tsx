import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AppErrorBoundaryProps {
  children: ReactNode
  /** Reported for logging; the boundary itself never renders the raw stack. */
  onError?: (error: Error, info: ErrorInfo) => void
}

interface AppErrorBoundaryState {
  error: Error | null
}

/**
 * Last line of defence outside React Router: a crash while mounting the
 * providers or the router must not leave a blank page or React's developer
 * error screen behind. Route-level failures are handled by the router's own
 * `errorElement`; this catches everything else.
 */
export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  override state: AppErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info)
  }

  private reload = (): void => {
    window.location.reload()
  }

  private goHome = (): void => {
    window.location.assign('/dashboard')
  }

  override render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-5 py-10">
        <div className="w-full max-w-md rounded-card border border-line bg-surface p-6 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-canvas">
            <AlertTriangle className="size-5 text-ink-muted" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-ink">KharchFlow hit a problem</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            This screen could not be opened. Nothing stored on this device has been changed, and
            changes waiting to upload are still saved.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Button onClick={this.reload}>
              <RefreshCw className="size-4" aria-hidden="true" />
              Reload KharchFlow
            </Button>
            <button
              type="button"
              onClick={this.goHome}
              className="rounded-lg px-3 py-2 text-sm font-medium text-brand hover:underline"
            >
              Dashboard
            </button>
          </div>
          <details className="mt-5 text-start">
            <summary className="cursor-pointer text-xs text-ink-subtle">Technical details</summary>
            <p className="mt-2 break-words rounded-lg bg-canvas p-2 font-mono text-[11px] leading-relaxed text-ink-muted">
              {error.message}
            </p>
          </details>
        </div>
      </div>
    )
  }
}
