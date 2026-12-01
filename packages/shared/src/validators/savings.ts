import { z } from 'zod'
import { CONTRIBUTION_KINDS, GOAL_STATUSES } from '../constants/domain'
import {
  currencyCodeSchema,
  isoDateSchema,
  moneySchema,
  nonEmptyText,
  uuidSchema,
} from './common'

export const savingsGoalSchema = z.object({
  name: nonEmptyText(1, 80, 'Goal name'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be 500 characters or fewer')
    .nullable()
    .optional(),
  target_amount: moneySchema,
  currency: currencyCodeSchema,
  target_date: isoDateSchema.nullable().optional(),
})

export type SavingsGoalInput = z.infer<typeof savingsGoalSchema>

/**
 * A contribution is always a positive amount; `kind` decides the direction.
 * That keeps the CHECK constraint simple and makes summing a goal unambiguous.
 */
export const savingsContributionSchema = z.object({
  goal_id: uuidSchema,
  amount: moneySchema,
  kind: z.enum(CONTRIBUTION_KINDS, { errorMap: () => ({ message: 'Choose deposit or withdrawal' }) }),
  contribution_date: isoDateSchema,
  note: z.string().trim().max(500, 'Note must be 500 characters or fewer').nullable().optional(),
})

export type SavingsContributionInput = z.infer<typeof savingsContributionSchema>

export const goalStatusSchema = z.object({
  status: z.enum(GOAL_STATUSES),
})

export type GoalStatusInput = z.infer<typeof goalStatusSchema>
