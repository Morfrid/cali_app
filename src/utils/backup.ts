import { db } from '../db/database'
import type { Exercise, SraCalibration, SyncTable, Workout, WorkoutSet } from '../db/types'
import { deleteRows, stamp, tombstoneKey } from '../db/writes'

export const BACKUP_APP = 'cali-tracker'
export const BACKUP_VERSION = 1

export interface BackupFile {
  app: typeof BACKUP_APP
  version: number
  exportedAt: string
  tables: {
    exercises: Exercise[]
    workouts: Workout[]
    workoutSets: WorkoutSet[]
    sraCalibration: SraCalibration[]
  }
}

export async function buildBackup(): Promise<BackupFile> {
  const [exercises, workouts, workoutSets, sraCalibration] = await Promise.all([
    db.exercises.toArray(), db.workouts.toArray(), db.workoutSets.toArray(), db.sraCalibration.toArray(),
  ])
  return {
    app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(),
    tables: { exercises, workouts, workoutSets, sraCalibration },
  }
}

export async function downloadBackup(): Promise<string> {
  const backup = await buildBackup()
  const name = `cali-backup-${new Date().toISOString().slice(0, 10)}.json`
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  const { exercises, workouts, workoutSets } = backup.tables
  return `${workouts.length} séances, ${workoutSets.length} séries, ${exercises.length} exercices`
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const CATS = ['Push', 'Pull', 'Straight-Arm Push', 'Straight-Arm Pull', 'Core', 'Legs']
const METRICS = ['reps', 'seconds', 'both']

/** Valide strictement la structure ; lève une Error en français au premier problème. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('Fichier illisible : ce n\'est pas du JSON valide.') }
  if (!isObj(raw) || raw.app !== BACKUP_APP) throw new Error('Ce fichier n\'est pas une sauvegarde Cali Tracker.')
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) throw new Error('Version de sauvegarde non supportée (app trop ancienne ?).')
  if (!isObj(raw.tables)) throw new Error('Sauvegarde invalide : tables manquantes.')
  const t = raw.tables

  const table = <T,>(key: string, check: (r: Record<string, unknown>) => boolean): T[] => {
    const rows = t[key]
    if (!Array.isArray(rows)) throw new Error(`Sauvegarde invalide : table « ${key} » manquante.`)
    rows.forEach((r, i) => {
      if (!isObj(r) || typeof r.id !== 'string' || !check(r)) throw new Error(`Sauvegarde invalide : ${key}[${i}] est mal formé.`)
    })
    return rows as T[]
  }
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

  const exercises = table<Exercise>('exercises', (r) =>
    typeof r.name === 'string' && CATS.includes(r.category as string) && METRICS.includes(r.metricType as string) &&
    isObj(r.impactWeights) && num(r.impactWeights.nervous) && num(r.impactWeights.muscular) && num(r.impactWeights.tendinous))
  const workouts = table<Workout>('workouts', (r) => num(r.date) && typeof r.name === 'string')
  const workoutSets = table<WorkoutSet>('workoutSets', (r) =>
    typeof r.workoutId === 'string' && typeof r.exerciseId === 'string' && num(r.setOrder) && num(r.completedAt))
  const sraCalibration = table<SraCalibration>('sraCalibration', (r) =>
    num(r.nervousTauHours) && num(r.muscularTauHours) && num(r.tendonTauHours))

  // Les sauvegardes d'avant la synchro n'ont pas de updatedAt / syncStatus : on les complète.
  return {
    app: BACKUP_APP, version: raw.version, exportedAt: String(raw.exportedAt ?? ''),
    tables: {
      exercises: exercises.map((e) => ({ ...e, updatedAt: num(e.updatedAt) ? e.updatedAt : 0 })),
      workouts: workouts.map((w) => ({ ...w, updatedAt: num(w.updatedAt) ? w.updatedAt : w.date })),
      workoutSets: workoutSets.map((x) => ({ ...x, updatedAt: num(x.updatedAt) ? x.updatedAt : x.completedAt })),
      sraCalibration: sraCalibration.map((c) => ({ ...c, lastUpdated: num(c.lastUpdated) ? c.lastUpdated : 0 })),
    },
  }
}

/**
 * « merge » : les lignes importées écrasent celles de même id, le reste est conservé.
 * « replace » : tout est remplacé ; les lignes absentes du fichier sont supprimées localement ET dans le cloud (tombstones).
 * Toutes les lignes importées sont marquées 'pending' (updatedAt = maintenant) pour être poussées au prochain sync.
 */
export async function restoreBackup(b: BackupFile, mode: 'merge' | 'replace'): Promise<void> {
  const now = Date.now()
  const ex = b.tables.exercises.map((r) => stamp(r, now))
  const wk = b.tables.workouts.map((r) => stamp(r, now))
  const st = b.tables.workoutSets.map((r) => stamp(r, now))
  const sc = b.tables.sraCalibration.map((r) => ({ ...r, lastUpdated: now, syncStatus: 'pending' as const }))
  const incoming: Record<SyncTable, string[]> = {
    exercises: ex.map((r) => r.id), workouts: wk.map((r) => r.id), workoutSets: st.map((r) => r.id), sraCalibration: sc.map((r) => r.id),
  }

  await db.transaction('rw', db.exercises, db.workouts, db.workoutSets, db.sraCalibration, db.tombstones, async () => {
    if (mode === 'replace') {
      for (const table of Object.keys(incoming) as SyncTable[]) {
        const keep = new Set(incoming[table])
        const existing = (await db[table].toCollection().primaryKeys()) as string[]
        await deleteRows(table, existing.filter((id) => !keep.has(id)))
      }
    }
    await db.exercises.bulkPut(ex)
    await db.workouts.bulkPut(wk)
    await db.workoutSets.bulkPut(st)
    await db.sraCalibration.bulkPut(sc)
    // une ligne réimportée ne doit plus être considérée comme supprimée
    await db.tombstones.bulkDelete((Object.keys(incoming) as SyncTable[]).flatMap((t) => incoming[t].map((id) => tombstoneKey(t, id))))
  })
}
