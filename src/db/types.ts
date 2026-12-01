export type ExerciseCategory =
  | 'Push' | 'Pull' | 'Straight-Arm Push' | 'Straight-Arm Pull' | 'Core' | 'Legs'
export type MetricType = 'reps' | 'seconds' | 'both'
export type SyncStatus = 'pending' | 'synced'

export const CATEGORIES: ExerciseCategory[] = [
  'Push', 'Pull', 'Straight-Arm Push', 'Straight-Arm Pull', 'Core', 'Legs',
]

/** Poids d'impact par système, de 0.1 à 1.0. */
export interface ImpactWeights {
  nervous: number
  muscular: number
  tendinous: number
}

export interface Exercise {
  id: string
  name: string
  category: ExerciseCategory
  metricType: MetricType
  /** Valeurs actives (éventuellement calibrées par l'utilisateur). */
  impactWeights: ImpactWeights
  /** Valeurs d'usine pour « Réinitialiser » ; absent pour les exercices custom. */
  defaultImpactWeights?: ImpactWeights
  isCustom: boolean
  syncStatus: SyncStatus
  updatedAt: number
}

export interface PostWorkoutFeedback {
  nervousFeeling: number
  muscularSoreness: number
  tendonSensitivity: number
}

export interface Workout {
  id: string
  /** Timestamp ms du début de séance. */
  date: number
  name: string
  durationSeconds: number
  notes: string
  postWorkoutFeedback?: PostWorkoutFeedback
  syncStatus: SyncStatus
}

export interface WorkoutSet {
  id: string
  workoutId: string
  exerciseId: string
  setOrder: number
  reps: number | null
  durationSeconds: number | null
  addedWeightKg: number
  rpe: number | null
  isWarmup: boolean
  completedAt: number
  syncStatus: SyncStatus
}

export interface SraCalibration {
  id: string
  nervousTauHours: number
  muscularTauHours: number
  tendonTauHours: number
  lastUpdated: number
}
