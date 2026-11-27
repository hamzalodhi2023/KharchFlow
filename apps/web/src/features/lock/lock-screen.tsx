import { useEffect, useId, useRef, useState } from 'react'
import { Fingerprint, KeyRound, Loader2, LockKeyhole, ShieldAlert } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Brand } from '@/components/common/brand'
import { Button } from '@/components/ui/button'
import { FieldError, Input } from '@/components/ui/input'
import { signOut } from '@/features/auth/api'
import { useAppLock } from '@/hooks/use-app-lock'
import {
  isPlatformBiometricAvailable,
  unlockNow,
  verifyAppLockPin,
  verifyPlatformBiometric,
} from '@/lib/app-lock'
import { describeError } from '@/lib/errors'

const MAX_ATTEMPTS = 5
const COOLDOWN_MS = 30_000

/**
 * Full-screen privacy screen shown in place of the authenticated shell. While
 * it is mounted the app layout and every data component are unmounted, so no
 * financial record is rendered or fetched.
 */
export function LockScreen() {
  const { config } = useAppLock()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [biometricAvailable, setBiometricAvailable] = useState(false)
  const [isBiometricPending, setIsBiometricPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const pinId = useId()
  const navigate = useNavigate()
  const client = useQueryClient()

  const biometricEnrolled = Boolean(config?.biometricCredentialId)
  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000))
  const isCoolingDown = cooldownLeft > 0

  useEffect(() => {
    void isPlatformBiometricAvailable().then(setBiometricAvailable)
  }, [])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!isCoolingDown) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [isCoolingDown])

  const registerFailure = (message: string) => {
    const nextAttempts = attempts + 1
    setAttempts(nextAttempts)
    setError(message)
    if (nextAttempts >= MAX_ATTEMPTS) {
      setCooldownUntil(Date.now() + COOLDOWN_MS)
      setNow(Date.now())
      setAttempts(0)
      setError(`Too many attempts. Try again in ${COOLDOWN_MS / 1000} seconds.`)
    }
  }

  const submitPin = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isPending || isCoolingDown) return
    setError(null)
    setIsPending(true)
    try {
      const ok = await verifyAppLockPin(pin)
      if (ok) {
        setPin('')
        unlockNow()
        return
      }
      setPin('')
      registerFailure('That PIN is not correct.')
      inputRef.current?.focus()
    } catch (pinError) {
      setError(describeError(pinError, 'Could not check the PIN.'))
    } finally {
      setIsPending(false)
    }
  }

  const useBiometric = async () => {
    if (isBiometricPending || isCoolingDown) return
    setError(null)
    setIsBiometricPending(true)
    try {
      const ok = await verifyPlatformBiometric()
      if (ok) unlockNow()
      else setError('Device verification did not complete. Use your PIN instead.')
    } finally {
      setIsBiometricPending(false)
    }
  }

  const handleSignOut = async () => {
    try {
      await signOut()
      client.clear()
      navigate('/sign-in', { replace: true })
    } catch (signOutError) {
      toast.error(describeError(signOutError, 'Could not sign out.'))
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm rounded-card border border-line bg-surface p-6 shadow-card">
        <div className="flex flex-col items-center text-center">
          <span className="rounded-2xl bg-brand-soft p-3 text-brand">
            <LockKeyhole className="size-6" aria-hidden="true" />
          </span>
          <h1 className="mt-3 text-lg font-semibold text-ink">SpendWise is locked</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Unlock to see your accounts, transactions and budgets.
          </p>
        </div>

        <form onSubmit={(event) => void submitPin(event)} className="mt-5 space-y-3" noValidate>
          <label htmlFor={pinId} className="block text-sm font-medium text-ink">
            PIN
          </label>
          <Input
            id={pinId}
            ref={inputRef}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9]*"
            maxLength={8}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
            invalid={Boolean(error)}
            disabled={isPending || isCoolingDown}
            aria-describedby={error ? `${pinId}-error` : undefined}
            className="h-12 text-center text-lg tracking-[0.4em]"
            placeholder="••••"
          />
          <FieldError>{error}</FieldError>

          <Button
            type="submit"
            className="w-full"
            size="lg"
            isLoading={isPending}
            disabled={pin.length < 4 || isCoolingDown}
            leftIcon={<KeyRound className="size-4" aria-hidden="true" />}
          >
            {isCoolingDown ? `Try again in ${cooldownLeft}s` : 'Unlock'}
          </Button>
        </form>

        {biometricEnrolled && biometricAvailable ? (
          <Button
            variant="outline"
            className="mt-2 w-full"
            size="lg"
            onClick={() => void useBiometric()}
            disabled={isBiometricPending || isCoolingDown}
            leftIcon={
              isBiometricPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Fingerprint className="size-4" aria-hidden="true" />
              )
            }
          >
            Use fingerprint or face
          </Button>
        ) : null}

        <div className="mt-5 flex items-start gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink-subtle">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <p>
            The PIN is verified on this device and is never sent anywhere. Your records are still
            protected by your Supabase sign-in.
          </p>
        </div>

        <div className="mt-4 flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="text-xs font-medium text-brand hover:underline"
          >
            Forgot your PIN? Sign out
          </button>
          <Brand to="/" className="mt-2 scale-90 opacity-70" />
        </div>
      </div>
    </div>
  )
}
