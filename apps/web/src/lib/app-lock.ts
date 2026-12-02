/**
 * Application lock.
 *
 * What this is: a device-local privacy screen that hides the signed-in UI until
 * the user proves they are present. What this is not: an authorisation boundary.
 * Every row is still protected by Supabase Auth and Row Level Security, and the
 * lock never replaces or weakens that.
 *
 * Secrets stored here:
 *   - a PBKDF2-SHA-256 hash of the PIN plus a random salt (never the PIN)
 *   - the WebAuthn credential id of an enrolled platform authenticator
 * Biometric data and templates never leave the device's authenticator, so they
 * are never stored, read or transmitted by this app.
 */
export interface AppLockConfig {
  version: 1
  pinSalt: string
  pinHash: string
  pinIterations: number
  /** Credential id of the enrolled platform authenticator, if any. */
  biometricCredentialId: string | null
  /** Minutes of inactivity before locking. 0 disables the inactivity timer. */
  autoLockMinutes: number
  /** Lock as soon as the tab/app goes to the background. */
  lockOnBackground: boolean
  updatedAt: string
}

const STORAGE_KEY = 'spendwise-app-lock'
const PIN_PATTERN = /^\d{4,8}$/
const PBKDF2_ITERATIONS = 210_000
const MIN_AUTO_LOCK_MINUTES = 1
const MAX_AUTO_LOCK_MINUTES = 120

export const AUTO_LOCK_OPTIONS = [
  { value: 0, label: 'Never (manual lock only)' },
  { value: 1, label: 'After 1 minute' },
  { value: 5, label: 'After 5 minutes' },
  { value: 15, label: 'After 15 minutes' },
  { value: 30, label: 'After 30 minutes' },
  { value: 60, label: 'After 1 hour' },
] as const

export const PIN_HINT = '4–8 digits. The PIN is never stored — only a salted PBKDF2 hash.'

export function isValidPin(pin: string): boolean {
  return PIN_PATTERN.test(pin)
}

/* -------------------------------------------------------------------------- */
/* Encoding helpers                                                           */
/* -------------------------------------------------------------------------- */

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  const base64 = btoa(binary)
  // Base64url: replace + with - and / with _, strip trailing =
  let result = ''
  for (let i = 0; i < base64.length; i += 1) {
    const c = base64[i]
    if (c === '+') result += '-'
    else if (c === '/') result += '_'
    else result += c
  }
  // Strip trailing equals signs
  while (result.endsWith('=')) result = result.slice(0, -1)
  return result
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function subtleCrypto(): SubtleCrypto {
  const engine = globalThis.crypto?.subtle
  if (!engine) {
    throw new Error('This browser cannot hash the PIN securely (Web Crypto is unavailable).')
  }
  return engine
}

async function derivePinHash(pin: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await subtleCrypto().importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await subtleCrypto().deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256,
  )
  return toBase64Url(new Uint8Array(bits))
}

/** Comparison that does not return early on the first differing character. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let difference = 0
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index)
  }
  return difference === 0
}

/* -------------------------------------------------------------------------- */
/* Config persistence                                                         */
/* -------------------------------------------------------------------------- */

function normalizeConfig(raw: unknown): AppLockConfig | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Partial<AppLockConfig>
  if (value.version !== 1) return null
  if (typeof value.pinSalt !== 'string' || typeof value.pinHash !== 'string') return null
  if (typeof value.pinIterations !== 'number' || !Number.isFinite(value.pinIterations)) return null
  if (value.pinIterations < 10_000) return null

  const autoLock = Number(value.autoLockMinutes)
  return {
    version: 1,
    pinSalt: value.pinSalt,
    pinHash: value.pinHash,
    pinIterations: value.pinIterations,
    biometricCredentialId:
      typeof value.biometricCredentialId === 'string' && value.biometricCredentialId.length > 0
        ? value.biometricCredentialId
        : null,
    autoLockMinutes:
      Number.isFinite(autoLock) && autoLock >= MIN_AUTO_LOCK_MINUTES
        ? Math.min(Math.round(autoLock), MAX_AUTO_LOCK_MINUTES)
        : 0,
    lockOnBackground: Boolean(value.lockOnBackground),
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  }
}

export function readAppLockConfig(): AppLockConfig | null {
  if (typeof window === 'undefined') return null
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (!stored) return null
    return normalizeConfig(JSON.parse(stored))
  } catch {
    return null
  }
}

function writeConfig(config: AppLockConfig | null): void {
  try {
    if (!config) window.localStorage.removeItem(STORAGE_KEY)
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  } catch {
    // Storage can be unavailable (private mode, quota). The lock still works in
    // memory for this tab; it simply will not survive a reload.
  }
}

/* -------------------------------------------------------------------------- */
/* Lock state store (consumed with useSyncExternalStore)                      */
/* -------------------------------------------------------------------------- */

export interface AppLockState {
  enabled: boolean
  locked: boolean
  config: AppLockConfig | null
}

let state: AppLockState = initialState()
const listeners = new Set<() => void>()

function initialState(): AppLockState {
  const config = readAppLockConfig()
  // Reloads and browser restarts always start locked: an unlock is never
  // persisted, so closing the app cannot leave it open by accident.
  return { enabled: Boolean(config), locked: Boolean(config), config }
}

