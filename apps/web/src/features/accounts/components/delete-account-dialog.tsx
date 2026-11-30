import { useEffect, useId, useState } from 'react'
import { AlertTriangle, ArrowRightLeft, Trash2 } from 'lucide-react'
import type { AccountBalance } from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Select } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { cn } from '@/lib/cn'
import type { AccountDeleteMode } from '@/services/accounts'

interface DeleteAccountDialogProps {
  open: boolean
  account: AccountBalance | null
  otherAccounts: AccountBalance[]
  isPending: boolean
  onClose: () => void
  onConfirm: (mode: AccountDeleteMode, moveToAccountId: string | null) => void
}

/**
 * Account deletion with an explicit choice about the linked transactions.
 * A transaction cannot exist without an account (foreign key is NO ACTION), so
 * "keep history" means moving the rows to another account. Transfers that touch
 * the deleted account are removed in that mode because one side would be gone.
 */
export function DeleteAccountDialog({
  open,
  account,
  otherAccounts,
  isPending,
  onClose,
  onConfirm,
}: DeleteAccountDialogProps) {
  const [mode, setMode] = useState<AccountDeleteMode>('delete-transactions')
  const [moveTo, setMoveTo] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const groupId = useId()

  useEffect(() => {
    if (!open) return
    setMode(otherAccounts.length > 0 ? 'move-transactions' : 'delete-transactions')
    setMoveTo(otherAccounts[0]?.account_id ?? '')
    setAcknowledged(false)
  }, [open, otherAccounts])

  if (!account) return null

  const count = account.transaction_count
  const canMove = otherAccounts.length > 0
  const needsTarget = mode === 'move-transactions'
  const canConfirm = needsTarget ? Boolean(moveTo) : acknowledged

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Delete account"
      description="Choose what happens to the transactions recorded against it."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isLoading={isPending}
            disabled={!canConfirm}
            onClick={() => onConfirm(mode, needsTarget ? moveTo : null)}
          >
            Delete account
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-line bg-canvas px-3 py-2.5">
          <p className="text-sm font-medium text-ink">{account.name}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {count === 0
              ? 'No transactions are linked to this account.'
              : `${count} linked ${count === 1 ? 'transaction' : 'transactions'} will be handled as you choose below.`}
          </p>
        </div>

        <div className="space-y-2" role="radiogroup" aria-labelledby={`${groupId}-legend`}>
          <p id={`${groupId}-legend`} className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
            Linked transactions
          </p>

          {canMove ? (
            <label
              className={cn(
                'flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors',
                mode === 'move-transactions' ? 'border-brand bg-brand-soft/40' : 'border-line bg-surface',
              )}
            >
              <input
                type="radio"
                name="delete-mode"
                className="mt-1 size-4 accent-[var(--brand)]"
                checked={mode === 'move-transactions'}
                onChange={() => setMode('move-transactions')}
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <ArrowRightLeft className="size-3.5" aria-hidden="true" />
                  Keep the history, move it
                </span>
                <span className="mt-0.5 block text-xs text-ink-muted">
                  Income and expenses move to another account, so balances and reports stay intact.
                  Transfers that used this account are deleted because one side would no longer exist.
                </span>
              </span>
            </label>
          ) : null}

          {canMove && mode === 'move-transactions' ? (
            <Field label="Move transactions to" htmlFor="move-to-account" required>
              <Select
                id="move-to-account"
                value={moveTo}
                onChange={(event) => setMoveTo(event.target.value)}
              >
                <option value="">Select an account</option>
                {otherAccounts.map((option) => (
                  <option key={option.account_id} value={option.account_id}>
                    {option.name} ({option.currency})
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <label
            className={cn(
              'flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors',
              mode === 'delete-transactions' ? 'border-critical/60 bg-critical-soft/50' : 'border-line bg-surface',
            )}
          >
            <input
              type="radio"
              name="delete-mode"
              className="mt-1 size-4 accent-[var(--critical)]"
              checked={mode === 'delete-transactions'}
              onChange={() => setMode('delete-transactions')}
            />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <Trash2 className="size-3.5" aria-hidden="true" />
                Delete the account and its transactions
              </span>
              <span className="mt-0.5 block text-xs text-ink-muted">
                All {count === 1 ? 'transaction linked to it is' : `${count} transactions linked to it are`}{' '}
                permanently deleted in the same database step. Balances and reports update to match.
              </span>
            </span>
          </label>
        </div>

        {mode === 'delete-transactions' ? (
          <div className="rounded-lg border border-critical/25 bg-critical-soft px-3 py-2.5">
            <label className="flex items-start gap-2 text-xs text-critical">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-[var(--critical)]"
                checked={acknowledged}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />
              <span>
                I understand this permanently deletes {account.name}
                {count > 0 ? ` and ${count} linked ${count === 1 ? 'transaction' : 'transactions'}` : ''}.
                This cannot be undone.
              </span>
            </label>
          </div>
        ) : null}

        <p className="flex items-start gap-2 text-[11px] text-ink-subtle">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          The database performs the account and transaction changes together, so a failure cannot leave
          orphaned records or a broken balance. Offline, the same operation is queued and replayed
          atomically when the connection returns.
        </p>
      </div>
    </Modal>
  )
}
