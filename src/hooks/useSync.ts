import { useSyncExternalStore } from 'react'
import { getSyncSnapshot, subscribeSync, type SyncSnapshot } from '../db/syncManager'

export function useSync(): SyncSnapshot {
  return useSyncExternalStore(subscribeSync, getSyncSnapshot, getSyncSnapshot)
}
