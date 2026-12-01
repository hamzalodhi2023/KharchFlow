import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import {
  RECURRENCE_FREQUENCIES,
  RECURRENCE_FREQUENCY_LABELS,
  recurringTransactionSchema,
  type RecurrenceFrequency,
  type RecurringTransaction,
} from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useAccountBalances } from '@/features/accounts/hooks'
import { useCategories } from '@/features/categories/hooks'
import { useI18n } from '@/i18n'
import { todayIso } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { useCreateRecurring, useUpdateRecurring } from '../hooks'

interface ScheduleFormValues {
  title: string
  amount: string
  type: 'income' | 'expense'
  account_id: string
  category_id: string
  frequency: RecurrenceFrequency
  start_date: string
  end_date: string
  description: string
}

interface ScheduleFormProps {
  open: boolean
  onClose: () => void
  schedule?: RecurringTransaction | null
}

function valuesFrom(schedule: RecurringTransaction | null | undefined): ScheduleFormValues {
  return {
    title: schedule?.title ?? '',
    amount: schedule ? String(schedule.amount) : '',
    type: schedule?.type ?? 'expense',
    account_id: schedule?.account_id ?? '',
    category_id: schedule?.category_id ?? '',
    frequency: schedule?.frequency ?? 'monthly',
    start_date: schedule?.start_date ?? todayIso(),
    end_date: schedule?.end_date ?? '',
    description: schedule?.description ?? '',
  }
}

export function ScheduleForm({ open, onClose, schedule }: ScheduleFormProps) {
  const { t } = useI18n()
  const { data: accounts } = useAccountBalances()
  const { data: categories } = useCategories()
  const createSchedule = useCreateRecurring()
  const updateSchedule = useUpdateRecurring()
  const [formError, setFormError] = useState<string | null>(null)

  const isEditing = Boolean(schedule)
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleFormValues>({ defaultValues: valuesFrom(null) })

  const type = watch('type')
  const categoryId = watch('category_id')

  const selectableCategories = (categories ?? []).filter((category) => category.type === type)

  useEffect(() => {
    if (!open) return
    setFormError(null)
    const next = valuesFrom(schedule)
    const matching = (categories ?? []).filter((category) => category.type === next.type)
    const accountList = accounts ?? []
    if (!next.account_id) next.account_id = accountList[0]?.account_id ?? ''
    if (!matching.some((category) => category.id === next.category_id)) {
      next.category_id = matching[0]?.id ?? ''
    }
    reset(next)
    // Lists arrive after the first open; only fill blank selects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, schedule, reset, categories, accounts])

  const handleTypeChange = (nextType: 'income' | 'expense') => {
    setValue('type', nextType)
    const matching = (categories ?? []).filter((category) => category.type === nextType)
    if (!matching.some((category) => category.id === categoryId)) {
      setValue('category_id', matching[0]?.id ?? '')
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    const parsed = recurringTransactionSchema.safeParse({
      ...values,
      amount: values.amount,
      end_date: values.end_date || null,
      description: values.description.trim() || null,
    })

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (typeof field === 'string') {
          setError(field as keyof ScheduleFormValues, { message: issue.message })
        }
      }
      setFormError(parsed.error.issues[0]?.message ?? 'Check the highlighted fields.')
      return
    }

    try {
      if (isEditing && schedule) {
        await updateSchedule.mutateAsync({ id: schedule.id, input: parsed.data })
      } else {
        await createSchedule.mutateAsync(parsed.data)
      }
      toast.success(t('recurring.saved'))
      onClose()
    } catch (error) {
      setFormError(describeError(error, 'Could not save this schedule.'))
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? t('common.edit') : t('recurring.new')}
      description={t('recurring.description')}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="schedule-form" isLoading={isSubmitting}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="schedule-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <Field label={t('recurring.titleField')} htmlFor="schedule-title" error={errors.title?.message} required>
          <Input
            id="schedule-title"
            placeholder="Rent"
            invalid={Boolean(errors.title)}
            {...register('title')}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('recurring.type')} htmlFor="schedule-type" required>
            <Select
              id="schedule-type"
              value={type}
              onChange={(event) => handleTypeChange(event.target.value as 'income' | 'expense')}
            >
              <option value="expense">{t('analytics.expenses')}</option>
              <option value="income">{t('analytics.income')}</option>
            </Select>
          </Field>

          <Field label={t('recurring.frequency')} htmlFor="schedule-frequency" required>
            <Select id="schedule-frequency" {...register('frequency')}>
              {RECURRENCE_FREQUENCIES.map((frequency) => (
                <option key={frequency} value={frequency}>
                  {RECURRENCE_FREQUENCY_LABELS[frequency]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('recurring.startDate')} htmlFor="schedule-start" error={errors.start_date?.message} required>
            <Input
              id="schedule-start"
              type="date"
              invalid={Boolean(errors.start_date)}
              {...register('start_date')}
            />
          </Field>

          <Field label={t('recurring.endDate')} htmlFor="schedule-end" error={errors.end_date?.message}>
            <Input
              id="schedule-end"
              type="date"
              invalid={Boolean(errors.end_date)}
              {...register('end_date')}
            />
          </Field>
        </div>

        <Field label={t('bills.amount')} htmlFor="schedule-amount" error={errors.amount?.message} required>
          <Input
            id="schedule-amount"
            inputMode="decimal"
            placeholder="0.00"
            invalid={Boolean(errors.amount)}
            {...register('amount')}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('nav.accounts')} htmlFor="schedule-account" error={errors.account_id?.message} required>
            <Select id="schedule-account" invalid={Boolean(errors.account_id)} {...register('account_id')}>
              <option value="">—</option>
              {(accounts ?? []).map((account) => (
                <option key={account.account_id} value={account.account_id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label={t('nav.categories')} htmlFor="schedule-category" error={errors.category_id?.message} required>
            <Select id="schedule-category" invalid={Boolean(errors.category_id)} {...register('category_id')}>
              <option value="">—</option>
              {selectableCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label={t('planning.notes')} htmlFor="schedule-description">
          <Textarea id="schedule-description" rows={2} {...register('description')} />
        </Field>
      </form>
    </Modal>
  )
}
