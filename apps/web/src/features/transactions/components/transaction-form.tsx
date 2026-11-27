import { useEffect, useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_LABELS,
  transactionSchema,
  type TransactionInput,
  type TransactionWithRelations,
} from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useAccountBalances } from '@/features/accounts/hooks'
import { useCategories } from '@/features/categories/hooks'
import { useCurrency } from '@/hooks/use-currency'
import { formatDate, todayIso } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/cn'
import { useCreateTransaction, useUpdateTransaction } from '../hooks'

interface TransactionFormProps {
  open: boolean
  onClose: () => void
  transaction?: TransactionWithRelations | null
}

const TYPE_OPTIONS = ['expense', 'income', 'transfer'] as const

export function TransactionForm({ open, onClose, transaction }: TransactionFormProps) {
  const { data: accounts } = useAccountBalances()
  const { data: categories } = useCategories()
  const { currency } = useCurrency()
  const createTransaction = useCreateTransaction()
  const updateTransaction = useUpdateTransaction()
  const [formError, setFormError] = useState<string | null>(null)

  const isEditing = Boolean(transaction)

  const defaults = useMemo<TransactionInput>(() => {
    if (transaction) {
      return {
        title: transaction.title,
        amount: transaction.amount,
        type: transaction.type,
        account_id: transaction.account_id,
        transfer_account_id: transaction.transfer_account_id ?? null,
        category_id: transaction.category_id ?? null,
        transaction_date: transaction.transaction_date,
        payment_method: transaction.payment_method ?? null,
        description: transaction.description ?? null,
        notes: transaction.notes ?? null,
      }
    }
    return {
      title: '',
      amount: 0,
      type: 'expense',
      account_id: '',
      transfer_account_id: null,
      category_id: null,
      transaction_date: todayIso(),
      payment_method: 'cash',
      description: null,
      notes: null,
    }
  }, [transaction])

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TransactionInput>({
    resolver: zodResolver(transactionSchema),
    defaultValues: defaults,
  })

  const type = watch('type')
  const accountId = watch('account_id')
  const transactionDate = watch('transaction_date')
  const isTransfer = type === 'transfer'

  /** The selected account's opening date bounds how far back a record may go. */
  const selectedAccount = useMemo(
    () => (accounts ?? []).find((account) => account.account_id === accountId),
    [accounts, accountId],
  )
  const openingDate = selectedAccount?.opening_date ?? selectedAccount?.created_at?.slice(0, 10)
  const beforeOpeningDate = Boolean(openingDate && transactionDate && transactionDate < openingDate)

  // Keep the selects valid as accounts/categories load, and drop values that do
  // not belong to the chosen type.
  useEffect(() => {
    if (!open) return
    reset(defaults)
    setFormError(null)
  }, [open, defaults, reset])

  useEffect(() => {
    if (!open || !accounts || accounts.length === 0) return
    if (!accountId || !accounts.some((account) => account.account_id === accountId)) {
      setValue('account_id', accounts[0]!.account_id, { shouldValidate: true })
    }
  }, [open, accounts, accountId, setValue])

  useEffect(() => {
    if (!open) return
    if (isTransfer) {
      setValue('category_id', null)
      setValue('payment_method', null)
    }
  }, [open, isTransfer, setValue])

  const availableCategories = useMemo(
    // Transfers carry no category, so the filter naturally yields nothing for them.
    () => (categories ?? []).filter((category) => category.type === type),
    [categories, type],
  )

  const destinationAccounts = useMemo(
    () => (accounts ?? []).filter((account) => account.account_id !== accountId),
    [accounts, accountId],
  )

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)

    if (openingDate && values.transaction_date < openingDate) {
      setFormError(
        `${selectedAccount?.name ?? 'This account'} opened on ${formatDate(openingDate)}. Pick that day or later — to record older history, edit the account's opening date first.`,
      )
      return
    }

    try {
      const payload: TransactionInput = {
        ...values,
        title: values.title.trim(),
        transfer_account_id: values.type === 'transfer' ? (values.transfer_account_id ?? null) : null,
        category_id: values.type === 'transfer' ? null : (values.category_id ?? null),
        payment_method: values.type === 'transfer' ? null : (values.payment_method ?? null),
      }

      if (isEditing && transaction) {
        await updateTransaction.mutateAsync({ id: transaction.id, input: payload })
        toast.success('Transaction updated')
      } else {
        await createTransaction.mutateAsync(payload)
        toast.success(
          payload.type === 'transfer' ? 'Transfer recorded' : 'Transaction added',
        )
      }
      onClose()
    } catch (error) {
      setFormError(describeError(error, 'Could not save the transaction.'))
    }
  })

  const hasAccounts = (accounts?.length ?? 0) > 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit transaction' : 'New transaction'}
      description={
        isTransfer
          ? 'Transfers move money between your own accounts and do not count as income or expenses.'
          : 'Record money that came in or went out.'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="transaction-form" isLoading={isSubmitting} disabled={!hasAccounts}>
            {isEditing ? 'Save changes' : 'Add transaction'}
          </Button>
        </>
      }
    >
      {!hasAccounts ? (
        <p className="rounded-lg border border-caution/30 bg-caution-soft px-3 py-2 text-sm text-caution">
          Add an account first — transactions always belong to one.
        </p>
      ) : (
        <form id="transaction-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {formError ? (
            <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{formError}</p>
            </div>
          ) : null}

          <fieldset>
            <legend className="mb-1.5 block text-sm font-medium text-ink">Type</legend>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-canvas p-1">
              {TYPE_OPTIONS.map((option) => (
                <label
                  key={option}
                  className={cn(
                    'cursor-pointer rounded-md px-2 py-1.5 text-center text-sm font-medium transition-colors',
                    type === option ? 'bg-surface text-brand shadow-sm' : 'text-ink-muted hover:text-ink',
                  )}
                >
                  <input type="radio" value={option} className="sr-only" {...register('type')} />
                  {TRANSACTION_TYPE_LABELS[option]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Amount (${currency})`} htmlFor="amount" error={errors.amount?.message} required>
              <Input
                id="amount"
                inputMode="decimal"
                placeholder="0.00"
                autoComplete="off"
                invalid={Boolean(errors.amount)}
                {...register('amount')}
              />
            </Field>

            <Field
              label="Date"
              htmlFor="transaction_date"
              error={
                errors.transaction_date?.message ??
                (beforeOpeningDate && openingDate
                  ? `This account opened on ${formatDate(openingDate)}`
                  : undefined)
              }
              required
            >
              <Input
                id="transaction_date"
                type="date"
                min={openingDate}
                invalid={Boolean(errors.transaction_date) || beforeOpeningDate}
                {...register('transaction_date')}
              />
            </Field>
          </div>

          {openingDate ? (
            <p className="text-xs text-ink-subtle">
              {selectedAccount?.name ?? 'This account'} opened on {formatDate(openingDate)}. Back-dated
              entries are allowed from that day onwards.
            </p>
          ) : null}

          <Field label="Title" htmlFor="title" error={errors.title?.message} required>
            <Input
              id="title"
              placeholder={isTransfer ? 'Move to savings' : 'Grocery shopping'}
              invalid={Boolean(errors.title)}
              {...register('title')}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={isTransfer ? 'From account' : 'Account'} htmlFor="account_id" error={errors.account_id?.message} required>
              <Select id="account_id" invalid={Boolean(errors.account_id)} {...register('account_id')}>
                <option value="">Select an account</option>
                {(accounts ?? []).map((account) => (
                  <option key={account.account_id} value={account.account_id}>
                    {account.name}
                  </option>
                ))}
              </Select>
            </Field>

            {isTransfer ? (
              <Field
                label="To account"
                htmlFor="transfer_account_id"
                error={errors.transfer_account_id?.message}
                required
              >
                <Select
                  id="transfer_account_id"
                  invalid={Boolean(errors.transfer_account_id)}
                  {...register('transfer_account_id')}
                >
                  <option value="">Select destination</option>
                  {destinationAccounts.map((account) => (
                    <option key={account.account_id} value={account.account_id}>
                      {account.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field label="Category" htmlFor="category_id" error={errors.category_id?.message} required>
                <Select id="category_id" invalid={Boolean(errors.category_id)} {...register('category_id')}>
                  <option value="">Select a category</option>
                  {availableCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                      {category.is_default ? '' : ' (custom)'}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>

          {!isTransfer ? (
            <Field label="Payment method" htmlFor="payment_method" error={errors.payment_method?.message}>
              <Select id="payment_method" {...register('payment_method')}>
                <option value="">Not specified</option>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <Field label="Description" htmlFor="description" error={errors.description?.message}>
            <Textarea
              id="description"
              rows={2}
              placeholder="Optional short description"
              invalid={Boolean(errors.description)}
              {...register('description')}
            />
          </Field>

          <Field label="Notes" htmlFor="notes" error={errors.notes?.message}>
            <Textarea
              id="notes"
              rows={2}
              placeholder="Anything you want to remember"
              invalid={Boolean(errors.notes)}
              {...register('notes')}
            />
          </Field>
        </form>
      )}
    </Modal>
  )
}
