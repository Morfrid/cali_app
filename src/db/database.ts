import Dexie, { type Table } from 'dexie'
import type { Exercise, SraCalibration, Workout, WorkoutSet } from './types'
import { buildSeedExercises } from './seedExercises'

export * from './types'

export const DEFAULT_CALIBRATION_ID = 'default'

export class CaliDatabase extends Dexie {
  exercises!: Table<Exercise, string>
  workouts!: Table<Workout, string>
  workoutSets!: Table<WorkoutSet, string>
  sraCalibration!: Table<SraCalibration, string>

  constructor() {
    super('cali-tracker')
    this.version(1).stores({
      exercises: 'id, name, category, metricType, isCustom, syncStatus',
      workouts: 'id, date, syncStatus',
      workoutSets: 'id, workoutId, exerciseId, [workoutId+setOrder], completedAt, syncStatus',
      sraCalibration: 'id',
    })
  }
}

export const db = new CaliDatabase()

/** Pré-remplit la bibliothèque et la calibration SRA au premier lancement (idempotent). */
export async function initDatabase(): Promise<void> {
  await db.transaction('rw', db.exercises, db.sraCalibration, async () => {
    if ((await db.exercises.count()) === 0) {
      const now = Date.now()
      await db.exercises.bulkAdd(buildSeedExercises().map((e) => ({ ...e, updatedAt: now })))
    }
    if (!(await db.sraCalibration.get(DEFAULT_CALIBRATION_ID))) {
      await db.sraCalibration.add({
        id: DEFAULT_CALIBRATION_ID,
        nervousTauHours: 60,
        muscularTauHours: 48,
        tendonTauHours: 96,
        lastUpdated: Date.now(),
      })
    }
  })
}
