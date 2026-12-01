import { z } from 'zod'
import { PAYMENT_METHODS, RECURRENCE_FREQUENCIES } from '../constants/domain'
import { isoDateSchema, moneySchema, nonEmptyText, uuidSchema } from './common'

/**
 * A recurring schedule. Transfers are intentionally not supported: a schedule
 * creates exactly one income or expense row per occurrence, so a replay can
 * never move money twice between two accounts.
 */
export const recurringTransactionSchema = z
  .object({
    title: nonEmptyText(1, 140, 'Title'),
    amount: moneySchema,
    type: z.enum(['income', 'expense'], {
      errorMap: () => ({ message: 'Choose income or expense' }),
    }),
    account_id: uuidSchema,
    category_id: uuidSchema,
    payment_method: z.enum(PAYMENT_METHODS).nullable().optional(),
    frequency: z.enum(RECURRENCE_FREQUENCIES, {
      errorMap: () => ({ message: 'Choose how often this repeats' }),
    }),
    start_date: isoDateSchema,
    end_date: isoDateSchema.nullable().optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description must be 500 characters or fewer')
      .nullable()
      .optional(),
  })
  .superRefine((values, ctx) => {
    if (values.end_date && values.end_date < values.start_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['end_date'],
        message: 'End date must be on or after the start date',
      })
    }
  })

export type RecurringTransactionInput = z.infer<typeof recurringTransactionSchema>

export const recurringStatusActionSchema = z.object({
  status: z.enum(['active', 'paused', 'cancelled']),
})

export type RecurringStatusAction = z.infer<typeof recurringStatusActionSchema>
