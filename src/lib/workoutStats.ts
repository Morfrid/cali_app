import { db, type WorkoutSet } from '../db/database'

/** Valeurs numériques d'une série (réelle ou brouillon parsé). */
export interface SetValues {
  reps: number | null
  durationSeconds: number | null
  addedWeightKg: number
  rpe: number | null
}

export interface PrSnapshot {
  /** Nombre de séries de travail dans l'historique (0 = jamais fait → pas de badge PR). */
  count: number
  maxSeconds: number
  maxReps: number
  maxWeight: number
  maxVolume: number
}

export const EMPTY_PR: PrSnapshot = { count: 0, maxSeconds: 0, maxReps: 0, maxWeight: 0, maxVolume: 0 }

/** Volume d'une série : (reps ou secondes) × lest si lest > 0, sinon (reps ou secondes). */
export function setVolume(v: SetValues): number {
  const units = v.reps ?? v.durationSeconds ?? 0
  return v.addedWeightKg > 0 ? units * v.addedWeightKg : units
}

export function addToPr(pr: PrSnapshot, v: SetValues): PrSnapshot {
  return {
    count: pr.count + 1,
    maxSeconds: Math.max(pr.maxSeconds, v.durationSeconds ?? 0),
    maxReps: Math.max(pr.maxReps, v.reps ?? 0),
    maxWeight: Math.max(pr.maxWeight, v.addedWeightKg),
    maxVolume: Math.max(pr.maxVolume, setVolume(v)),
  }
}

/** Une série bat le PR si elle dépasse un des 4 records ; jamais pour un exercice sans historique. */
export function beatsPr(pr: PrSnapshot, v: SetValues): boolean {
  if (pr.count === 0) return false
  return (
    ((v.durationSeconds ?? 0) > pr.maxSeconds) ||
    ((v.reps ?? 0) > pr.maxReps) ||
    (v.addedWeightKg > pr.maxWeight) ||
    setVolume(v) > pr.maxVolume
  )
}

const num = (n: number) => String(Math.round(n * 100) / 100)

/** Format long : « 5s @ RPE 9 », « 8 reps (+10kg) @ RPE 9.5 ». */
export function fmtSet(v: SetValues): string {
  const main = [v.reps ? `${v.reps} reps` : '', v.durationSeconds ? `${num(v.durationSeconds)}s` : ''].filter(Boolean).join(' · ') || '—'
  const w = v.addedWeightKg ? ` (${v.addedWeightKg > 0 ? '+' : ''}${num(v.addedWeightKg)}kg)` : ''
  const r = v.rpe ? ` @ RPE ${v.rpe}` : ''
  return main + w + r
}

/** Format compact pour la colonne « Précédent ». */
export function fmtPrev(v: SetValues): string {
  const main = [v.reps ? `${v.reps}` : '', v.durationSeconds ? `${num(v.durationSeconds)}s` : ''].filter(Boolean).join('×') || '—'
  return v.addedWeightKg ? `${v.addedWeightKg > 0 ? '+' : ''}${num(v.addedWeightKg)}kg × ${main}` : main
}

export interface ExerciseStats {
  /** Séries de travail de la dernière séance contenant l'exercice, dans l'ordre. */
  last: WorkoutSet[]
  pr: PrSnapshot
}

export async function loadExerciseStats(exerciseId: string): Promise<ExerciseStats> {
  const all = (await db.workoutSets.where('exerciseId').equals(exerciseId).toArray()).filter((s) => !s.isWarmup)
  if (all.length === 0) return { last: [], pr: EMPTY_PR }
  const pr = all.reduce<PrSnapshot>((acc, s) => addToPr(acc, s), EMPTY_PR)
  const workouts = await db.workouts.bulkGet([...new Set(all.map((s) => s.workoutId))])
  let lastId: string | null = null
  let lastDate = -Infinity
  for (const w of workouts) if (w && w.date > lastDate) { lastDate = w.date; lastId = w.id }
  const last = all.filter((s) => s.workoutId === lastId).sort((a, b) => a.setOrder - b.setOrder)
  return { last, pr }
}
