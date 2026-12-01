import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Profile } from '@spendwise/shared'

const auth = vi.hoisted(() => ({ getSession: vi.fn() }))

vi.mock('@/lib/supabase', () => ({
  supabase: { auth },
}))

import { closeAllDatabases, writeCachedProfile } from '@/offline/db'
import { loadRouteChunk } from '@/lib/route-chunk'
import { fetchProfile } from '@/services/profile'

function setOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online })
}

function profile(id: string): Profile {
  return {
    id,
    full_name: 'Hamza Khan',
    email: 'hamza@example.com',
    preferred_currency: 'PKR',
    timezone: 'Asia/Karachi',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2026-02-01T00:00:00Z',
  }
}

afterEach(async () => {
  await closeAllDatabases()
  window.localStorage.clear()
  setOnline(true)
  auth.getSession.mockReset()
})

describe('Settings offline', () => {
  it('loads the settings route chunk without any network request', async () => {
    setOnline(false)

    const module = await loadRouteChunk('settings', () =>
      import('@/features/settings/settings-page'),
    )

    expect(typeof module.SettingsPage).toBe('function')
  })

  it('reports a missing settings chunk offline as an offline recovery, not a crash', async () => {
    setOnline(false)

    await expect(
      loadRouteChunk('settings', async () => {
        throw new TypeError('Failed to fetch dynamically imported module: /assets/settings-page.js')
      }),
    ).rejects.toMatchObject({ route: 'settings', reason: 'offline' })
  })

  it('serves the cached profile from IndexedDB when Supabase is unreachable', async () => {
    setOnline(false)
    const user = profile('11111111-1111-4111-8111-111111111111')
    await writeCachedProfile(user.id, user)

    auth.getSession.mockResolvedValue({ data: { session: null } })

    await expect(fetchProfile(user.id)).resolves.toMatchObject({
      id: user.id,
      full_name: 'Hamza Khan',
      preferred_currency: 'PKR',
    })
  })

  it('serves the localStorage copy when IndexedDB has no profile yet', async () => {
    setOnline(false)
    const user = profile('22222222-2222-4222-8222-222222222222')
    window.localStorage.setItem(`spendwise:profile:v1:${user.id}`, JSON.stringify(user))
    auth.getSession.mockResolvedValue({ data: { session: null } })

    await expect(fetchProfile(user.id)).resolves.toMatchObject({ id: user.id, timezone: 'Asia/Karachi' })
  })

  it('builds a usable profile from the persisted session on a first-ever offline visit', async () => {
    setOnline(false)
    const user = profile('33333333-3333-4333-8333-333333333333')
    auth.getSession.mockResolvedValue({
      data: {
        session: {
          user: {
            id: user.id,
            email: 'offline@example.com',
            created_at: user.created_at,
            user_metadata: { full_name: 'Offline User' },
          },
        },
      },
    })

    await expect(fetchProfile(user.id)).resolves.toMatchObject({
      email: 'offline@example.com',
      full_name: 'Offline User',
    })
  })
})
