import { z } from 'zod'
import { BILL_FREQUENCIES } from '../constants/domain'
import {
  currencyCodeSchema,
  isoDateSchema,
  moneySchema,
  nonEmptyText,
  uuidSchema,
} from './common'

export const billSchema = z.object({
  name: nonEmptyText(1, 80, 'Bill name'),
  category_id: uuidSchema.nullable().optional(),
  amount: moneySchema.nullable().optional(),
  currency: currencyCodeSchema,
  due_date: isoDateSchema,
  frequency: z.enum(BILL_FREQUENCIES, {
    errorMap: () => ({ message: 'Choose how often this bill repeats' }),
  }),
  reminder_days_before: z.coerce
    .number()
    .int('Use a whole number of days')
    .min(0, 'Reminders cannot start before the due date')
    .max(30, 'Remind at most 30 days ahead'),
  notes: z.string().trim().max(500, 'Notes must be 500 characters or fewer').nullable().optional(),
})

export type BillInput = z.infer<typeof billSchema>

/** Marking a bill paid records one payment for its current due date. */
export const markBillPaidSchema = z.object({
  bill_id: uuidSchema,
  paid_on: isoDateSchema,
  amount: moneySchema.nullable().optional(),
})

export type MarkBillPaidInput = z.infer<typeof markBillPaidSchema>

export const billReminderSchema = z.object({
  enabled: z.boolean(),
  days_before: z.coerce.number().int().min(0).max(30),
})

export type BillReminderPreferences = z.infer<typeof billReminderSchema>
