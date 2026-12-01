/** Analytique long terme — fonctions pures (aucune dépendance à Dexie/React). */
import type { Exercise, MetricType, Workout, WorkoutSet } from '../db/types'
import { addToPr, EMPTY_PR, setVolume, type PrSnapshot, type SetValues } from '../lib/workoutStats'

const values = (s: WorkoutSet): SetValues => ({
  reps: s.reps, durationSeconds: s.durationSeconds, addedWeightKg: s.addedWeightKg, rpe: s.rpe,
})

/** Mesure principale d'une série selon le type d'exercice (secondes / reps ; « both » : reps sinon secondes). */
export function primaryValue(s: Pick<WorkoutSet, 'reps' | 'durationSeconds'>, metric: MetricType): number {
  if (metric === 'seconds') return s.durationSeconds ?? 0
  if (metric === 'reps') return s.reps ?? 0
  return s.reps ?? s.durationSeconds ?? 0
}

/**
 * Score de difficulté / meilleure série estimée = capacité maximale équivalente à RPE 10, lest inclus.
 *  - reps : reps + (10 − RPE) répétitions en réserve ;
 *  - isométrie : secondes × (1 + 0,1 × (10 − RPE)) ;
 *  puis × (1 + lest/70). RPE absent → traité comme 10 (pas de bonus).
 */
export function difficultyScore(s: Pick<WorkoutSet, 'reps' | 'durationSeconds' | 'addedWeightKg' | 'rpe'>, metric: MetricType): number {
  const rir = Math.max(0, 10 - (s.rpe ?? 10))
  const isIso = metric === 'seconds' || (metric === 'both' && !s.reps)
  const base = primaryValue(s, metric)
  const est = isIso ? base * (1 + 0.1 * rir) : base + rir
  return est * Math.max(0.1, 1 + s.addedWeightKg / 70)
}

const byTime = (dateOf: Map<string, number>) => (a: WorkoutSet, b: WorkoutSet) =>
  (dateOf.get(a.workoutId) ?? 0) - (dateOf.get(b.workoutId) ?? 0) || a.setOrder - b.setOrder

export function prKinds(pr: PrSnapshot, v: SetValues): string[] {
  if (pr.count === 0) return []
  const k: string[] = []
  if ((v.durationSeconds ?? 0) > pr.maxSeconds) k.push('durée')
  if ((v.reps ?? 0) > pr.maxReps) k.push('reps')
  if (v.addedWeightKg > pr.maxWeight) k.push('lest')
  if (setVolume(v) > pr.maxVolume) k.push('volume')
  return k
}

/* ------------------------------------------------------------------ Résumé des séances */

export interface WorkoutPr { exerciseId: string; name: string; kinds: string[] }

export interface WorkoutSummary {
  workout: Workout
  workingSets: number
  totalReps: number
  totalSeconds: number
  exerciseNames: string[]
  prs: WorkoutPr[]
}

/**
 * Résume chaque séance (plus récente d'abord). Un PR = une série de travail qui dépasse un des 4 records
 * (durée, reps, lest, volume) calculés sur tout l'historique antérieur ; la 1re fois qu'on fait un exercice n'en est pas un.
 */
export function summarizeWorkouts(workouts: Workout[], sets: WorkoutSet[], exercises: Exercise[]): WorkoutSummary[] {
  const exName = new Map(exercises.map((e) => [e.id, e.name]))
  const dateOf = new Map(workouts.map((w) => [w.id, w.date]))
  const prsByWorkout = new Map<string, Map<string, Set<string>>>()

  const perExercise = new Map<string, WorkoutSet[]>()
  for (const s of sets) {
    if (s.isWarmup) continue
    const arr = perExercise.get(s.exerciseId)
    if (arr) arr.push(s); else perExercise.set(s.exerciseId, [s])
  }
  for (const [exerciseId, list] of perExercise) {
    let run = EMPTY_PR
    for (const s of list.sort(byTime(dateOf))) {
      const v = values(s)
      const kinds = prKinds(run, v)
      if (kinds.length) {
        const m = prsByWorkout.get(s.workoutId) ?? new Map<string, Set<string>>()
        const set = m.get(exerciseId) ?? new Set<string>()
        kinds.forEach((k) => set.add(k))
        m.set(exerciseId, set)
        prsByWorkout.set(s.workoutId, m)
      }
      run = addToPr(run, v)
    }
  }

  const setsByWorkout = new Map<string, WorkoutSet[]>()
  for (const s of sets) {
    const arr = setsByWorkout.get(s.workoutId)
    if (arr) arr.push(s); else setsByWorkout.set(s.workoutId, [s])
  }

  return [...workouts]
    .sort((a, b) => b.date - a.date)
    .map((workout) => {
      const ws = (setsByWorkout.get(workout.id) ?? []).sort((a, b) => a.setOrder - b.setOrder)
      const working = ws.filter((s) => !s.isWarmup)
      const prs = [...(prsByWorkout.get(workout.id) ?? [])].map(([exerciseId, kinds]) => ({
        exerciseId, name: exName.get(exerciseId) ?? '?', kinds: [...kinds],
      }))
      return {
        workout,
        workingSets: working.length,
        totalReps: working.reduce((n, s) => n + (s.reps ?? 0), 0),
        totalSeconds: working.reduce((n, s) => n + (s.durationSeconds ?? 0), 0),
        exerciseNames: [...new Set(ws.map((s) => exName.get(s.exerciseId) ?? '?'))],
        prs,
      }
    })
}

