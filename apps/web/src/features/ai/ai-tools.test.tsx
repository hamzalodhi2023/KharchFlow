import { describe, it, expect, vi, beforeEach } from 'vitest'

import { executeTool, executeConfirmed, CreateTransactionSchema, CreateBudgetSchema } from './ai-tools'

// ---------------------------------------------------------------------------
// Mock services
// ---------------------------------------------------------------------------
vi.mock('@/services/accounts', () => ({
  fetchAccountBalances: vi.fn(),
}))

vi.mock('@/services/analytics', () => ({
  fetchFinancialSummary: vi.fn(),
  fetchTopSpendingCategories: vi.fn(),
}))

vi.mock('@/services/transactions', () => ({
  createTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
}))

vi.mock('@/services/budgets', () => ({
  createBudget: vi.fn(),
}))

vi.mock('@/services/savings', () => ({
  createSavingsGoal: vi.fn(),
  addSavingsContribution: vi.fn(),
}))

vi.mock('@/services/bills', () => ({
  createBill: vi.fn(),
  fetchBillsData: vi.fn(),
  markBillPaid: vi.fn(),
}))

vi.mock('@/services/profile', () => ({
  fetchProfile: vi.fn(),
}))

vi.mock('@/services/session', () => ({
  requireUserId: vi.fn(),
}))

import * as accountsService from '@/services/accounts'
import * as analyticsService from '@/services/analytics'
import * as transactionsService from '@/services/transactions'
import * as profileService from '@/services/profile'
import * as sessionService from '@/services/session'
import * as budgetsService from '@/services/budgets'
import * as savingsService from '@/services/savings'
import * as billsService from '@/services/bills'

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------
const mockAccounts = [{ id: 'acct-1', balance: 50000, currency: 'PKR' }]
const mockSummary = { income: 100000, expenses: 60000, netSavings: 40000, transactionCount: 12 }
const mockCategories = [{ name: 'Food', total: 15000 }, { name: 'Rent', total: 20000 }]
const mockTransaction = { id: 'tx-1', title: 'Lunch', type: 'expense', amount: 800 }
const mockBill = { id: 'bill-1', name: 'Internet', due_date: '2026-12-01', amount: 2500 }
const mockGoal = { id: 'goal-1', name: 'Laptop', target_amount: 100000 }

// ---------------------------------------------------------------------------
// Mock implementations
// ---------------------------------------------------------------------------
vi.mocked(accountsService.fetchAccountBalances).mockResolvedValue(mockAccounts as any)
vi.mocked(analyticsService.fetchFinancialSummary).mockResolvedValue(mockSummary as any)
vi.mocked(analyticsService.fetchTopSpendingCategories).mockResolvedValue(mockCategories as any)
vi.mocked(transactionsService.createTransaction).mockResolvedValue(mockTransaction as any)
vi.mocked(budgetsService.createBudget).mockResolvedValue({ id: 'budget-1' } as any)
vi.mocked(savingsService.createSavingsGoal).mockResolvedValue(mockGoal as any)
vi.mocked(savingsService.addSavingsContribution).mockResolvedValue({ id: 'contribution-1' } as any)
vi.mocked(billsService.createBill).mockResolvedValue(mockBill as any)
vi.mocked(billsService.fetchBillsData).mockResolvedValue({ bills: [mockBill] } as any)
vi.mocked(billsService.markBillPaid).mockResolvedValue(undefined as any)

vi.mocked(sessionService.requireUserId).mockResolvedValue('user-1' as any)
vi.mocked(profileService.fetchProfile).mockResolvedValue({ preferred_currency: 'PKR' } as any)

