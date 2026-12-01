/**
 * Écritures locales « sync-aware » : toute création/modification passe par `stamp` (syncStatus='pending' + updatedAt),
 * toute suppression par `deleteRows` / `deleteWorkout` (ligne supprimée + tombstone à propager au cloud).
 * Les lectures n'ont donc jamais à filtrer les lignes supprimées.
 */
import type { Table } from 'dexie'
import { db, type SyncTable } from './database'

export function stamp<T extends object>(row: T, now = Date.now()): T & { syncStatus: 'pending'; updatedAt: number } {
  return { ...row, syncStatus: 'pending', updatedAt: now }
}

export const tombstoneKey = (table: SyncTable, id: string) => `${table}:${id}`

/** À appeler seul ou dans une transaction qui inclut `db[table]` et `db.tombstones`. */
export async function deleteRows(table: SyncTable, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const now = Date.now()
  await db.transaction('rw', db[table], db.tombstones, async () => {
    await (db[table] as Table<unknown, string>).bulkDelete(ids)
    await db.tombstones.bulkPut(ids.map((rowId) => ({ key: tombstoneKey(table, rowId), table, rowId, deletedAt: now })))
  })
}

export async function deleteWorkout(workoutId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.workoutSets, db.tombstones, async () => {
    const setIds = (await db.workoutSets.where('workoutId').equals(workoutId).primaryKeys()) as string[]
    await deleteRows('workoutSets', setIds)
    await deleteRows('workouts', [workoutId])
  })
}