/* ------------------------------------------------------------------ Progression par exercice */

export interface SessionPoint {
  workoutId: string
  date: number
  /** Meilleure mesure principale (secondes ou reps) de la séance, et record cumulé à cette date. */
  best: number
  runningBest: number
  maxWeight: number
  runningMaxWeight: number
  /** Meilleur score de difficulté estimé de la séance, et cumulé. */
  score: number
  runningScore: number
  /** Volume total de l'exercice sur la séance (Σ setVolume). */
  volume: number
  sets: number
}

export function exerciseSessions(exercise: Exercise, sets: WorkoutSet[], workouts: Workout[]): SessionPoint[] {
  const dateOf = new Map(workouts.map((w) => [w.id, w.date]))
  const groups = new Map<string, WorkoutSet[]>()
  for (const s of sets) {
    if (s.exerciseId !== exercise.id || s.isWarmup || !dateOf.has(s.workoutId)) continue
    const g = groups.get(s.workoutId)
    if (g) g.push(s); else groups.set(s.workoutId, [s])
  }
  const sessions = [...groups.entries()]
    .map(([id, list]) => ({ id, date: dateOf.get(id)!, list }))
    .sort((a, b) => a.date - b.date)

  let rb = 0, rw = 0, rs = 0
  return sessions.map(({ id, date, list }) => {
    const best = Math.max(...list.map((s) => primaryValue(s, exercise.metricType)))
    const maxWeight = Math.max(...list.map((s) => s.addedWeightKg))
    const score = Math.max(...list.map((s) => difficultyScore(s, exercise.metricType)))
    rb = Math.max(rb, best); rw = Math.max(rw, maxWeight); rs = Math.max(rs, score)
    return {
      workoutId: id, date, best, runningBest: rb, maxWeight, runningMaxWeight: rw, score, runningScore: rs,
      volume: list.reduce((n, s) => n + setVolume(values(s)), 0), sets: list.length,
    }
  })
}

export interface ExerciseRecords {
  maxHold: { value: number; date: number } | null
  maxReps: { value: number; date: number } | null
  maxWeight: { value: number; date: number } | null
  bestEstimated: { score: number; set: WorkoutSet; date: number } | null
  bestVolume: { value: number; date: number } | null
}

export function exerciseRecords(exercise: Exercise, sets: WorkoutSet[], workouts: Workout[]): ExerciseRecords {
  const dateOf = new Map(workouts.map((w) => [w.id, w.date]))
  const rec: ExerciseRecords = { maxHold: null, maxReps: null, maxWeight: null, bestEstimated: null, bestVolume: null }
  for (const s of sets) {
    const date = dateOf.get(s.workoutId)
    if (s.exerciseId !== exercise.id || s.isWarmup || date === undefined) continue
    if (s.durationSeconds && (!rec.maxHold || s.durationSeconds > rec.maxHold.value)) rec.maxHold = { value: s.durationSeconds, date }
    if (s.reps && (!rec.maxReps || s.reps > rec.maxReps.value)) rec.maxReps = { value: s.reps, date }
    if (s.addedWeightKg > 0 && (!rec.maxWeight || s.addedWeightKg > rec.maxWeight.value)) rec.maxWeight = { value: s.addedWeightKg, date }
    const score = difficultyScore(s, exercise.metricType)
    if (score > 0 && (!rec.bestEstimated || score > rec.bestEstimated.score)) rec.bestEstimated = { score, set: s, date }
  }
  for (const p of exerciseSessions(exercise, sets, workouts)) {
    if (p.volume > 0 && (!rec.bestVolume || p.volume > rec.bestVolume.value)) rec.bestVolume = { value: p.volume, date: p.date }
  }
  return rec
}

export type RangeKey = '1m' | '3m' | '1y' | 'all'
export const RANGE_DAYS: Record<RangeKey, number | null> = { '1m': 30, '3m': 90, '1y': 365, all: null }

export function filterRange<T extends { date: number }>(points: T[], range: RangeKey, now = Date.now()): T[] {
  const days = RANGE_DAYS[range]
  return days === null ? points : points.filter((p) => p.date >= now - days * 86_400_000)
}
