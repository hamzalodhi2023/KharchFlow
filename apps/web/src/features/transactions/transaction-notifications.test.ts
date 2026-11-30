import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Notification sound for transaction writes, exercised through the real store
 * and sound modules with a fake AudioContext standing in for the browser.
 */

const startTone = vi.fn()

class FakeGainNode {
  gain = {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  }
  connect = vi.fn()
}

class FakeOscillatorNode {
  type = 'sine'
  frequency = { setValueAtTime: vi.fn() }
  connect = vi.fn()
  start = startTone
  stop = vi.fn()
}

class FakeAudioContext {
  state: AudioContextState = 'running'
  currentTime = 0
  destination = {}
  createGain() {
    return new FakeGainNode()
  }
  createOscillator() {
    return new FakeOscillatorNode()
  }
  resume() {
    return Promise.resolve()
  }
}

const USER = 'user-1'

beforeEach(() => {
  vi.resetModules()
  startTone.mockClear()
  window.localStorage.clear()
  window.AudioContext = FakeAudioContext as unknown as typeof AudioContext
})

async function setup(soundEnabled = true) {
  if (!soundEnabled) window.localStorage.setItem('spendwise:notification-sound', 'off')
  const store = await import('@/features/notifications/store')
  const { notifyTransactionChange } = await import('./transaction-notifications')
  store.setNotificationUser(USER)
  return { store, notifyTransactionChange }
}

describe('transaction notification sound', () => {
  it('plays one sound when a transaction is created', async () => {
    const { store, notifyTransactionChange } = await setup()

    notifyTransactionChange('created', { title: 'Lunch', type: 'expense' })

    expect(startTone).toHaveBeenCalledTimes(1)
    expect(store.getNotifications()).toHaveLength(1)
    expect(store.getNotifications()[0]?.title).toBe('Transaction added')
  })

  it('plays one sound when a transaction is updated', async () => {
    const { store, notifyTransactionChange } = await setup()

    notifyTransactionChange('updated', { title: 'Lunch', type: 'expense' })

    expect(startTone).toHaveBeenCalledTimes(1)
    expect(store.getNotifications()[0]?.title).toBe('Transaction updated')
  })

  it('plays one sound when a transaction is deleted', async () => {
    const { store, notifyTransactionChange } = await setup()

    notifyTransactionChange('deleted', {})

    expect(startTone).toHaveBeenCalledTimes(1)
    expect(store.getNotifications()[0]?.title).toBe('Transaction deleted')
  })

  it('never plays when the sound preference is off', async () => {
    const { store, notifyTransactionChange } = await setup(false)

    notifyTransactionChange('created', { title: 'Lunch', type: 'expense' })

    expect(startTone).not.toHaveBeenCalled()
    expect(store.getNotifications()).toHaveLength(1)
  })

  it('does not play for notifications loaded from storage', async () => {
    const first = await setup()
    first.notifyTransactionChange('created', { title: 'Lunch', type: 'expense' })
    expect(startTone).toHaveBeenCalledTimes(1)

    // A reload: a fresh module graph reading the same persisted notifications.
    vi.resetModules()
    const store = await import('@/features/notifications/store')
    store.setNotificationUser(USER)

    expect(store.getNotifications()).toHaveLength(1)
    expect(startTone).toHaveBeenCalledTimes(1)
  })

  it('does not play when notifications are marked as read', async () => {
    const { store, notifyTransactionChange } = await setup()
    notifyTransactionChange('created', { title: 'Lunch', type: 'expense' })

    const [notification] = store.getNotifications()
    store.markNotificationRead(notification!.id)
    store.markAllNotificationsRead()

    expect(startTone).toHaveBeenCalledTimes(1)
  })

  it('does not sound again when the same sync failure is retried', async () => {
    const { store } = await setup()

    store.pushNotification({ title: 'Sync failed', message: 'Retrying', tone: 'error', key: 'sync-failed' })
    store.pushNotification({ title: 'Sync failed', message: 'Retrying', tone: 'error', key: 'sync-failed' })

    expect(startTone).toHaveBeenCalledTimes(1)
    expect(store.getNotifications()).toHaveLength(1)
  })
})
