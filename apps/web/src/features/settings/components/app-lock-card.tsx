import { useEffect, useState } from 'react'
import { AlertCircle, Fingerprint, Lock, LockKeyhole, ShieldCheck, Unlock } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Field, Input, Select } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useAppLock } from '@/hooks/use-app-lock'
import { useAuth } from '@/features/auth/auth-context'
import {
  AUTO_LOCK_OPTIONS,
  PIN_HINT,
  disableAppLock,
  enableAppLock,
  enrollPlatformBiometric,
  isPlatformBiometricAvailable,
  isValidPin,
  lockNow,
  setBiometricCredential,
  updateAppLockSettings,
  verifyAppLockPin,
} from '@/lib/app-lock'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/cn'

function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  description: string
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-xs text-ink-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors',
          checked ? 'bg-brand' : 'bg-line-strong',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
          aria-hidden="true"
        />
      </button>
    </div>
  )
}

/** Step-by-step setup: PIN, preferences, then optional device biometrics. */
function EnableDialog({
  open,
  onClose,
  biometricSupported,
}: {
  open: boolean
  onClose: () => void
  biometricSupported: boolean
}) {
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [useBiometric, setUseBiometric] = useState(false)
  const [autoLockMinutes, setAutoLockMinutes] = useState(5)
  const [lockOnBackground, setLockOnBackground] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  useEffect(() => {
    if (!open) return
    setPin('')
    setConfirmPin('')
    setUseBiometric(false)
    setAutoLockMinutes(5)
    setLockOnBackground(true)
    setError(null)
  }, [open])

  const submit = async () => {
    if (!isValidPin(pin)) {
      setError('Choose a PIN of 4 to 8 digits.')
      return
    }
    if (pin !== confirmPin) {
      setError('The two PINs do not match.')
      return
    }
    setError(null)
    setIsPending(true)
    try {
      await enableAppLock(pin)
      updateAppLockSettings({ autoLockMinutes, lockOnBackground })
      if (useBiometric) {
        try {
          const credentialId = await enrollPlatformBiometric('SpendWise user')
          setBiometricCredential(credentialId)
          toast.success('App Lock is on, with device biometrics.')
        } catch (biometricError) {
          toast.warning(
            `${describeError(biometricError, 'Biometrics could not be enrolled.')} App Lock is still on — use your PIN.`,
          )
        }
      } else {
        toast.success('App Lock is on')
      }
      setPin('')
      setConfirmPin('')
      onClose()
    } catch (enableError) {
      setError(describeError(enableError, 'Could not turn on App Lock.'))
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Turn on App Lock"
      description="Choose a PIN. Biometrics are optional and only used when the device supports them."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} isLoading={isPending}>
            Turn on App Lock
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="PIN" htmlFor="app-lock-pin" hint={PIN_HINT} required>
            <Input
              id="app-lock-pin"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={8}
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
            />
          </Field>
          <Field label="Confirm PIN" htmlFor="app-lock-pin-confirm" required>
            <Input
              id="app-lock-pin-confirm"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={8}
              value={confirmPin}
              onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, ''))}
            />
          </Field>
        </div>

        <Field label="Auto-lock after inactivity" htmlFor="app-lock-timeout">
          <Select
            id="app-lock-timeout"
            value={String(autoLockMinutes)}
            onChange={(event) => setAutoLockMinutes(Number(event.target.value))}
          >
            {AUTO_LOCK_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>

        <Switch
          checked={lockOnBackground}
          onChange={setLockOnBackground}
          label="Lock when I switch away"
          description="Locks as soon as SpendWise goes to the background or the screen is left."
        />

        <div className="rounded-lg border border-line bg-canvas px-3 py-2.5">
          <Switch
            checked={useBiometric && biometricSupported}
            onChange={(value) => setUseBiometric(value)}
            label="Also use fingerprint or face"
            description={
              biometricSupported
                ? 'Uses your device authenticator (Touch ID, Face ID, Windows Hello, Android biometrics). Checked again by the device every unlock.'
                : 'This device or browser does not expose a biometric authenticator. Only the PIN will be used.'
            }
          />
          {!biometricSupported ? (
            <p className="mt-2 text-[11px] text-ink-subtle">
              No fingerprint or face option is offered because the platform authenticator is
              unavailable — this is not the same as a PIN check.
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}

function PinDialog({
  open,
  mode,
  onClose,
}: {
  open: boolean
  mode: 'change' | 'disable'
  onClose: () => void
}) {
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  useEffect(() => {
    if (!open) return
    setCurrentPin('')
    setNewPin('')
    setConfirmPin('')
    setError(null)
  }, [open])

  const submit = async () => {
    setError(null)
    setIsPending(true)
    try {
      if (!(await verifyAppLockPin(currentPin))) {
        setError('That PIN is not correct.')
        return
      }
      if (mode === 'disable') {
        disableAppLock()
        toast.success('App Lock is off')
        onClose()
        return
      }
      if (!isValidPin(newPin)) {
        setError('Choose a PIN of 4 to 8 digits.')
        return
      }
      if (newPin !== confirmPin) {
        setError('The two PINs do not match.')
        return
      }
      await enableAppLock(newPin)
      toast.success('PIN updated')
      onClose()
    } catch (pinError) {
      setError(describeError(pinError, 'Could not update App Lock.'))
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={mode === 'disable' ? 'Turn off App Lock' : 'Change your PIN'}
      description={
        mode === 'disable'
          ? 'Confirm your current PIN to remove the lock from this device.'
          : 'Your current PIN is required, then choose a new one.'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            variant={mode === 'disable' ? 'danger' : 'primary'}
            onClick={() => void submit()}
            isLoading={isPending}
            disabled={currentPin.length < 4}
          >
            {mode === 'disable' ? 'Turn off App Lock' : 'Save new PIN'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        <Field label="Current PIN" htmlFor="app-lock-current" required>
          <Input
            id="app-lock-current"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={8}
            value={currentPin}
            onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, ''))}
          />
        </Field>

        {mode === 'change' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="New PIN" htmlFor="app-lock-new" hint={PIN_HINT} required>
              <Input
                id="app-lock-new"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={8}
                value={newPin}
                onChange={(event) => setNewPin(event.target.value.replace(/\D/g, ''))}
              />
            </Field>
            <Field label="Confirm new PIN" htmlFor="app-lock-new-confirm" required>
              <Input
                id="app-lock-new-confirm"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={8}
                value={confirmPin}
                onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, ''))}
              />
            </Field>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}

export function AppLockCard() {
  const { enabled, config } = useAppLock()
  const { user } = useAuth()
  const [enableOpen, setEnableOpen] = useState(false)
  const [pinDialog, setPinDialog] = useState<'change' | 'disable' | null>(null)
  const [biometricSupported, setBiometricSupported] = useState(false)
  const [isEnrolling, setIsEnrolling] = useState(false)

  useEffect(() => {
    void isPlatformBiometricAvailable().then(setBiometricSupported)
  }, [])

  const biometricEnrolled = Boolean(config?.biometricCredentialId)

  const enableBiometric = async () => {
    setIsEnrolling(true)
    try {
      const credentialId = await enrollPlatformBiometric(user?.email ?? 'SpendWise user')
      setBiometricCredential(credentialId)
      toast.success('Device biometrics enabled')
    } catch (error) {
      toast.error(describeError(error, 'Could not enable biometrics.'))
    } finally {
      setIsEnrolling(false)
    }
  }

  const removeBiometric = () => {
    setBiometricCredential(null)
    toast.success('Device biometrics removed — your PIN still works')
  }

  return (
    <Card>
      <CardHeader
        title="App Lock"
        description="Ask for a PIN, or your device's fingerprint or face, before showing your money."
        action={enabled ? <Badge tone="positive">On</Badge> : <Badge tone="neutral">Off</Badge>}
      />
      <CardContent className="space-y-4">
        {!enabled ? (
          <>
            <p className="text-sm text-ink-muted">
              App Lock hides every account, transaction and budget until you unlock. It works on
              this device only and needs to be set up once per browser.
            </p>
            <Button
              onClick={() => setEnableOpen(true)}
              leftIcon={<LockKeyhole className="size-4" aria-hidden="true" />}
            >
              Turn on App Lock
            </Button>
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="app-lock-timeout-active" className="block text-sm font-medium text-ink">
                  Auto-lock after inactivity
                </label>
                <Select
                  id="app-lock-timeout-active"
                  value={String(config?.autoLockMinutes ?? 0)}
                  onChange={(event) =>
                    updateAppLockSettings({ autoLockMinutes: Number(event.target.value) })
                  }
                >
                  {AUTO_LOCK_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex flex-col justify-end">
                <div className="rounded-lg border border-line bg-canvas px-3 py-2.5">
                  <Switch
                    checked={config?.lockOnBackground ?? false}
                    onChange={(value) => updateAppLockSettings({ lockOnBackground: value })}
                    label="Lock when I switch away"
                    description="Locks as soon as the app goes to the background."
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-line bg-canvas px-3 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                    <Fingerprint className="size-4 text-brand" aria-hidden="true" />
                    Device biometrics
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {biometricEnrolled
                      ? 'Enrolled. Your fingerprint or face is verified by the device itself.'
                      : biometricSupported
                        ? 'This device supports a platform authenticator (fingerprint, Face ID, Windows Hello).'
                        : 'Unavailable on this device or browser — the PIN is the only unlock method.'}
                  </p>
                </div>
                {biometricEnrolled ? (
                  <Button variant="outline" size="sm" onClick={removeBiometric}>
                    Remove
                  </Button>
                ) : biometricSupported ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void enableBiometric()}
                    isLoading={isEnrolling}
                  >
                    Enable
                  </Button>
                ) : null}
              </div>
              <p className="mt-2 text-[11px] text-ink-subtle">
                Biometric data never leaves your device's secure authenticator. SpendWise stores
                only the credential identifier and verifies the result with WebAuthn.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  lockNow()
                  toast.success('Locked')
                }}
                leftIcon={<Lock className="size-4" aria-hidden="true" />}
              >
                Lock now
              </Button>
              <Button
                variant="outline"
                onClick={() => setPinDialog('change')}
                leftIcon={<Unlock className="size-4" aria-hidden="true" />}
              >
                Change PIN
              </Button>
              <Button variant="ghost" onClick={() => setPinDialog('disable')} className="text-critical">
                Turn off
              </Button>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink-subtle">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <p>
                App Lock is a privacy screen for this device. It does not replace your Supabase
                sign-in: data access is still enforced by authentication and row-level security on
                the server.
              </p>
            </div>
          </>
        )}
      </CardContent>

      <EnableDialog
        open={enableOpen}
        onClose={() => setEnableOpen(false)}
        biometricSupported={biometricSupported}
      />
      <PinDialog
        open={pinDialog !== null}
        mode={pinDialog ?? 'change'}
        onClose={() => setPinDialog(null)}
      />
    </Card>
  )
}
