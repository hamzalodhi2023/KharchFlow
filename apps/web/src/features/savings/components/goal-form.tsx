import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import { savingsGoalSchema, type SavingsGoal } from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useCurrency } from '@/hooks/use-currency'
import { useI18n } from '@/i18n'
import { describeError } from '@/lib/errors'
import { CURRENCIES } from '@spendwise/shared'
import { useCreateGoal, useUpdateGoal } from '../hooks'

interface GoalFormValues {
  name: string
  target_amount: string
  currency: string
  target_date: string
  description: string
}

interface GoalFormProps {
  open: boolean
  onClose: () => void
  goal?: SavingsGoal | null
}

export function GoalForm({ open, onClose, goal }: GoalFormProps) {
  const { t } = useI18n()
  const { currency } = useCurrency()
  const createGoal = useCreateGoal()
  const updateGoal = useUpdateGoal()
  const [formError, setFormError] = useState<string | null>(null)

  const isEditing = Boolean(goal)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<GoalFormValues>({
    defaultValues: { name: '', target_amount: '', currency, target_date: '', description: '' },
  })

  useEffect(() => {
    if (!open) return
    setFormError(null)
    reset({
      name: goal?.name ?? '',
      target_amount: goal ? String(goal.target_amount) : '',
      currency: goal?.currency ?? currency,
      target_date: goal?.target_date ?? '',
      description: goal?.description ?? '',
    })
  }, [open, goal, currency, reset])

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    const parsed = savingsGoalSchema.safeParse({
      name: values.name,
      target_amount: values.target_amount,
      currency: values.currency,
      target_date: values.target_date || null,
      description: values.description.trim() || null,
    })

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (typeof field === 'string') setError(field as keyof GoalFormValues, { message: issue.message })
      }
      setFormError(parsed.error.issues[0]?.message ?? 'Check the highlighted fields.')
      return
    }

    try {
      if (isEditing && goal) await updateGoal.mutateAsync({ id: goal.id, input: parsed.data })
      else await createGoal.mutateAsync(parsed.data)
      toast.success(t('savings.savedGoal'))
      onClose()
    } catch (error) {
      setFormError(describeError(error, 'Could not save this goal.'))
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? t('common.edit') : t('savings.new')}
      description={t('savings.description')}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="goal-form" isLoading={isSubmitting}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="goal-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <Field label={t('savings.name')} htmlFor="goal-name" error={errors.name?.message} required>
          <Input id="goal-name" invalid={Boolean(errors.name)} {...register('name')} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('savings.target')} htmlFor="goal-target" error={errors.target_amount?.message} required>
            <Input
              id="goal-target"
              inputMode="decimal"
              placeholder="0.00"
              invalid={Boolean(errors.target_amount)}
              {...register('target_amount')}
            />
          </Field>

          <Field label={t('savings.targetDate')} htmlFor="goal-date" error={errors.target_date?.message}>
            <Input id="goal-date" type="date" {...register('target_date')} />
          </Field>
        </div>

        <Field label={t('common.currency')} htmlFor="goal-currency" required>
          <Select id="goal-currency" {...register('currency')}>
            {CURRENCIES.map((option) => (
              <option key={option.code} value={option.code}>
                {option.code} — {option.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field label={t('planning.notes')} htmlFor="goal-description">
          <Textarea id="goal-description" rows={2} {...register('description')} />
        </Field>
      </form>
    </Modal>
  )
}