// ---------------------------------------------------------------------------
describe('AI Tools: executeTool', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(accountsService.fetchAccountBalances).mockResolvedValue(mockAccounts as any)
    vi.mocked(analyticsService.fetchFinancialSummary).mockResolvedValue(mockSummary as any)
    vi.mocked(analyticsService.fetchTopSpendingCategories).mockResolvedValue(mockCategories as any)
    vi.mocked(transactionsService.createTransaction).mockResolvedValue(mockTransaction as any)
    vi.mocked(transactionsService.deleteTransaction).mockResolvedValue(undefined as any)
    vi.mocked(budgetsService.createBudget).mockResolvedValue({ id: 'budget-1' } as any)
    vi.mocked(savingsService.createSavingsGoal).mockResolvedValue(mockGoal as any)
    vi.mocked(savingsService.addSavingsContribution).mockResolvedValue({ id: 'contribution-1' } as any)
    vi.mocked(billsService.createBill).mockResolvedValue(mockBill as any)
    vi.mocked(billsService.fetchBillsData).mockResolvedValue({ bills: [mockBill] } as any)
    vi.mocked(billsService.markBillPaid).mockResolvedValue(undefined as any)
    vi.mocked(sessionService.requireUserId).mockResolvedValue('user-1' as any)
    vi.mocked(profileService.fetchProfile).mockResolvedValue({ preferred_currency: 'PKR' } as any)
  })

  it('should execute get_accounts and return data', async () => {
    const result: any = await executeTool('get_accounts', {})
    expect(result.kind).toBe('ok')
    expect((result.data as any[]).length).toBe(1)
    expect(result.summary).toBe('Found 1 account(s).')
  })

  it('should execute get_monthly_summary and return data', async () => {
    const result: any = await executeTool('get_monthly_summary', { month: '2026-11' })
    expect(result.kind).toBe('ok')
    expect(result.data.month).toBe('2026-11')
    expect(result.summary).toBe('Monthly summary loaded.')
  })

  it('should execute get_top_categories and return data', async () => {
    const result: any = await executeTool('get_top_categories', { limit: 3 })
    expect(result.kind).toBe('ok')
    expect(result.data.length).toBe(2)
    expect(result.summary).toBe('Top 2 categories loaded.')
  })

  it('should execute create_transaction with valid schema', async () => {
    const result: any = await executeTool('create_transaction', {
      type: 'expense',
      amount: 800,
      account_id: '11111111-1111-4111-8111-111111111111',
      title: 'Lunch',
      transaction_date: '2026-11-30',
    })
    expect(result.kind).toBe('ok')
    expect(result.data.title).toBe('Lunch')
    expect(result.summary).toBe('Created expense of 800.')
  })

  it('should execute create_budget and return data', async () => {
    const result: any = await executeTool('create_budget', {
      name: 'Monthly Budget',
      amount: 50000,
      period: 'monthly',
      start_date: '2026-12-01',
      end_date: '2026-12-31',
    })
    expect(result.kind).toBe('ok')
    expect(result.summary).toContain('Budget')
  })

  it('should execute create_savings_goal and return data', async () => {
    const result: any = await executeTool('create_savings_goal', {
      name: 'Laptop',
      target_amount: 100000,
    })
    expect(result.kind).toBe('ok')
    expect(result.data.name).toBe('Laptop')
    expect(result.summary).toContain('Savings goal')
  })

  it('should execute add_savings_contribution and return data', async () => {
    const result: any = await executeTool('add_savings_contribution', {
      goal_id: '22222222-2222-4222-8222-222222222222',
      amount: 5000,
    })
    expect(result.kind).toBe('ok')
    expect(result.summary).toContain('Added 5000 to goal')
  })

  it('should execute create_bill and return data', async () => {
    const result: any = await executeTool('create_bill', {
      name: 'Internet',
      due_date: '2026-12-01',
      frequency: 'monthly',
    })
    expect(result.kind).toBe('ok')
    expect(result.summary).toContain('Bill')
  })

  it('should execute list_upcoming_bills and return data', async () => {
    const result: any = await executeTool('list_upcoming_bills', { days: 30 })
    expect(result.kind).toBe('ok')
    expect(result.data.length).toBeGreaterThanOrEqual(0)
    expect(result.summary).toContain('upcoming bill')
  })

  it('should return error for unknown tool', async () => {
    const result: any = await executeTool('nonexistent_tool', {})
    expect(result.kind).toBe('error')
    expect(result.error).toBe('Unknown tool: nonexistent_tool')
  })

  it('should require confirmation for delete_transaction', async () => {
    const result: any = await executeTool('delete_transaction', { id: 'tx-1' })
    expect(result.kind).toBe('confirm')
    expect(result.action).toBe('delete_transaction')
    expect(result.payload).toEqual({ id: 'tx-1' })
    expect(result.message).toContain('Delete transaction')
  })

  it('should require confirmation for mark_bill_paid', async () => {
    const result: any = await executeTool('mark_bill_paid', { bill_id: 'bill-1', due_date: '2026-12-01' })
    expect(result.kind).toBe('confirm')
    expect(result.action).toBe('mark_bill_paid')
    expect(result.payload).toEqual({ bill_id: 'bill-1', due_date: '2026-12-01' })
    expect(result.message).toContain('Mark bill')
  })

  it('should return error for missing delete id', async () => {
    const result: any = await executeTool('delete_transaction', {})
    expect(result.kind).toBe('error')
    expect(result.error).toBe('Missing transaction id')
  })

  it('should return error for missing bill_id or due_date', async () => {
    const result: any = await executeTool('mark_bill_paid', {})
    expect(result.kind).toBe('error')
    expect(result.error).toBe('Missing bill_id or due_date')
  })

  it('should handle multiple tool calls in sequence', async () => {
    const r1: any = await executeTool('get_accounts', {})
    const r2: any = await executeTool('get_monthly_summary', { month: '2026-11' })
    expect(r1.kind).toBe('ok')
    expect(r2.kind).toBe('ok')
    expect(r1.summary).toBe('Found 1 account(s).')
    expect(r2.summary).toBe('Monthly summary loaded.')
  })
})

