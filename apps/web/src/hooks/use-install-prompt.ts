import { useSyncExternalStore } from 'react'
import {
  getInstallState,
  promptInstall,
  subscribeToInstallState,
  type InstallOutcome,
  type InstallState,
} from '@/lib/pwa'

interface UseInstallPrompt extends InstallState {
  /** Opens the native prompt, or reports `unavailable` when none was captured. */
  install: () => Promise<InstallOutcome>
}

/** Install state for the current device, re-rendering when it changes. */
export function useInstallPrompt(): UseInstallPrompt {
  const state = useSyncExternalStore(subscribeToInstallState, getInstallState, getInstallState)
  return { ...state, install: promptInstall }
}
