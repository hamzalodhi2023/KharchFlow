import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import type { TransactionFilterInput, TransactionWithRelations } from '@spendwise/shared'
import { TRANSACTIONS_PAGE_SIZE } from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { DateRangePicker, type DateRange } from '@/components/common/date-range-picker'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { FilterDropdown } from '@/components/common/filter-dropdown'
import { LoadingState } from '@/components/common/loading-state'
import { Pagination } from '@/components/common/pagination'
import { SearchInput } from '@/components/common/search-input'
import { PageHeader } from '@/components/layout/page-header'
import { useI18n } from '@/i18n'
import { useAccountBalances } from '@/features/accounts/hooks'
import { useCategories } from '@/features/categories/hooks'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { currentMonthBounds } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { TransactionCardList } from './components/transaction-card'
import { TransactionForm } from './components/transaction-form'
import { TransactionTable } from './components/transaction-table'
import { useDeleteTransaction, useTransactions } from './hooks'

type SortValue = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'

const SORT_OPTIONS = [
  { value: 'date_desc', label: 'Newest first' },
  { value: 'date_asc', label: 'Oldest first' },
  { value: 'amount_desc', label: 'Amount: high to low' },
  { value: 'amount_asc', label: 'Amount: low to high' },
] as const

export function TransactionsPage() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [type, setType] = useState<TransactionFilterInput['type']>('all')
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [range, setRange] = useState<DateRange>({ start: '', end: '' })
  const [sort, setSort] = useState<SortValue>('date_desc')
  const [page, setPage] = useState(1)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TransactionWithRelations | null>(null)
  const [deleting, setDeleting] = useState<TransactionWithRelations | null>(null)

  const { data: accounts } = useAccountBalances()
  const { data: categories } = useCategories()
  const deleteTransaction = useDeleteTransaction()

  const filters = useMemo<TransactionFilterInput>(() => {
    const [sort_by, sort_dir] = sort.startsWith('amount')
      ? (['amount', sort === 'amount_asc' ? 'asc' : 'desc'] as const)
      : (['transaction_date', sort === 'date_asc' ? 'asc' : 'desc'] as const)

    return {
      search: debouncedSearch || undefined,
      type,
      account_id: accountId || null,
      category_id: categoryId || null,
      date_from: range.start || null,
      date_to: range.end || null,
      sort_by,
      sort_dir,
      page,
      page_size: TRANSACTIONS_PAGE_SIZE,
    }
  }, [debouncedSearch, type, accountId, categoryId, range, sort, page])

  const { data, isLoading, isError, error, refetch, isFetching } = useTransactions(filters)

  // Any filter change starts from page one, otherwise an empty page can appear.
  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, type, accountId, categoryId, range.start, range.end, sort])

  // The topbar's "New transaction" link opens the form via ?new=1.
  useEffect(() => {
    if (searchParams.get('new') !== '1') return
    setEditing(null)
    setFormOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const thisMonth = currentMonthBounds()
  const hasFilters = Boolean(
    debouncedSearch || type !== 'all' || accountId || categoryId || range.start || range.end,
  )

  const clearFilters = () => {
    setSearch('')
    setType('all')
    setAccountId('')
    setCategoryId('')
    setRange({ start: '', end: '' })
    setSort('date_desc')
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteTransaction.mutateAsync(deleting.id)
      toast.success('Transaction deleted')
      setDeleting(null)
    } catch (deleteError) {
      toast.error(describeError(deleteError, 'Could not delete the transaction.'))
    }
  }

  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav.transactions')}
        description="Every income, expense and transfer you have recorded."
        actions={
          <Button
            leftIcon={<Plus className="size-4" />}
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            Add transaction
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search title, description or notes"
            label="Search transactions"
          />
          <FilterDropdown
            label="Transaction type"
            value={type}
            onChange={(value) => setType(value as TransactionFilterInput['type'])}
            allLabel="All types"
            options={[
              { value: 'income', label: 'Income' },
              { value: 'expense', label: 'Expense' },
              { value: 'transfer', label: 'Transfer' },
            ]}
          />
          <FilterDropdown
            label="Account"
            value={accountId}
            onChange={setAccountId}
            allLabel="All accounts"
            options={(accounts ?? []).map((account) => ({
              value: account.account_id,
              label: account.name,
            }))}
          />
          <FilterDropdown
            label="Category"
            value={categoryId}
            onChange={setCategoryId}
            allLabel="All categories"
            options={(categories ?? []).map((category) => ({
              value: category.id,
              label: `${category.name}${category.is_default ? '' : ' (custom)'}`,
            }))}
          />
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:items-end">
          <DateRangePicker
            range={range}
            onChange={setRange}
            showPresets={false}
            idPrefix="transactions-range"
          />
          <div>
            <label htmlFor="sort" className="mb-1 block text-xs font-medium text-ink-muted">
              Sort by
            </label>
            <FilterDropdown
              label="Sort transactions"
              value={sort}
              onChange={(value) => setSort(value as SortValue)}
              options={SORT_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            />
          </div>
        </div>

        {hasFilters ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-ink-muted">
              {total} {total === 1 ? 'result' : 'results'}
            </span>
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
            {!range.start && !range.end ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRange({ start: thisMonth.start, end: thisMonth.end })}
              >
                This month
              </Button>
            ) : null}
          </div>
        ) : null}
      </Card>

      <Card className="overflow-hidden">
        {isLoading ? (
          <LoadingState label="Loading transactions…" className="py-16" />
        ) : isError ? (
          <div className="p-4">
            <ErrorState error={error} onRetry={() => void refetch()} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No transactions match these filters' : 'No transactions yet'}
            description={
              hasFilters
                ? 'Try a wider date range, another account, or clear the filters.'
                : 'Add your first income or expense to start building your history.'
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button
                  leftIcon={<Plus className="size-4" />}
                  onClick={() => {
                    setEditing(null)
                    setFormOpen(true)
                  }}
                >
                  Add transaction
                </Button>
              )
            }
          />
        ) : (
          <>
            <TransactionTable
              rows={rows}
              onEdit={(transaction) => {
                setEditing(transaction)
                setFormOpen(true)
              }}
              onDelete={setDeleting}
            />
            <TransactionCardList
              rows={rows}
              onEdit={(transaction) => {
                setEditing(transaction)
                setFormOpen(true)
              }}
              onDelete={setDeleting}
            />
            <div className="border-t border-line px-4 py-3">
              <Pagination
                page={page}
                pageSize={TRANSACTIONS_PAGE_SIZE}
                total={total}
                onPageChange={setPage}
              />
            </div>
            {isFetching ? (
              <p className="border-t border-line px-4 py-2 text-xs text-ink-subtle" role="status">
                Refreshing…
              </p>
            ) : null}
          </>
        )}
      </Card>

      <TransactionForm
        open={formOpen}
        transaction={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete transaction?"
        description={
          <>
            <span className="font-medium text-ink">{deleting?.title}</span> will be removed. Account
            balances and budgets will update to match.
          </>
        }
        confirmLabel="Delete transaction"
        isPending={deleteTransaction.isPending}
        onConfirm={handleDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
