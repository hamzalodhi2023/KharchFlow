import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { Account } from '@spendwise/shared'
import { closeAllDatabases, getAll, listOutbox, readTombstones } from './db'
import { runDelete, runInsert, runUpdate } from './api'

function setOnline(value: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value })
}

function account(overrides: Partial<Account> = {}): Account {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    user_id: 'user-a',
    name: 'Cash',
    account_type: 'cash',
    opening_balance: 1000,
    opening_date: '2026-01-01',
    currency: 'PKR',
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

describe('offline outbox', () => {
  it('applies a create locally and keeps a persistent queued operation', async () => {
    setOnline(false)
    const userId = `user-${crypto.randomUUID()}`
    const row = account({ user_id: userId })
    const server = async () => {
      throw new Error('the server must not be called while offline')
    }

    const saved = await runInsert({ userId, table: 'accounts', row, server })

    expect(saved.id).toBe(row.id)
    const stored = await getAll<Account>(userId, 'accounts')
    expect(stored.map((item) => item.id)).toEqual([row.id])

    const ops = await listOutbox(userId)
    expect(ops).toHaveLength(1)
    expect(ops[0]?.kind).toBe('insert')
    expect(ops[0]?.rowId).toBe(row.id)
    // The queued insert reuses the row id, so a retry cannot create a duplicate.
    expect((ops[0]?.payload as { id: string }).id).toBe(row.id)

    await closeAllDatabases()
  })

  it('merges an update into the mirrored row', async () => {
    setOnline(false)
    const userId = `user-${crypto.randomUUID()}`
    const row = account({ user_id: userId })
    await runInsert({ userId, table: 'accounts', row, server: async () => row })

    const updated = await runUpdate<Account>({
      userId,
      table: 'accounts',
      id: row.id,
      patch: { name: 'Wallet', opening_balance: 1234.5 },
      server: async () => {
        throw new Error('offline')
      },
    })

    expect(updated.name).toBe('Wallet')
    expect(updated.opening_balance).toBe(1234.5)
    const ops = await listOutbox(userId)
    expect(ops.map((op) => op.kind)).toContain('update')

    await closeAllDatabases()
  })

  it('records a tombstone when a row is deleted offline', async () => {
    setOnline(false)
    const userId = `user-${crypto.randomUUID()}`
    const row = account({ user_id: userId })
    await runInsert({ userId, table: 'accounts', row, server: async () => row })

    await runDelete({
      userId,
      table: 'accounts',
      id: row.id,
      server: async () => {
        throw new Error('offline')
      },
    })

    expect(await getAll<Account>(userId, 'accounts')).toHaveLength(0)
    const tombstones = await readTombstones(userId)
    expect(Object.keys(tombstones.accounts)).toContain(row.id)
    const ops = await listOutbox(userId)
    expect(ops.map((op) => op.kind)).toContain('delete')

    await closeAllDatabases()
  })

  it('keeps each user on a separate database', async () => {
    setOnline(false)
    const first = `user-${crypto.randomUUID()}`
    const second = `user-${crypto.randomUUID()}`
    const row = account({ user_id: first })
    await runInsert({ userId: first, table: 'accounts', row, server: async () => row })

    expect(await getAll<Account>(second, 'accounts')).toHaveLength(0)
    expect(await listOutbox(second)).toHaveLength(0)

    await closeAllDatabases()
  })
})
