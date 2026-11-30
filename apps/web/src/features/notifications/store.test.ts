import { beforeEach, describe, expect, it } from 'vitest'
import { formatNotificationTime } from './format'
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  pushNotification,
  resetNotificationsForTests,
  setNotificationUser,
} from './store'

const USER = 'user-1'

describe('notification store', () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetNotificationsForTests()
    setNotificationUser(USER)
  })

  it('adds a notification as unread and keeps it after a reload', () => {
    pushNotification({ title: 'Data refreshed', message: 'Data updated successfully.' })
    expect(getNotifications()).toHaveLength(1)
    expect(getNotifications()[0]?.read).toBe(false)

    // Simulate a page reload: a new store instance reading localStorage.
    resetNotificationsForTests()
    setNotificationUser(USER)
    expect(getNotifications()).toHaveLength(1)
    expect(getNotifications()[0]?.title).toBe('Data refreshed')
  })

  it('marks one notification and then all notifications as read', () => {
    pushNotification({ title: 'One', message: 'first' })
    pushNotification({ title: 'Two', message: 'second' })

    const first = getNotifications()[0]!
    markNotificationRead(first.id)
    expect(getNotifications().filter((item) => item.read)).toHaveLength(1)

    markAllNotificationsRead()
    expect(getNotifications().every((item) => item.read)).toBe(true)
  })

  it('does not repeat an unread notification with the same key', () => {
    pushNotification({ title: 'Sync failed', message: 'retry', key: 'sync-failed' })
    pushNotification({ title: 'Sync failed', message: 'retry', key: 'sync-failed' })
    expect(getNotifications()).toHaveLength(1)
  })

  it('keeps users separate', () => {
    pushNotification({ title: 'For user one', message: 'x' })

    setNotificationUser('user-2')
    expect(getNotifications()).toHaveLength(0)
    pushNotification({ title: 'For user two', message: 'y' })

    setNotificationUser(USER)
    expect(getNotifications().map((item) => item.title)).toEqual(['For user one'])
  })

  it('ignores notifications when signed out', () => {
    setNotificationUser(null)
    expect(pushNotification({ title: 'Nobody', message: 'x' })).toBeNull()
    expect(getNotifications()).toHaveLength(0)
  })
})

describe('formatNotificationTime', () => {
  const now = Date.parse('2026-11-30T12:00:00Z')

  it('describes recent and older timestamps', () => {
    expect(formatNotificationTime('2026-11-30T11:59:30Z', now)).toBe('Just now')
    expect(formatNotificationTime('2026-11-30T11:35:00Z', now)).toBe('25 min ago')
    expect(formatNotificationTime('2026-11-30T09:00:00Z', now)).toBe('3 hours ago')
    expect(formatNotificationTime('2026-11-28T12:00:00Z', now)).toBe('2 days ago')
  })
})
