import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import {
  BILL_FREQUENCIES,
  BILL_FREQUENCY_LABELS,
  CURRENCIES,
  billSchema,
  type Bill,
  type BillFrequency,
} from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useCategories } from '@/features/categories/hooks'
import { useCurrency } from '@/hooks/use-currency'
import { useI18n } from '@/i18n'
import { todayIso } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { billCategoryOptions } from '../bill-categories'
import { useCreateBill, useUpdateBill } from '../hooks'

interface BillFormValues {
  name: string
  category_id: string
  amount: string
  currency: string
  due_date: string
  frequency: BillFrequency
  reminder_days_before: string
  notes: string
}

interface BillFormProps {
  open: boolean
  onClose: () => void
  bill?: Bill | null
}

export function BillForm({ open, onClose, bill }: BillFormProps) {
  const { t } = useI18n()
  const { currency } = useCurrency()
  const { data: categories } = useCategories()
  const createBill = useCreateBill()
  const updateBill = useUpdateBill()
  const [formError, setFormError] = useState<string | null>(null)
  const categoryOptions = useMemo(
    () => billCategoryOptions(categories ?? [], bill?.category_id),
    [categories, bill?.category_id],
  )

  const isEditing = Boolean(bill)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BillFormValues>({
    defaultValues: {
      name: '',
      category_id: '',
      amount: '',
      currency,
      due_date: todayIso(),
      frequency: 'once',
      reminder_days_before: '3',
      notes: '',
    },
  })

  useEffect(() => {
    if (!open) return
    setFormError(null)
    reset({
      name: bill?.name ?? '',
      category_id: bill?.category_id ?? '',
      amount: bill?.amount == null ? '' : String(bill.amount),
      currency: bill?.currency ?? currency,
      due_date: bill?.due_date ?? todayIso(),
      frequency: bill?.frequency ?? 'once',
      reminder_days_before: String(bill?.reminder_days_before ?? 3),
      notes: bill?.notes ?? '',
    })
  }, [open, bill, currency, reset])

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    const parsed = billSchema.safeParse({
      name: values.name,
      category_id: values.category_id || null,
      amount: values.amount.trim() === '' ? null : values.amount,
      currency: values.currency,
      due_date: values.due_date,
      frequency: values.frequency,
      reminder_days_before: values.reminder_days_before,
      notes: values.notes.trim() || null,
    })

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (typeof field === 'string') {
          setError(field as keyof BillFormValues, { message: issue.message })
        }
      }
      setFormError(parsed.error.issues[0]?.message ?? 'Check the highlighted fields.')
      return
    }

    try {
      if (isEditing && bill) await updateBill.mutateAsync({ id: bill.id, input: parsed.data })
      else await createBill.mutateAsync(parsed.data)
      toast.success(t('bills.saved'))
      onClose()
    } catch (error) {
      setFormError(describeError(error, 'Could not save this bill.'))
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? t('common.edit') : t('bills.new')}
      description={t('bills.description')}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="bill-form" isLoading={isSubmitting}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="bill-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <Field label={t('bills.name')} htmlFor="bill-name" error={errors.name?.message} required>
          <Input id="bill-name" invalid={Boolean(errors.name)} {...register('name')} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('bills.amount')} htmlFor="bill-amount" error={errors.amount?.message}>
            <Input
              id="bill-amount"
              inputMode="decimal"
              placeholder="0.00"
              invalid={Boolean(errors.amount)}
              {...register('amount')}
            />
          </Field>

          <Field label={t('bills.dueDate')} htmlFor="bill-due" error={errors.due_date?.message} required>
            <Input id="bill-due" type="date" invalid={Boolean(errors.due_date)} {...register('due_date')} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('bills.repeat')} htmlFor="bill-frequency" required>
            <Select id="bill-frequency" {...register('frequency')}>
              {BILL_FREQUENCIES.map((frequency) => (
                <option key={frequency} value={frequency}>
                  {BILL_FREQUENCY_LABELS[frequency]}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label={t('bills.reminderDays')}
            htmlFor="bill-reminder"
            error={errors.reminder_days_before?.message}
            required
          >
            <Input
              id="bill-reminder"
              type="number"
              min={0}
              max={30}
              invalid={Boolean(errors.reminder_days_before)}
              {...register('reminder_days_before')}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('bills.category')} htmlFor="bill-category">
            <Select id="bill-category" {...register('category_id')}>
              <option value="">—</option>
              {categoryOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label={t('common.currency')} htmlFor="bill-currency" required>
            <Select id="bill-currency" {...register('currency')}>
              {CURRENCIES.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.code} — {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label={t('planning.notes')} htmlFor="bill-notes">
          <Textarea id="bill-notes" rows={2} {...register('notes')} />
        </Field>
      </form>
    </Modal>
  )
}
