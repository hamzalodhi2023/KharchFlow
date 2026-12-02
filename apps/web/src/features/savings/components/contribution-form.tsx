import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import {
  savingsContributionSchema,
  type ContributionKind,
  type SavingsGoal,
} from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useI18n } from '@/i18n'
import { todayIso } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { contributionAmountError } from '../goal-math'
import { useAddContribution } from '../hooks'

interface ContributionFormValues {
  amount: string
  contribution_date: string
}

interface ContributionFormProps {
  open: boolean
  onClose: () => void
  goal: SavingsGoal | null
  /** Money the goal has saved so far; a withdrawal can never exceed it. */
  available?: number
  kind: ContributionKind
}

export function ContributionForm({ open, onClose, goal, available = 0, kind }: ContributionFormProps) {
  const { t } = useI18n()
  const addContribution = useAddContribution()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ContributionFormValues>({
    defaultValues: { amount: '', contribution_date: todayIso() },
  })

  useEffect(() => {
    if (!open) return
    setFormError(null)
    reset({ amount: '', contribution_date: todayIso() })
  }, [open, reset])

  const onSubmit = handleSubmit(async (values) => {
    if (!goal) return
    setFormError(null)
    const parsed = savingsContributionSchema.safeParse({
      goal_id: goal.id,
      amount: values.amount,
      kind,
      contribution_date: values.contribution_date,
      note: null,
    })

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (field === 'amount' || field === 'contribution_date') {
          setError(field, { message: issue.message })
        }
      }
      setFormError(parsed.error.issues[0]?.message ?? 'Check the highlighted fields.')
      return
    }

    const amountError = contributionAmountError(kind, parsed.data.amount, available)
    if (amountError) {
      setError('amount', { message: amountError })
      setFormError(amountError)
      return
    }

    try {
      await addContribution.mutateAsync(parsed.data)
      toast.success(t('savings.saved'))
      onClose()
    } catch (error) {
      setFormError(describeError(error, 'Could not save this contribution.'))
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={kind === 'deposit' ? t('savings.add') : t('savings.withdraw')}
      description={goal?.name}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="contribution-form" isLoading={isSubmitting}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="contribution-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <Field label={t('bills.amount')} htmlFor="contribution-amount" error={errors.amount?.message} required>
          <Input
            id="contribution-amount"
            inputMode="decimal"
            placeholder="0.00"
            invalid={Boolean(errors.amount)}
            {...register('amount')}
          />
        </Field>

        <Field
          label={t('planning.date')}
          htmlFor="contribution-date"
          error={errors.contribution_date?.message}
          required
        >
          <Input id="contribution-date" type="date" {...register('contribution_date')} />
        </Field>
      </form>
    </Modal>
  )
}
