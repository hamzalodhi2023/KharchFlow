import { z } from 'zod'
import { ACCOUNT_TYPES, MAX_NAME_LENGTH } from '../constants/domain'
import { currencyCodeSchema, isoDateSchema, moneySchema, nonEmptyText, signedMoneySchema, uuidSchema } from './common'

export const accountSchema = z.object({
  name: nonEmptyText(1, MAX_NAME_LENGTH, 'Account name'),
  account_type: z.enum(ACCOUNT_TYPES, { errorMap: () => ({ message: 'Choose an account type' }) }),
  opening_balance: signedMoneySchema.default(0),
  /** The date the opening balance belongs to; transactions may not precede it. */
  opening_date: isoDateSchema,
  currency: currencyCodeSchema,
})

export type AccountInput = z.infer<typeof accountSchema>

export const transferSchema = z
  .object({
    from_account_id: uuidSchema,
    to_account_id: uuidSchema,
    amount: moneySchema,
    transaction_date: isoDateSchema,
    title: nonEmptyText(1, 140, 'Title').default('Transfer'),
    description: z.string().trim().max(500, 'Description must be 500 characters or fewer').optional(),
    notes: z.string().trim().max(2000, 'Notes must be 2000 characters or fewer').optional(),
  })
  .superRefine((values, ctx) => {
    if (values.from_account_id === values.to_account_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to_account_id'],
        message: 'Choose a different destination account',
      })
    }
  })

export type TransferInput = z.infer<typeof transferSchema>