describe('AI Tools: executeConfirmed', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(billsService.fetchBillsData).mockResolvedValue({ bills: [mockBill] } as any)
  })

  it('should execute delete_transaction confirmation', async () => {
    const result: any = await executeConfirmed('delete_transaction', { id: 'tx-1' })
    expect(result.kind).toBe('ok')
    expect(result.summary).toBe('Transaction deleted.')
  })

  it('should execute mark_bill_paid confirmation', async () => {
    const result: any = await executeConfirmed('mark_bill_paid', { bill_id: 'bill-1', due_date: '2026-12-01' })
    expect(result.kind).toBe('ok')
    expect(result.summary).toBe('Bill marked as paid.')
  })

  it('should return error for unknown action', async () => {
    const result: any = await executeConfirmed('unknown_action', {})
    expect(result.kind).toBe('error')
    expect(result.error).toBe('Unknown action: unknown_action')
  })
})

describe('AI Tools: Zod validation', () => {
  it('should reject invalid create_transaction args', () => {
    const result = CreateTransactionSchema.safeParse({
      type: 'invalid_type',
      amount: -1,
      account_id: 'not-uuid',
    })
    expect(result.success).toBe(false)
  })

  it('should accept valid create_transaction args', () => {
    const result = CreateTransactionSchema.safeParse({
      type: 'expense',
      amount: 800,
      account_id: '11111111-1111-4111-8111-111111111111',
      title: 'Lunch',
      transaction_date: '2026-11-30',
    })
    expect(result.success).toBe(true)
  })

  it('should reject invalid create_budget args', () => {
    const result = CreateBudgetSchema.safeParse({
      name: '',
      amount: -1,
      period: 'invalid',
      start_date: '2026-12-01',
      end_date: '2026-12-31',
    })
    expect(result.success).toBe(false)
  })

  it('should accept valid create_budget args', () => {
    const result = CreateBudgetSchema.safeParse({
      name: 'Monthly Budget',
      amount: 50000,
      period: 'monthly',
      start_date: '2026-12-01',
      end_date: '2026-12-31',
    })
    expect(result.success).toBe(true)
  })
})
