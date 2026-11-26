import { z } from 'zod'
import {
  PAYMENT_METHODS,
  TRANSACTION_TYPES,
  TRANSACTIONS_PAGE_SIZE,
} from '../constants/domain'
import { isoDateSchema, moneySchema, nonEmptyText, uuidSchema } from './common'

export const transactionSchema = z
  .object({
    title: nonEmptyText(1, 140, 'Title'),
    amount: moneySchema,
    type: z.enum(TRANSACTION_TYPES, { errorMap: () => ({ message: 'Choose a transaction type' }) }),
    account_id: uuidSchema,
    transfer_account_id: z.string().uuid().nullable().optional(),
    category_id: z.string().uuid().nullable().optional(),
    transaction_date: isoDateSchema,
    payment_method: z.enum(PAYMENT_METHODS).nullable().optional(),
    description: z.string().trim().max(500, 'Description must be 500 characters or fewer').nullable().optional(),
    notes: z.string().trim().max(2000, 'Notes must be 2000 characters or fewer').nullable().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.type === 'transfer') {
      if (!values.transfer_account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['transfer_account_id'],
          message: 'Choose a destination account',
        })
      } else if (values.transfer_account_id === values.account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['transfer_account_id'],
          message: 'Choose a different destination account',
        })
      }
      if (values.category_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['category_id'],
          message: 'Transfers do not use categories',
        })
      }
      if (values.payment_method) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['payment_method'],
          message: 'Transfers do not use a payment method',
        })
      }
      return
    }

    // Non-transfer rows must not carry a destination account: the database
    // shape check rejects it, so fail here with a usable message instead.
    if (values.transfer_account_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['transfer_account_id'],
        message: 'Only transfers have a destination account',
      })
    }

    if (!values.category_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['category_id'],
        message: 'Choose a category',
      })
    }
  })

export type TransactionInput = z.infer<typeof transactionSchema>

export const TRANSACTION_SORT_FIELDS = ['transaction_date', 'amount', 'created_at'] as const
export const SORT_DIRECTIONS = ['asc', 'desc'] as const

export const transactionFilterSchema = z.object({
  search: z.string().trim().max(120, 'Search is too long').optional(),
  type: z.enum(['all', ...TRANSACTION_TYPES]).default('all'),
  account_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  date_from: isoDateSchema.nullable().optional(),
  date_to: isoDateSchema.nullable().optional(),
  sort_by: z.enum(TRANSACTION_SORT_FIELDS).default('transaction_date'),
  sort_dir: z.enum(SORT_DIRECTIONS).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(5).max(100).default(TRANSACTIONS_PAGE_SIZE),
})

export type TransactionFilterInput = z.infer<typeof transactionFilterSchema>
