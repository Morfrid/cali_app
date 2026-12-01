import Dexie, { type Table } from 'dexie'
import type { Exercise, SraCalibration, Tombstone, Workout, WorkoutSet } from './types'
import { buildSeedExercises } from './seedExercises'

export * from './types'

export const DEFAULT_CALIBRATION_ID = 'default'

export class CaliDatabase extends Dexie {
  exercises!: Table<Exercise, string>
  workouts!: Table<Workout, string>
  workoutSets!: Table<WorkoutSet, string>
  sraCalibration!: Table<SraCalibration, string>
  tombstones!: Table<Tombstone, string>

  constructor() {
    super('cali-tracker')
    this.version(1).stores({
      exercises: 'id, name, category, metricType, isCustom, syncStatus',
      workouts: 'id, date, syncStatus',
      workoutSets: 'id, workoutId, exerciseId, [workoutId+setOrder], completedAt, syncStatus',
      sraCalibration: 'id',
    })
    // v2 : synchronisation cloud (updatedAt partout, syncStatus sur sraCalibration, table des suppressions)
    this.version(2)
      .stores({
        exercises: 'id, name, category, metricType, isCustom, syncStatus',
        workouts: 'id, date, syncStatus',
        workoutSets: 'id, workoutId, exerciseId, [workoutId+setOrder], completedAt, syncStatus',
        sraCalibration: 'id, syncStatus',
        tombstones: 'key, table',
      })
      .upgrade(async (tx) => {
        await tx.table('workouts').toCollection().modify((w) => { w.updatedAt ??= w.date })
        await tx.table('workoutSets').toCollection().modify((s) => { s.updatedAt ??= s.completedAt })
        await tx.table('exercises').toCollection().modify((e: Exercise) => {
          const d = e.defaultImpactWeights
          const untouched = !e.isCustom && d && d.nervous === e.impactWeights.nervous &&
            d.muscular === e.impactWeights.muscular && d.tendinous === e.impactWeights.tendinous
          if (untouched) { e.syncStatus = 'synced'; e.updatedAt = 0 }
        })
        await tx.table('sraCalibration').toCollection().modify((c: SraCalibration) => {
          const isDefault = c.nervousTauHours === 60 && c.muscularTauHours === 48 && c.tendonTauHours === 96
          c.syncStatus = isDefault ? 'synced' : 'pending'
          if (isDefault) c.lastUpdated = 0
        })
      })
  }
}

export const db = new CaliDatabase()

/** Pré-remplit la bibliothèque et la calibration SRA au premier lancement (idempotent). */
export async function initDatabase(): Promise<void> {
  await db.transaction('rw', db.exercises, db.sraCalibration, async () => {
    if ((await db.exercises.count()) === 0) await db.exercises.bulkAdd(buildSeedExercises())
    if (!(await db.sraCalibration.get(DEFAULT_CALIBRATION_ID))) {
      // 'synced' + lastUpdated 0 : une calibration du cloud (plus récente) l'emporte toujours à la 1re synchro.
      await db.sraCalibration.add({
        id: DEFAULT_CALIBRATION_ID,
        nervousTauHours: 60,
        muscularTauHours: 48,
        tendonTauHours: 96,
        lastUpdated: 0,
        syncStatus: 'synced',
      })
    }
  })
}
