import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecurringTransaction, SavingsGoal } from '@spendwise/shared'

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      insert: mocks.insert,
      update: () => ({ eq: mocks.update }),
      delete: () => ({ eq: mocks.remove }),
    }),
  },
}))

import { addOutboxOp, closeAllDatabases, getAll, listOutbox } from './db'
import { isOffline, runInsert, runUpdate } from './api'
import { flushOutbox } from './sync'

function setOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online })
}

function goal(overrides: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: 'user-1',
    name: 'Emergency fund',
    description: null,
    target_amount: 5000,
    currency: 'PKR',
    target_date: null,
    status: 'active',
    created_at: '2026-03-01T00:00:00Z',
    updated_at: '2026-03-01T00:00:00Z',
    ...overrides,
  }
}

function schedule(overrides: Partial<RecurringTransaction> = {}): RecurringTransaction {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    user_id: 'user-1',
    title: 'Rent',
    description: null,
    amount: 900,
    type: 'expense',
    account_id: '33333333-3333-4333-8333-333333333333',
    category_id: '44444444-4444-4444-8444-444444444444',
    payment_method: null,
    frequency: 'monthly',
    start_date: '2026-03-01',
    end_date: null,
    next_occurrence_date: '2026-04-01',
    last_run_on: '2026-03-01',
    status: 'active',
    created_at: '2026-03-01T00:00:00Z',
    updated_at: '2026-03-01T00:00:00Z',
    ...overrides,
  }
}

beforeEach(() => {
  mocks.insert.mockReset().mockResolvedValue({ error: null })
  mocks.update.mockReset().mockResolvedValue({ error: null })
  mocks.remove.mockReset().mockResolvedValue({ error: null })
})

afterEach(async () => {
  await closeAllDatabases()
  if (typeof indexedDB !== 'undefined') {
    indexedDB.deleteDatabase('spendwise-v1-user-1')
  }
  setOnline(true)
})

describe('offline planning mutations', () => {
  it('writes a goal to the mirror and queues exactly one insert', async () => {
    setOnline(false)
    const row = goal()

    const saved = await runInsert<SavingsGoal>({
      userId: 'user-1',
      table: 'savings_goals',
      row,
      server: async () => {
        throw new Error('the server must not be called offline')
      },
    })

    expect(saved.id).toBe(row.id)
    expect(await getAll<SavingsGoal>('user-1', 'savings_goals')).toEqual([row])
    const outbox = await listOutbox('user-1')
    expect(outbox).toHaveLength(1)
    expect(outbox[0]?.kind).toBe('insert')
    expect(outbox[0]?.table).toBe('savings_goals')
  })

  it('queues a schedule update and advances the mirrored next date', async () => {
    setOnline(false)
    await runInsert<RecurringTransaction>({
      userId: 'user-1',
      table: 'recurring_transactions',
      row: schedule(),
      server: async () => {
        throw new Error('offline')
      },
    })

    await runUpdate<RecurringTransaction>({
      userId: 'user-1',
      table: 'recurring_transactions',
      id: schedule().id,
      patch: { next_occurrence_date: '2026-04-01' },
      server: async () => {
        throw new Error('offline')
      },
    })

    const rows = await getAll<RecurringTransaction>('user-1', 'recurring_transactions')
    expect(rows[0]?.next_occurrence_date).toBe('2026-04-01')
    expect(await listOutbox('user-1')).toHaveLength(2)
  })

  it('uploads queued rows when connectivity returns and empties the outbox', async () => {
    setOnline(false)
    await runInsert<SavingsGoal>({
      userId: 'user-1',
      table: 'savings_goals',
      row: goal(),
      server: async () => {
        throw new Error('offline')
      },
    })
    expect(isOffline()).toBe(true)

    setOnline(true)
    await flushOutbox('user-1')

    expect(mocks.insert).toHaveBeenCalledTimes(1)
    expect(await listOutbox('user-1')).toEqual([])
    // The local row is kept: the server accepted the same id.
    expect(await getAll<SavingsGoal>('user-1', 'savings_goals')).toHaveLength(1)
  })

  it('treats a duplicate-key replay as success, so nothing is created twice', async () => {
    setOnline(true)
    mocks.insert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key value' } })
    await addOutboxOp('user-1', {
      id: 'op-1',
      userId: 'user-1',
      table: 'bill_payments',
      kind: 'insert',
      rowId: 'payment-1',
      payload: { id: 'payment-1' },
      createdAt: '2026-03-01T00:00:00Z',
      attempts: 0,
      status: 'pending',
    })

    await flushOutbox('user-1')

    expect(await listOutbox('user-1')).toEqual([])
  })

  it('keeps a failed operation queued instead of dropping it', async () => {
    setOnline(true)
    mocks.insert.mockResolvedValue({ error: { code: '42501', message: 'permission denied' } })
    await addOutboxOp('user-1', {
      id: 'op-2',
      userId: 'user-1',
      table: 'savings_goals',
      kind: 'insert',
      rowId: 'goal-1',
      payload: { id: 'goal-1' },
      createdAt: '2026-03-01T00:00:00Z',
      attempts: 0,
      status: 'pending',
    })

    await flushOutbox('user-1')

    const outbox = await listOutbox('user-1')
    expect(outbox).toHaveLength(1)
    expect(outbox[0]?.status).toBe('failed')
  })
})
