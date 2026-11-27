import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABELS,
  CURRENCIES,
  DEFAULT_CURRENCY,
  accountSchema,
  type AccountBalance,
  type AccountInput,
} from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { todayIso } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { useCreateAccount, useUpdateAccount } from '../hooks'

interface AccountFormProps {
  open: boolean
  onClose: () => void
  account?: AccountBalance | null
}

export function AccountForm({ open, onClose, account }: AccountFormProps) {
  const createAccount = useCreateAccount()
  const updateAccount = useUpdateAccount()
  const [formError, setFormError] = useState<string | null>(null)

  const isEditing = Boolean(account)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AccountInput>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      name: '',
      account_type: 'cash',
      opening_balance: 0,
      opening_date: todayIso(),
      currency: DEFAULT_CURRENCY,
    },
  })

  useEffect(() => {
    if (!open) return
    setFormError(null)
    reset(
      account
        ? {
            name: account.name,
            account_type: account.account_type,
            opening_balance: account.opening_balance,
            opening_date: account.opening_date ?? account.created_at.slice(0, 10),
            currency: account.currency,
          }
        : {
            name: '',
            account_type: 'cash',
            opening_balance: 0,
            opening_date: todayIso(),
            currency: DEFAULT_CURRENCY,
          },
    )
  }, [open, account, reset])

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      const saved = isEditing
        ? await updateAccount.mutateAsync({ id: account!.account_id, input: values })
        : await createAccount.mutateAsync(values)

      if (!saved.opening_date) {
        toast.warning(
          'Account saved, but the opening date needs database migration 008 before it can be stored.',
        )
      } else {
        toast.success(isEditing ? 'Account updated' : 'Account created')
      }
      onClose()
    } catch (error) {
      setFormError(describeError(error, 'Could not save the account.'))
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit account' : 'New account'}
      description="Accounts hold the money you track. The opening balance is where the account started."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="account-form" isLoading={isSubmitting}>
            {isEditing ? 'Save changes' : 'Create account'}
          </Button>
        </>
      }
    >
      <form id="account-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <Field label="Account name" htmlFor="account-name" error={errors.name?.message} required>
          <Input
            id="account-name"
            placeholder="e.g. HBL Current"
            invalid={Boolean(errors.name)}
            {...register('name')}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Account type" htmlFor="account-type" error={errors.account_type?.message} required>
            <Select id="account-type" invalid={Boolean(errors.account_type)} {...register('account_type')}>
              {ACCOUNT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {ACCOUNT_TYPE_LABELS[type]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Currency" htmlFor="account-currency" error={errors.currency?.message} required>
            <Select id="account-currency" invalid={Boolean(errors.currency)} {...register('currency')}>
              {CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} — {currency.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Opening balance"
            htmlFor="opening-balance"
            error={errors.opening_balance?.message}
            hint="The balance on the opening date. Negative if the account starts overdrawn."
            required
          >
            <Input
              id="opening-balance"
              inputMode="decimal"
              placeholder="0.00"
              invalid={Boolean(errors.opening_balance)}
              {...register('opening_balance')}
            />
          </Field>

          <Field
            label="Opening date"
            htmlFor="opening-date"
            error={errors.opening_date?.message}
            hint="Transactions can be dated on or after this day."
            required
          >
            <Input
              id="opening-date"
              type="date"
              max={todayIso()}
              invalid={Boolean(errors.opening_date)}
              {...register('opening_date')}
            />
          </Field>
        </div>

        <p className="text-xs text-ink-subtle">
          Opening balance is not a total: it is the real balance on the opening date. Income,
          expenses and transfers dated after it move that number to your current balance. Choose an
          earlier opening date to record older history.
        </p>
      </form>
    </Modal>
  )
}
