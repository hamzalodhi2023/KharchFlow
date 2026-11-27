import { useCallback, useState } from 'react'
import { AlertCircle, AlertTriangle, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Modal } from '@/components/ui/modal'
import { describeError } from '@/lib/errors'

/** Typed by hand so a stray click can never delete an account. */
const CONFIRMATION = 'DELETE'

interface DeleteAccountCardProps {
  /**
   * Deletes the account and redirects. Receives the password the user typed,
   * which the service re-checks against Supabase Auth first. Errors are shown
   * inside the dialog.
   */
  onDelete: (currentPassword: string) => Promise<void>
}

export function DeleteAccountCard({ onDelete }: DeleteAccountCardProps) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  // Stable identity: Modal re-runs its focus effect when onClose changes, which
  // would steal focus from the inputs after every keystroke.
  const close = useCallback(() => {
    if (isPending) return
    setOpen(false)
    setPassword('')
    setConfirmation('')
    setError(null)
  }, [isPending])

  const canDelete = password.length > 0 && confirmation === CONFIRMATION

  const confirm = async () => {
    if (!canDelete) return
    setError(null)
    setIsPending(true)
    try {
      await onDelete(password)
      setOpen(false)
      setPassword('')
      setConfirmation('')
    } catch (deleteError) {
      setError(describeError(deleteError, 'Could not delete your account.'))
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Card className="border-critical/30">
      <CardHeader
        title="Delete account"
        description="Permanently remove your SpendWise account and every record in it."
      />
      <CardContent className="space-y-3">
        <p className="text-sm text-ink-muted">
          Your accounts, transactions, budgets, custom categories and profile are erased. Default
          categories shared with other users are not affected.
        </p>
        <Button
          variant="danger"
          onClick={() => setOpen(true)}
          leftIcon={<Trash2 className="size-4" aria-hidden="true" />}
        >
          Delete my account
        </Button>
      </CardContent>

      <Modal
        open={open}
        onClose={close}
        title="Delete your account permanently?"
        description="This action cannot be undone."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={close} disabled={isPending}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => void confirm()}
              isLoading={isPending}
              disabled={!canDelete}
            >
              Delete account permanently
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium">This is permanent.</p>
              <p className="mt-1">
                All of your financial data is deleted immediately and cannot be recovered. You will
                be signed out and returned to the home page.
              </p>
            </div>
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{error}</p>
            </div>
          ) : null}

          <Field
            label="Current password"
            htmlFor="delete-account-password"
            hint="Your password is re-checked with Supabase before anything is deleted."
            required
          >
            <PasswordInput
              id="delete-account-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              disabled={isPending}
            />
          </Field>

          <Field
            label={`Type ${CONFIRMATION} to confirm`}
            htmlFor="delete-account-confirmation"
            hint="This confirms you understand the deletion is permanent."
          >
            <Input
              id="delete-account-confirmation"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={isPending}
            />
          </Field>
        </div>
      </Modal>
    </Card>
  )
}
