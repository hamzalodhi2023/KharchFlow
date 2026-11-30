/**
 * Notification alert sound.
 *
 * Generated with the Web Audio API so the app ships no audio asset, and gated by
 * a device-local preference. Browsers block audio until the page has seen a user
 * gesture, so `primeNotificationSound` runs on the first pointer/key event and
 * unlocks the context; any later attempt that is still blocked fails silently
 * rather than throwing into the caller.
 */

import { useSyncExternalStore } from 'react'

const PREFERENCE_KEY = 'spendwise:notification-sound'

function readPreference(): boolean {
  try {
    return window.localStorage.getItem(PREFERENCE_KEY) !== 'off'
  } catch {
    return true
  }
}

let enabled = readPreference()
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function isNotificationSoundEnabled(): boolean {
  return enabled
}

export function setNotificationSoundEnabled(value: boolean): void {
  enabled = value
  try {
    window.localStorage.setItem(PREFERENCE_KEY, value ? 'on' : 'off')
  } catch {
    // Preference stays for this tab only.
  }
  emit()
}

export function subscribeNotificationSound(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useNotificationSoundEnabled(): boolean {
  return useSyncExternalStore(subscribeNotificationSound, isNotificationSoundEnabled, isNotificationSoundEnabled)
}

type AudioContextConstructor = new () => AudioContext

let context: AudioContext | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Constructor: AudioContextConstructor | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  if (!Constructor) return null
  try {
    context ??= new Constructor()
    return context
  } catch {
    return null
  }
}

/**
 * Called from the first user gesture. Creating/resuming an AudioContext inside
 * a gesture is what satisfies autoplay policies on desktop and mobile.
 */
export function primeNotificationSound(): void {
  const audio = getContext()
  if (!audio) return
  if (audio.state === 'suspended') {
    void audio.resume().catch(() => undefined)
  }
}

function playChime(audio: AudioContext): void {
  const start = audio.currentTime
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(0.09, start + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32)
  gain.connect(audio.destination)

  const tone = audio.createOscillator()
  tone.type = 'sine'
  tone.frequency.setValueAtTime(880, start)
  tone.frequency.setValueAtTime(1174.66, start + 0.11)
  tone.connect(gain)
  tone.start(start)
  tone.stop(start + 0.34)
}

export function playNotificationSound(): void {
  if (!enabled) return
  const audio = getContext()
  if (!audio) return

  try {
    if (audio.state === 'suspended') {
      void audio.resume().then(
        () => {
          if (audio.state === 'running') playChime(audio)
        },
        () => undefined,
      )
      return
    }
    playChime(audio)
  } catch {
    // A blocked or closed audio context must never break a notification.
  }
}