function emit(): void {
  for (const listener of listeners) listener()
}

function setState(next: AppLockState): void {
  state = next
  emit()
}

export function subscribeToAppLock(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getAppLockSnapshot(): AppLockState {
  return state
}

/** Test-only: reset the in-memory snapshot from storage. */
export function resetAppLockStateForTests(): void {
  state = initialState()
  emit()
}

/* -------------------------------------------------------------------------- */
/* API: enable, verify, update, disable                                       */
/* -------------------------------------------------------------------------- */

export async function enableAppLock(pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error('Enter a PIN of 4 to 8 digits.')
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const pinHash = await derivePinHash(pin, salt, PBKDF2_ITERATIONS)
  const config: AppLockConfig = {
    version: 1,
    pinSalt: toBase64Url(salt),
    pinHash,
    pinIterations: PBKDF2_ITERATIONS,
    biometricCredentialId: state.config?.biometricCredentialId ?? null,
    autoLockMinutes: state.config?.autoLockMinutes ?? 5,
    lockOnBackground: state.config?.lockOnBackground ?? true,
    updatedAt: new Date().toISOString(),
  }
  writeConfig(config)
  setState({ enabled: true, locked: false, config })
}

export async function verifyAppLockPin(pin: string): Promise<boolean> {
  const config = state.config
  if (!config || !isValidPin(pin)) return false
  const hash = await derivePinHash(pin, fromBase64Url(config.pinSalt), config.pinIterations)
  return timingSafeEqual(hash, config.pinHash)
}

export function updateAppLockSettings(patch: Partial<Pick<AppLockConfig, 'autoLockMinutes' | 'lockOnBackground'>>): void {
  const current = state.config
  if (!current) return
  const autoLock = patch.autoLockMinutes ?? current.autoLockMinutes
  const config: AppLockConfig = {
    ...current,
    autoLockMinutes:
      autoLock > 0 ? Math.min(Math.max(Math.round(autoLock), MIN_AUTO_LOCK_MINUTES), MAX_AUTO_LOCK_MINUTES) : 0,
    lockOnBackground: patch.lockOnBackground ?? current.lockOnBackground,
    updatedAt: new Date().toISOString(),
  }
  writeConfig(config)
  setState({ ...state, config })
}

export function setBiometricCredential(credentialId: string | null): void {
  const current = state.config
  if (!current) return
  const config: AppLockConfig = {
    ...current,
    biometricCredentialId: credentialId,
    updatedAt: new Date().toISOString(),
  }
  writeConfig(config)
  setState({ ...state, config })
}

export function disableAppLock(): void {
  writeConfig(null)
  setState({ enabled: false, locked: false, config: null })
}

export function lockNow(): void {
  if (!state.enabled) return
  if (state.locked) return
  setState({ ...state, locked: true })
}

export function unlockNow(): void {
  if (!state.locked) return
  setState({ ...state, locked: false })
}

/* -------------------------------------------------------------------------- */
/* WebAuthn / platform biometrics                                             */
/* -------------------------------------------------------------------------- */

export function isWebAuthnSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined'
}

/** True only when the device exposes a *user-verifying platform authenticator */
export async function isPlatformBiometricAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false
  const check = window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable
  if (typeof check !== 'function') return false
  try {
    return await check.call(window.PublicKeyCredential)
  } catch {
    return false
  }
}

function relyingPartyId(): string {
  const host = window.location.hostname
  if (/^\\d{1,3}(\\.\\d{1,3}){3}$/.test(host) || host.startsWith('[')) {
    throw new Error('Biometrics need an https:// domain or localhost — IP addresses are not valid.')
  }
  return host
}

function randomChallenge(): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(32))
}

/** Registers the device's platform authenticator with user verification required. Returns only the credential id; the biometric stays on the device. */
export async function enrollPlatformBiometric(label: string): Promise<string> {
  if (!isWebAuthnSupported()) throw new Error('This browser does not support biometric sign-in.')
  const available = await isPlatformBiometricAvailable()
  if (!available) throw new Error('This device has no biometric or screen-lock authenticator available.')

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: randomChallenge() as unknown as BufferSource,
      rp: { id: relyingPartyId(), name: 'KharchFlow' },
      user: {
        id: globalThis.crypto.getRandomValues(new Uint8Array(16)) as unknown as BufferSource,
        name: label || 'KharchFlow user',
        displayName: label || 'KharchFlow user',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60_000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null

  if (!credential) throw new Error('Biometric setup was cancelled.')
  return toBase64Url(new Uint8Array(credential.rawId))
}

/** Asks the platform authenticator to verify the user. Resolves true only for a successful user-verifying assertion; cancellation and failures resolve false. */
export async function verifyPlatformBiometric(): Promise<boolean> {
  const credentialId = state.config?.biometricCredentialId
  if (!credentialId || !isWebAuthnSupported()) return false

  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomChallenge() as unknown as BufferSource,
        rpId: relyingPartyId(),
        allowCredentials: [
          {
            id: fromBase64Url(credentialId) as unknown as BufferSource,
            type: 'public-key',
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return Boolean(assertion)
  } catch {
    return false
  }
}