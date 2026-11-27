import { useSyncExternalStore } from 'react'
import {
  getAppLockSnapshot,
  subscribeToAppLock,
  type AppLockState,
} from '@/lib/app-lock'

/** Reads the module-level lock store without prop drilling. */
export function useAppLock(): AppLockState {
  return useSyncExternalStore(subscribeToAppLock, getAppLockSnapshot, getAppLockSnapshot)
}
