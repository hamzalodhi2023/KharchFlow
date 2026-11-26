import { z } from 'zod'
import { BUDGET_PERIODS, MAX_NAME_LENGTH } from '../constants/domain'
import { isoDateSchema, moneySchema, monthBounds, nonEmptyText, uuidSchema } from './common'

export const budgetSchema = z
  .object({
    name: nonEmptyText(1, MAX_NAME_LENGTH, 'Budget name'),
    amount: moneySchema,
    period: z.enum(BUDGET_PERIODS, { errorMap: () => ({ message: 'Choose a budget period' }) }),
    category_id: uuidSchema.nullable().optional(),
    start_date: isoDateSchema,
    end_date: isoDateSchema,
  })
  .superRefine((values, ctx) => {
    if (values.end_date < values.start_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['end_date'],
        message: 'End date must be on or after the start date',
      })
      return
    }

    if (values.period === 'monthly') {
      // Must match budgets_monthly_alignment_chk exactly: the range is the first
      // through the last day of the month the start date falls in.
      const bounds = monthBounds(values.start_date)
      if (values.start_date !== bounds.start || values.end_date !== bounds.end) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['start_date'],
          message: 'A monthly budget must cover exactly one calendar month',
        })
      }
    }
  })

export type BudgetInput = z.infer<typeof budgetSchema>

export const budgetFilterSchema = z.object({
  active_only: z.boolean().default(false),
  category_id: uuidSchema.nullable().optional(),
})

export type BudgetFilterInput = z.infer<typeof budgetFilterSchema>
