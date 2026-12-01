import type { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OfflineSnapshot } from '@/offline/db'
import { refreshData } from './refresh-data'

const mocks = vi.hoisted(() => ({
  syncNow: vi.fn(),
  readSnapshot: vi.fn(),
  isOffline: vi.fn(),
  getSyncStatus: vi.fn(),
  pushNotification: vi.fn(),
}))

vi.mock('@/offline/sync', () => ({ syncNow: mocks.syncNow }))
vi.mock('@/offline/db', () => ({ readSnapshot: mocks.readSnapshot }))
vi.mock('@/offline/errors', () => ({ isOffline: mocks.isOffline }))
vi.mock('@/offline/status', () => ({ getSyncStatus: mocks.getSyncStatus }))
vi.mock('@/features/notifications/store', () => ({ pushNotification: mocks.pushNotification }))

function snapshot(transactions: OfflineSnapshot['transactions'] = []): OfflineSnapshot {
  return {
    accounts: [],
    transactions,
    budgets: [],
    categories: [],
    recurringTransactions: [],
    savingsGoals: [],
    savingsContributions: [],
    bills: [],
    billPayments: [],
    tombstones: {
      accounts: {},
      transactions: {},
      budgets: {},
      categories: {},
      profiles: {},
      recurring_transactions: {},
      savings_goals: {},
      savings_contributions: {},
      bills: {},
      bill_payments: {},
    },
  }
}

function client() {
  return { invalidateQueries: vi.fn().mockResolvedValue(undefined) } as unknown as QueryClient
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('refreshData', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.isOffline.mockReturnValue(false)
    mocks.syncNow.mockResolvedValue(undefined)
    mocks.getSyncStatus.mockReturnValue({ phase: 'idle', error: null })
    mocks.readSnapshot.mockResolvedValue(snapshot())
  })

  it('reports offline without syncing or touching queries', async () => {
    mocks.isOffline.mockReturnValue(true)
    const queryClient = client()

    const result = await refreshData('offline-user', queryClient)

    expect(result.outcome).toBe('offline')
    expect(result.message).toBe("You're offline. Showing your saved data.")
    expect(mocks.syncNow).not.toHaveBeenCalled()
    expect(queryClient.invalidateQueries).not.toHaveBeenCalled()
    expect(mocks.pushNotification).toHaveBeenCalledWith(
      expect.objectContaining({ tone: 'warning', message: result.message }),
    )
  })

  it('reports unchanged when the pulled data has the same signature', async () => {
    const queryClient = client()

    const result = await refreshData('unchanged-user', queryClient)

    expect(result.outcome).toBe('unchanged')
    expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(1)
  })

  it('reports updated when the pull changes the data', async () => {
    mocks.readSnapshot
      .mockResolvedValueOnce(snapshot())
      .mockResolvedValueOnce(
        snapshot([
          {
            id: 't1',
            updated_at: '2026-01-01T00:00:00Z',
          } as OfflineSnapshot['transactions'][number],
        ]),
      )

    const result = await refreshData('updated-user', client())

    expect(result.outcome).toBe('updated')
    expect(mocks.pushNotification).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Data refreshed', tone: 'success' }),
    )
  })

  it('reports a meaningful error without refreshing queries', async () => {
    mocks.getSyncStatus.mockReturnValue({ phase: 'error', error: 'Server unavailable' })
    const queryClient = client()

    const result = await refreshData('error-user', queryClient)

    expect(result.outcome).toBe('error')
    expect(result.message).toMatch(/could not refresh/i)
    expect(queryClient.invalidateQueries).not.toHaveBeenCalled()
    expect(mocks.pushNotification).toHaveBeenCalledWith(
      expect.objectContaining({ tone: 'error', message: result.message }),
    )
  })

  it('shares one in-flight refresh when the button is clicked twice', async () => {
    const pending = deferred()
    mocks.syncNow.mockReturnValue(pending.promise)
    const queryClient = client()

    const first = refreshData('duplicate-user', queryClient)
    const second = refreshData('duplicate-user', queryClient)

    expect(second).toBe(first)
    await vi.waitFor(() => expect(mocks.syncNow).toHaveBeenCalledTimes(1))

    pending.resolve()
    await Promise.all([first, second])

    expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(1)
  })
})
