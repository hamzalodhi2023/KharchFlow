import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, MailCheck, ShieldAlert } from 'lucide-react'
import { Button, buttonStyles } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { LoadingState } from '@/components/common/loading-state'
import { initialAuthHashParams, supabase } from '@/lib/supabase'
import { describeError } from '@/lib/errors'
import { resendConfirmation } from '../api'
import { safeNextPath } from '../redirects'
import { useAuth } from '../auth-context'
import { AuthShell } from '../components/auth-shell'

function readHashParams(): URLSearchParams {
  if (typeof window === 'undefined') return new URLSearchParams()
  return new URLSearchParams(window.location.hash.replace(/^#/, ''))
}

function friendlyLinkError(code: string | null, description: string | null): string {
  switch (code) {
    case 'otp_expired':
      return 'This link has expired or was already used. Request a new email and open the newest link.'
    case 'access_denied':
      return description || 'This link is no longer valid. Request a new email and try again.'
    default:
      if (description && /expired|invalid|already/i.test(description)) {
        return 'This link has expired or was already used. Request a new email and open the newest link.'
      }
      return description || 'This link is not valid. Request a new email and try again.'
  }
}

/**
 * Landing point for every Supabase email link (signup confirmation and password
 * recovery). It exchanges a PKCE `code` when present, waits for the implicit
 * hash session otherwise, and turns expired or reused links into a clear message
 * with an option to request a fresh email instead of a dead end.
 */
export function AuthCallbackPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { status } = useAuth()

  // The client clears the fragment once it establishes the session, so fall
  // back to the snapshot taken before it ran.
  const hashParams = initialAuthHashParams.size > 0 ? initialAuthHashParams : readHashParams()
  const errorCode = params.get('error_code') ?? hashParams.get('error_code')
  const errorDescription = params.get('error_description') ?? hashParams.get('error_description')
  const genericError = params.get('error')
  const code = params.get('code')
  // Supabase tags recovery links with type=recovery in the query or fragment.
  const isRecovery = params.get('type') === 'recovery' || hashParams.get('type') === 'recovery'
  const next = safeNextPath(isRecovery ? '/reset-password' : params.get('next'))

  const [exchangeError, setExchangeError] = useState<string | null>(null)
  const [exchanging, setExchanging] = useState(Boolean(code))

  useEffect(() => {
    if (!code) return
    let active = true
    setExchanging(true)
    void supabase.auth
      .exchangeCodeForSession(code)
      .then(({ error }) => {
        if (!active) return
        if (error) setExchangeError(describeError(error, 'This link could not be verified.'))
      })
      .finally(() => {
        if (active) setExchanging(false)
      })
    return () => {
      active = false
    }
  }, [code])

  useEffect(() => {
    if (errorCode || genericError || exchangeError) return
    if (status === 'authenticated') {
      navigate(next, { replace: true })
    }
  }, [status, next, navigate, errorCode, genericError, exchangeError])

  const failure =
    errorCode || genericError || exchangeError
      ? friendlyLinkError(errorCode ?? genericError, errorDescription ?? exchangeError)
      : null

  if (failure) {
    return <LinkFailure message={failure} isRecovery={isRecovery} />
  }

  if (exchanging || status === 'loading' || status === 'authenticated') {
    return (
      <div className="flex min-h-dvh items-center justify-center px-5">
        <LoadingState
          label={isRecovery ? 'Checking your reset link…' : 'Verifying your email…'}
        />
      </div>
    )
  }

  return (
    <LinkFailure
      message="This link is not valid. Confirm the email address on your account by requesting a new link."
      isRecovery={isRecovery}
    />
  )
}

const RESEND_COOLDOWN_SECONDS = 60

function LinkFailure({ message, isRecovery }: { message: string; isRecovery: boolean }) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const resend = async () => {
    if (!email || sending || cooldown > 0) return
    setError(null)
    setSending(true)
    try {
      await resendConfirmation(email.trim())
      setSent(true)
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (sendError) {
      setError(describeError(sendError, 'Could not send the email. Try again in a moment.'))
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthShell
      title={isRecovery ? 'Reset link not valid' : 'Email link not valid'}
      description={
        isRecovery
          ? 'Password reset links can only be used once.'
          : 'Confirmation links expire after a short time and only work once.'
      }
      footer={
        <Link to="/sign-in" className="font-medium text-brand hover:underline">
          Back to sign in
        </Link>
      }
    >
      <div className="rounded-xl border border-caution/30 bg-caution-soft p-5">
        <div className="flex items-center gap-2 text-caution">
          <ShieldAlert className="size-5" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink">
            {isRecovery ? 'Request a new reset link' : 'Request a new confirmation email'}
          </p>
        </div>
        <p className="mt-2 text-sm text-ink-muted">{message}</p>
      </div>

      {isRecovery ? (
        <Link to="/forgot-password" className={buttonStyles({ className: 'mt-4 w-full' })}>
          Send a new reset link
        </Link>
      ) : (
        <div className="mt-4 space-y-3">
          {error ? (
            <div
              className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical"
              role="alert"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{error}</p>
            </div>
          ) : null}

          {sent ? (
            <div className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-brand">
                <MailCheck className="size-5" aria-hidden="true" />
                <p className="text-sm font-semibold text-ink">A new link is on its way</p>
              </div>
              <p className="mt-2 text-sm text-ink-muted">
                Check your inbox and open the newest email. Older links stay invalid.
              </p>
            </div>
          ) : null}

          <Field
            label="Email address"
            htmlFor="resend-email"
            hint="Use the address you signed up with."
          >
            <Input
              id="resend-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={sending}
            />
          </Field>

          <Button
            variant="outline"
            className="w-full"
            onClick={() => void resend()}
            isLoading={sending}
            disabled={!email.trim() || sent || cooldown > 0}
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend confirmation email'}
          </Button>
        </div>
      )}
    </AuthShell>
  )
}
