import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Plus, Wallet } from 'lucide-react'
import type { AccountBalance } from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageLoading } from '@/components/common/loading-state'
import { PageHeader } from '@/components/layout/page-header'
import { useI18n } from '@/i18n'
import { describeError } from '@/lib/errors'
import { useCurrency } from '@/hooks/use-currency'
import { sumMoney } from '@/lib/money'
import { AccountCard } from './components/account-card'
import { AccountForm } from './components/account-form'
import { DeleteAccountDialog } from './components/delete-account-dialog'
import { useAccountBalances, useDeleteAccount } from './hooks'
import type { AccountDeleteMode } from '@/services/accounts'

export function AccountsPage() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: accounts, isLoading, isError, error, refetch } = useAccountBalances()
  const deleteAccount = useDeleteAccount()
  const { format } = useCurrency()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AccountBalance | null>(null)
  const [deleting, setDeleting] = useState<AccountBalance | null>(null)

  useEffect(() => {
    if (searchParams.get('new') !== '1') return
    setEditing(null)
    setFormOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const handleDelete = async (mode: AccountDeleteMode, moveToAccountId: string | null) => {
    if (!deleting) return
    try {
      const result = await deleteAccount.mutateAsync({
        id: deleting.account_id,
        mode,
        moveToAccountId,
      })
      if (result.queued) {
        toast.success('Account deleted on this device — it will sync when you are back online.')
      } else if (result.moved_transactions > 0) {
        toast.success(
          `Account deleted. ${result.moved_transactions} ${result.moved_transactions === 1 ? 'transaction was' : 'transactions were'} moved.`,
        )
      } else if (result.deleted_transactions > 0) {
        toast.success(
          `Account and ${result.deleted_transactions} linked ${result.deleted_transactions === 1 ? 'transaction' : 'transactions'} deleted.`,
        )
      } else {
        toast.success('Account deleted')
      }
      setDeleting(null)
    } catch (deleteError) {
      toast.error(describeError(deleteError, 'Could not delete the account.'))
    }
  }

  const rows = accounts ?? []
  const total = sumMoney(rows.map((account) => account.current_balance))
  const currencies = new Set(rows.map((account) => account.currency))

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav.accounts')}
        description="Cash, bank accounts and wallets with balances derived from your records."
        actions={
          <Button
            leftIcon={<Plus className="size-4" />}
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            Add account
          </Button>
        }
      />

      {isLoading ? (
        <PageLoading cards={3} rows={2} />
      ) : isError ? (
        <ErrorState error={error} title="Could not load your accounts" onRetry={() => void refetch()} />
      ) : rows.length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState
            title="No accounts yet"
            description="Add the places your money lives — cash, bank or digital wallet — to start tracking balances."
            icon={Wallet}
            action={
              <Button
                leftIcon={<Plus className="size-4" />}
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                Add account
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-card border border-line bg-surface px-4 py-3">
            <span className="text-xs font-medium uppercase tracking-wide text-ink-muted">Combined balance</span>
            <span className="text-lg font-semibold tabular-nums text-ink">{format(total)}</span>
            <span className="text-xs text-ink-subtle">
              across {rows.length} {rows.length === 1 ? 'account' : 'accounts'}
            </span>
            {currencies.size > 1 ? (
              <span className="w-full text-xs text-caution">
                These accounts use different currencies ({[...currencies].join(', ')}). The combined
                figure adds them without conversion, so read each balance individually.
              </span>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((account) => (
              <AccountCard
                key={account.account_id}
                account={account}
                onEdit={(value) => {
                  setEditing(value)
                  setFormOpen(true)
                }}
                onDelete={setDeleting}
              />
            ))}
          </div>
        </>
      )}

      <AccountForm
        open={formOpen}
        account={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />

      <DeleteAccountDialog
        open={Boolean(deleting)}
        account={deleting}
        otherAccounts={rows.filter((row) => row.account_id !== deleting?.account_id)}
        isPending={deleteAccount.isPending}
        onConfirm={(mode, moveToAccountId) => void handleDelete(mode, moveToAccountId)}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
