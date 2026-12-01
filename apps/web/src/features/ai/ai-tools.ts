import { z } from 'zod'
import { isOffline } from '@/offline/api'
import * as transactionsService from '@/services/transactions'
import * as accountsService from '@/services/accounts'
import * as budgetsService from '@/services/budgets'
import * as savingsService from '@/services/savings'
import * as billsService from '@/services/bills'
import * as analyticsService from '@/services/analytics'
import type { TransactionInput } from '@spendwise/shared'

// ---------------------------------------------------------------------------
// Zod schemas for validating AI-generated arguments
// ---------------------------------------------------------------------------

export const CreateTransactionSchema = z.object({
  type: z.enum(['income', 'expense', 'transfer']),
  amount: z.number().positive().max(1_000_000_000),
  account_id: z.string().uuid(),
  transfer_account_id: z.string().uuid().optional().nullable(),
  category_id: z.string().uuid().optional().nullable(),
  title: z.string().min(1).max(200),
  transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().max(500).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  payment_method: z.string().max(50).optional().nullable(),
})

export const CreateBudgetSchema = z.object({
  name: z.string().min(1).max(120),
  amount: z.number().positive().max(1_000_000_000),
  period: z.enum(['monthly', 'custom']),
  category_id: z.string().uuid().optional().nullable(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export const CreateSavingsGoalSchema = z.object({
  name: z.string().min(1).max(120),
  target_amount: z.number().positive().max(1_000_000_000),
  currency: z.string().length(3).optional(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  description: z.string().max(500).optional().nullable(),
})

export const AddContributionSchema = z.object({
  goal_id: z.string().uuid(),
  amount: z.number().positive().max(1_000_000_000),
  contribution_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(500).optional().nullable(),
})

export const CreateBillSchema = z.object({
  name: z.string().min(1).max(120),
  amount: z.number().positive().max(1_000_000_000).optional().nullable(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  frequency: z.enum(['once', 'weekly', 'monthly', 'yearly']),
  category_id: z.string().uuid().optional().nullable(),
  reminder_days: z.number().int().min(0).max(30).optional(),
  notes: z.string().max(500).optional().nullable(),
})

// ---------------------------------------------------------------------------
// Gemini function declarations
// ---------------------------------------------------------------------------

export const AI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'get_accounts',
        description: 'List all of the user accounts with their current balances and currencies.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
      {
        name: 'get_monthly_summary',
        description: 'Get income, expenses, net savings and transaction count for a given month (YYYY-MM). Defaults to current month.',
        parameters: {
          type: 'object',
          properties: {
            month: { type: 'string', description: 'Month in YYYY-MM format. Omit for current month.' },
          },
          required: [],
        },
      },
      {
        name: 'get_top_categories',
        description: 'Get the top spending categories for a month.',
        parameters: {
          type: 'object',
          properties: {
            month: { type: 'string', description: 'Month in YYYY-MM format. Omit for current month.' },
            limit: { type: 'number', description: 'Number of categories. Default 5.' },
          },
          required: [],
        },
      },
      {
        name: 'create_transaction',
        description: 'Create a new income, expense or transfer transaction. Always confirm amount and account with the user first when ambiguous.',
        parameters: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['income', 'expense', 'transfer'] },
            amount: { type: 'number' },
            account_id: { type: 'string' },
            transfer_account_id: { type: 'string' },
            category_id: { type: 'string' },
            title: { type: 'string' },
            transaction_date: { type: 'string', description: 'YYYY-MM-DD' },
            description: { type: 'string' },
            notes: { type: 'string' },
            payment_method: { type: 'string' },
          },
          required: ['type', 'amount', 'account_id', 'title', 'transaction_date'],
        },
      },
      {
        name: 'create_budget',
        description: 'Create a new budget for a period.',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            amount: { type: 'number' },
            period: { type: 'string', enum: ['monthly', 'custom'] },
            category_id: { type: 'string' },
            start_date: { type: 'string', description: 'YYYY-MM-DD' },
            end_date: { type: 'string', description: 'YYYY-MM-DD' },
          },
          required: ['name', 'amount', 'period', 'start_date', 'end_date'],
        },
      },
      {
        name: 'create_savings_goal',
        description: 'Create a new savings goal.',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            target_amount: { type: 'number' },
            currency: { type: 'string' },
            target_date: { type: 'string', description: 'YYYY-MM-DD' },
            description: { type: 'string' },
          },
          required: ['name', 'target_amount'],
        },
      },
      {
        name: 'add_savings_contribution',
        description: 'Add money to an existing savings goal.',
        parameters: {
          type: 'object',
          properties: {
            goal_id: { type: 'string' },
            amount: { type: 'number' },
            contribution_date: { type: 'string', description: 'YYYY-MM-DD' },
            notes: { type: 'string' },
          },
          required: ['goal_id', 'amount'],
        },
      },
      {
        name: 'create_bill',
        description: 'Create a new bill/reminder.',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            amount: { type: 'number' },
            due_date: { type: 'string', description: 'YYYY-MM-DD' },
            frequency: { type: 'string', enum: ['once', 'weekly', 'monthly', 'yearly'] },
            category_id: { type: 'string' },
            reminder_days: { type: 'number' },
            notes: { type: 'string' },
          },
          required: ['name', 'due_date', 'frequency'],
        },
      },
      {
        name: 'list_upcoming_bills',
        description: 'List upcoming and overdue bills.',
        parameters: {
          type: 'object',
          properties: {
            days: { type: 'number', description: 'Look-ahead window in days. Default 30.' },
          },
          required: [],
        },
      },
      {
        name: 'delete_transaction',
        description: 'Delete a transaction. This requires explicit user confirmation before execution.',
        parameters: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
      },
      {
        name: 'mark_bill_paid',
        description: 'Mark a bill payment as paid. Requires confirmation.',
        parameters: {
          type: 'object',
          properties: { bill_id: { type: 'string' }, due_date: { type: 'string' }, amount: { type: 'number' } },
          required: ['bill_id', 'due_date'],
        },
      },
    ],
  },
]

