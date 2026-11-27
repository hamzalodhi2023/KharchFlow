import { beforeEach, describe, expect, it } from 'vitest'
import {
  disableAppLock,
  enableAppLock,
  getAppLockSnapshot,
  isPlatformBiometricAvailable,
  isWebAuthnSupported,
  lockNow,
  readAppLockConfig,
  resetAppLockStateForTests,
  setBiometricCredential,
  unlockNow,
  updateAppLockSettings,
  verifyAppLockPin,
} from './app-lock'

const STORAGE_KEY = 'spendwise-app-lock'

beforeEach(() => {
  window.localStorage.clear()
  resetAppLockStateForTests()
})

describe('app lock', () => {
  it('stores only a salted hash and verifies the PIN', async () => {
    await enableAppLock('246810')

    const raw = window.localStorage.getItem(STORAGE_KEY)
    expect(raw).toBeTruthy()
    expect(raw).not.toContain('246810')

    const config = readAppLockConfig()
    expect(config?.pinSalt).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(config?.pinHash).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(config?.pinHash).not.toBe('246810')
    expect(config?.pinIterations).toBeGreaterThan(100_000)

    expect(await verifyAppLockPin('246810')).toBe(true)
    expect(await verifyAppLockPin('246811')).toBe(false)
    expect(await verifyAppLockPin('24681')).toBe(false)
  })

  it('rejects PINs that are too short or not numeric', async () => {
    await expect(enableAppLock('123')).rejects.toThrow()
    await expect(enableAppLock('123456789')).rejects.toThrow()
    await expect(enableAppLock('abcdef')).rejects.toThrow()
    expect(readAppLockConfig()).toBeNull()
  })

  it('locks on a fresh load and never persists an unlock', async () => {
    await enableAppLock('123456')
    unlockNow()
    expect(getAppLockSnapshot().locked).toBe(false)

    // A reload re-reads storage, which has no "unlocked" flag.
    resetAppLockStateForTests()
    expect(getAppLockSnapshot().enabled).toBe(true)
    expect(getAppLockSnapshot().locked).toBe(true)
  })

  it('locks and unlocks in memory', async () => {
    await enableAppLock('123456')
    expect(getAppLockSnapshot().locked).toBe(false)

    lockNow()
    expect(getAppLockSnapshot().locked).toBe(true)

    unlockNow()
    expect(getAppLockSnapshot().locked).toBe(false)
  })

  it('keeps the device credential when the PIN changes', async () => {
    await enableAppLock('123456')
    setBiometricCredential('credential-id')
    await enableAppLock('654321')

    expect(await verifyAppLockPin('654321')).toBe(true)
    expect(await verifyAppLockPin('123456')).toBe(false)
    expect(readAppLockConfig()?.biometricCredentialId).toBe('credential-id')
  })

  it('normalises auto-lock settings and supports turning the lock off', async () => {
    await enableAppLock('123456')
    updateAppLockSettings({ autoLockMinutes: 999, lockOnBackground: true })

    const config = readAppLockConfig()
    expect(config?.autoLockMinutes).toBe(120)
    expect(config?.lockOnBackground).toBe(true)

    updateAppLockSettings({ autoLockMinutes: 0 })
    expect(readAppLockConfig()?.autoLockMinutes).toBe(0)

    disableAppLock()
    expect(readAppLockConfig()).toBeNull()
    expect(getAppLockSnapshot()).toEqual({ enabled: false, locked: false, config: null })
  })

  it('reports biometrics as unavailable in a plain jsdom environment', async () => {
    expect(isWebAuthnSupported()).toBe(false)
    expect(await isPlatformBiometricAvailable()).toBe(false)
  })
})
