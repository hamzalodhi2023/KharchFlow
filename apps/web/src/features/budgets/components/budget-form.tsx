import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import {
  BUDGET_PERIODS,
  BUDGET_PERIOD_LABELS,
  budgetSchema,
  type BudgetInput,
  type BudgetProgress,
} from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useCategories } from '@/features/categories/hooks'
import { useCurrency } from '@/hooks/use-currency'
import { currentMonthBounds, monthBounds } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { useCreateBudget, useUpdateBudget } from '../hooks'

interface BudgetFormProps {
  open: boolean
  onClose: () => void
  budget?: BudgetProgress | null
}

export function BudgetForm({ open, onClose, budget }: BudgetFormProps) {
  const { data: categories } = useCategories()
  const { currency } = useCurrency()
  const createBudget = useCreateBudget()
  const updateBudget = useUpdateBudget()
  const [formError, setFormError] = useState<string | null>(null)

  const isEditing = Boolean(budget)
  const defaults = currentMonthBounds()

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<BudgetInput>({
    resolver: zodResolver(budgetSchema),
    defaultValues: {
      name: '',
      amount: 0,
      period: 'monthly',
      category_id: null,
      start_date: defaults.start,
      end_date: defaults.end,
    },
  })

  const period = watch('period')
  const startDate = watch('start_date')
  const categoryId = watch('category_id')

  useEffect(() => {
    if (!open) return
    setFormError(null)
    reset(
      budget
        ? {
            name: budget.name,
            amount: budget.amount,
            period: budget.period,
            category_id: budget.category_id ?? null,
            start_date: budget.start_date,
            end_date: budget.end_date,
          }
        : {
            name: '',
            amount: 0,
            period: 'monthly',
            category_id: null,
            start_date: defaults.start,
            end_date: defaults.end,
          },
    )
  }, [open, budget, defaults.start, defaults.end, reset])

  const expenseCategories = (categories ?? []).filter((category) => category.type === 'expense')

  const handleMonthChange = (month: string) => {
    if (!month) return
    const bounds = monthBounds(`${month}-01`)
    setValue('start_date', bounds.start, { shouldValidate: true })
    setValue('end_date', bounds.end, { shouldValidate: true })
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      if (isEditing && budget) {
        await updateBudget.mutateAsync({ id: budget.budget_id, input: values })
        toast.success('Budget updated')
      } else {
        await createBudget.mutateAsync(values)
        toast.success('Budget created')
      }
      onClose()
    } catch (error) {
      setFormError(describeError(error, 'Could not save the budget.'))
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit budget' : 'New budget'}
      description="Budget spend is calculated from transactions, so only the limit and dates are stored."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="budget-form" isLoading={isSubmitting}>
            {isEditing ? 'Save changes' : 'Create budget'}
          </Button>
        </>
      }
    >
      <form id="budget-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <Field label="Budget name" htmlFor="budget-name" error={errors.name?.message} required>
          <Input
            id="budget-name"
            placeholder="e.g. Groceries"
            invalid={Boolean(errors.name)}
            {...register('name')}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Limit (${currency})`} htmlFor="budget-amount" error={errors.amount?.message} required>
            <Input
              id="budget-amount"
              inputMode="decimal"
              placeholder="0.00"
              invalid={Boolean(errors.amount)}
              {...register('amount')}
            />
          </Field>

          <Field label="Period" htmlFor="budget-period" error={errors.period?.message} required>
            <Select id="budget-period" invalid={Boolean(errors.period)} {...register('period')}>
              {BUDGET_PERIODS.map((option) => (
                <option key={option} value={option}>
                  {BUDGET_PERIOD_LABELS[option]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          label="Category"
          htmlFor="budget-category"
          error={errors.category_id?.message}
          hint="Leave empty for a total-spending budget covering every expense category."
        >
          <Select
            id="budget-category"
            value={categoryId ?? ''}
            onChange={(event) =>
              setValue('category_id', event.target.value ? event.target.value : null, {
                shouldValidate: true,
              })
            }
          >
            <option value="">All spending</option>
            {expenseCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.is_default ? '' : ' (custom)'}
              </option>
            ))}
          </Select>
        </Field>

        {period === 'monthly' ? (
          <Field
            label="Month"
            htmlFor="budget-month"
            error={errors.start_date?.message ?? errors.end_date?.message}
            hint="A monthly budget always covers the whole calendar month."
            required
          >
            <Input
              id="budget-month"
              type="month"
              value={startDate ? startDate.slice(0, 7) : ''}
              onChange={(event) => handleMonthChange(event.target.value)}
              invalid={Boolean(errors.start_date ?? errors.end_date)}
            />
          </Field>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start date" htmlFor="budget-start" error={errors.start_date?.message} required>
              <Input
                id="budget-start"
                type="date"
                invalid={Boolean(errors.start_date)}
                {...register('start_date')}
              />
            </Field>
            <Field label="End date" htmlFor="budget-end" error={errors.end_date?.message} required>
              <Input
                id="budget-end"
                type="date"
                min={startDate || undefined}
                invalid={Boolean(errors.end_date)}
                {...register('end_date')}
              />
            </Field>
          </div>
        )}
      </form>
    </Modal>
  )
}