export type ToolResult =
  | { kind: 'ok'; data: unknown; summary: string }
  | { kind: 'error'; error: string }
  | { kind: 'confirm'; action: string; payload: Record<string, unknown>; message: string }

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function monthBounds(month?: string): { start: string; end: string } {
  const now = new Date()
  const m = month ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const parts = m.split('-').map(Number)
  const y = parts[0] as number
  const mo = parts[1] as number
  const start = `${y}-${String(mo).padStart(2, '0')}-01`
  const lastDay = new Date(y, mo, 0).getDate()
  const end = `${y}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { start, end }
}

export async function executeTool(name: string, rawArgs: Record<string, unknown>): Promise<ToolResult> {
  if (isOffline()) {
    return { kind: 'error', error: 'You are offline. AI actions that need the server are unavailable.' }
  }

  try {
    switch (name) {
      case 'get_accounts': {
        const rows = await accountsService.fetchAccountBalances()
        return { kind: 'ok', data: rows, summary: `Found ${rows.length} account(s).` }
      }
      case 'get_monthly_summary': {
        const month = typeof rawArgs.month === 'string' ? rawArgs.month : undefined
        const { start, end } = monthBounds(month)
        const summary = await analyticsService.fetchFinancialSummary(start, end)
        return { kind: 'ok', data: { month: month ?? 'current', ...summary }, summary: 'Monthly summary loaded.' }
      }
      case 'get_top_categories': {
        const month = typeof rawArgs.month === 'string' ? rawArgs.month : undefined
        const limit = typeof rawArgs.limit === 'number' ? rawArgs.limit : 5
        const { start, end } = monthBounds(month)
        const rows = await analyticsService.fetchTopSpendingCategories(start, end, limit)
        return { kind: 'ok', data: rows, summary: `Top ${rows.length} categories loaded.` }
      }
      case 'create_transaction': {
        const parsed = CreateTransactionSchema.safeParse(rawArgs)
        if (!parsed.success) return { kind: 'error', error: parsed.error.issues.map((i) => i.message).join('; ') }
        const input: TransactionInput = {
          type: parsed.data.type,
          amount: parsed.data.amount,
          account_id: parsed.data.account_id,
          transfer_account_id: parsed.data.transfer_account_id ?? undefined,
          category_id: parsed.data.category_id ?? undefined,
          title: parsed.data.title,
          transaction_date: parsed.data.transaction_date,
          description: parsed.data.description ?? undefined,
          notes: parsed.data.notes ?? undefined,
          payment_method: (parsed.data.payment_method ?? undefined) as TransactionInput['payment_method'],
        }
        const row = await transactionsService.createTransaction(input)
        return { kind: 'ok', data: row, summary: `Created ${parsed.data.type} of ${parsed.data.amount}.` }
      }
      case 'create_budget': {
        const parsed = CreateBudgetSchema.safeParse(rawArgs)
        if (!parsed.success) return { kind: 'error', error: parsed.error.issues.map((i) => i.message).join('; ') }
        const row = await budgetsService.createBudget({
          name: parsed.data.name,
          amount: parsed.data.amount,
          period: parsed.data.period,
          category_id: parsed.data.category_id ?? undefined,
          start_date: parsed.data.start_date,
          end_date: parsed.data.end_date,
        })
        return { kind: 'ok', data: row, summary: `Budget "${parsed.data.name}" created.` }
      }
      case 'create_savings_goal': {
        const parsed = CreateSavingsGoalSchema.safeParse(rawArgs)
        if (!parsed.success) return { kind: 'error', error: parsed.error.issues.map((i) => i.message).join('; ') }
        const profile = await (await import('@/services/profile')).fetchProfile((await (await import('@/services/session')).requireUserId()))
        const row = await savingsService.createSavingsGoal({
          name: parsed.data.name,
          target_amount: parsed.data.target_amount,
          currency: parsed.data.currency ?? profile.preferred_currency ?? 'PKR',
          target_date: parsed.data.target_date ?? null,
          description: parsed.data.description ?? null,
        })
        return { kind: 'ok', data: row, summary: `Savings goal "${parsed.data.name}" created.` }
      }
      case 'add_savings_contribution': {
        const parsed = AddContributionSchema.safeParse(rawArgs)
        if (!parsed.success) return { kind: 'error', error: parsed.error.issues.map((i) => i.message).join('; ') }
        const row = await savingsService.addSavingsContribution({
          goal_id: parsed.data.goal_id,
          amount: parsed.data.amount,
          kind: 'deposit',
          contribution_date: parsed.data.contribution_date ?? todayIso(),
          note: parsed.data.notes ?? null,
        })
        return { kind: 'ok', data: row, summary: `Added ${parsed.data.amount} to goal.` }
      }
      case 'create_bill': {
        const parsed = CreateBillSchema.safeParse(rawArgs)
        if (!parsed.success) return { kind: 'error', error: parsed.error.issues.map((i) => i.message).join('; ') }
        const profile = await (await import('@/services/profile')).fetchProfile((await (await import('@/services/session')).requireUserId()))
        const row = await billsService.createBill({
          name: parsed.data.name,
          amount: parsed.data.amount ?? null,
          currency: profile.preferred_currency ?? 'PKR',
          due_date: parsed.data.due_date,
          frequency: parsed.data.frequency,
          category_id: parsed.data.category_id ?? null,
          reminder_days_before: parsed.data.reminder_days ?? 3,
          notes: parsed.data.notes ?? null,
        })
        return { kind: 'ok', data: row, summary: `Bill "${parsed.data.name}" created.` }
      }
      case 'list_upcoming_bills': {
        const data = await billsService.fetchBillsData()
        const now = new Date()
        const horizon = typeof rawArgs.days === 'number' ? rawArgs.days : 30
        const cutoff = new Date(now.getTime() + horizon * 86400000).toISOString().slice(0, 10)
        const rows = data.bills.filter((b) => b.due_date <= cutoff)
        return { kind: 'ok', data: rows, summary: `Found ${rows.length} upcoming bill(s).` }
      }
      case 'delete_transaction': {
        const id = String(rawArgs.id ?? '')
        if (!id) return { kind: 'error', error: 'Missing transaction id' }
        return {
          kind: 'confirm',
          action: 'delete_transaction',
          payload: { id },
          message: `Delete transaction ${id}? This cannot be undone.`,
        }
      }
      case 'mark_bill_paid': {
        const billId = String(rawArgs.bill_id ?? '')
        const dueDate = String(rawArgs.due_date ?? '')
        if (!billId || !dueDate) return { kind: 'error', error: 'Missing bill_id or due_date' }
        const amount = typeof rawArgs.amount === 'number' ? rawArgs.amount : undefined
        return {
          kind: 'confirm',
          action: 'mark_bill_paid',
          payload: { bill_id: billId, due_date: dueDate, amount },
          message: `Mark bill ${billId} as paid on ${dueDate}?`,
        }
      }
      default:
        return { kind: 'error', error: `Unknown tool: ${name}` }
    }
  } catch (err) {
    return { kind: 'error', error: err instanceof Error ? err.message : String(err) }
  }
}

export async function executeConfirmed(action: string, payload: Record<string, unknown>): Promise<ToolResult> {
  if (isOffline()) return { kind: 'error', error: 'You are offline.' }
  try {
    if (action === 'delete_transaction') {
      await transactionsService.deleteTransaction(String(payload.id))
      return { kind: 'ok', data: { id: payload.id }, summary: 'Transaction deleted.' }
    }
    if (action === 'mark_bill_paid') {
      const billsData = await billsService.fetchBillsData()
      const bill = billsData.bills.find((b) => b.id === String(payload.bill_id))
      if (!bill) throw new Error('Bill not found')
      await billsService.markBillPaid(bill, String(payload.due_date))
      return { kind: 'ok', data: payload, summary: 'Bill marked as paid.' }
    }
    return { kind: 'error', error: `Unknown action: ${action}` }
  } catch (err) {
    return { kind: 'error', error: err instanceof Error ? err.message : String(err) }
  }
}
