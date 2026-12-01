import { db, DEFAULT_CALIBRATION_ID, type SraCalibration } from '../db/database'
import {
  buildImpulses, calibrateTaus, DEFAULT_TAUS, readinessAll, type Impulse, type SraSetInput, type Taus,
} from './sraEngine'

/** Fenêtre d'historique prise en compte (au-delà, la contribution est négligeable). */
export const HISTORY_DAYS = 60
const DAY = 86_400_000

export const calibrationToTaus = (c: SraCalibration | undefined): Taus =>
  c ? { nervous: c.nervousTauHours, muscular: c.muscularTauHours, tendinous: c.tendonTauHours } : DEFAULT_TAUS

/** Charge l'historique récent et le convertit en impulsions de stress (poids d'impact actuels des exercices). */
export async function loadImpulses(now = Date.now()): Promise<Impulse[]> {
  const since = now - HISTORY_DAYS * DAY
  const [sets, exercises] = await Promise.all([
    db.workoutSets.where('completedAt').aboveOrEqual(since).toArray(),
    db.exercises.toArray(),
  ])
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const inputs: SraSetInput[] = []
  for (const s of sets) {
    const ex = byId.get(s.exerciseId)
    if (!ex) continue
    inputs.push({
      completedAt: s.completedAt, reps: s.reps, durationSeconds: s.durationSeconds, addedWeightKg: s.addedWeightKg,
      rpe: s.rpe, isWarmup: s.isWarmup, metricType: ex.metricType, impactWeights: ex.impactWeights,
    })
  }
  return buildImpulses(inputs)
}

export async function loadTaus(): Promise<Taus> {
  return calibrationToTaus(await db.sraCalibration.get(DEFAULT_CALIBRATION_ID))
}

export async function resetCalibration(): Promise<void> {
  await db.sraCalibration.put({
    id: DEFAULT_CALIBRATION_ID,
    nervousTauHours: DEFAULT_TAUS.nervous,
    muscularTauHours: DEFAULT_TAUS.muscular,
    tendonTauHours: DEFAULT_TAUS.tendinous,
    lastUpdated: Date.now(),
    syncStatus: 'pending',
  })
}

/**
 * Auto-calibration : compare la readiness prédite par le modèle à la fin de la séance au ressenti saisi,
 * puis ajuste les τ (learning rate 0.15). À appeler UNE fois, juste après l'enregistrement de la séance.
 * Limite connue : la prédiction inclut la séance qui vient d'être faite (dont l'impact initial ne dépend pas de τ) ;
 * c'est une règle heuristique de correction de la vitesse de récupération, pas une régression.
 */
export async function calibrateAfterWorkout(workoutId: string): Promise<Taus | null> {
  const workout = await db.workouts.get(workoutId)
  const fb = workout?.postWorkoutFeedback
  if (!workout || !fb) return null
  const sets = await db.workoutSets.where('workoutId').equals(workoutId).toArray()
  const t = Math.max(workout.date, ...sets.filter((s) => !s.isWarmup).map((s) => s.completedAt))
  const impulses = await loadImpulses(t + 1)
  const current = await loadTaus()
  const next = calibrateTaus(current, readinessAll(impulses, current, t), fb)
  if (next.nervous !== current.nervous || next.muscular !== current.muscular || next.tendinous !== current.tendinous) {
    await db.sraCalibration.put({
      id: DEFAULT_CALIBRATION_ID,
      nervousTauHours: next.nervous,
      muscularTauHours: next.muscular,
      tendonTauHours: next.tendinous,
      lastUpdated: Date.now(),
      syncStatus: 'pending',
    })
  }
  return next
}
