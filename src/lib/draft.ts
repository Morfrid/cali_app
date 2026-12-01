import type { SetValues } from './workoutStats'

/** Série en cours de saisie : champs en string pour garder la frappe libre (« 7. »). */
export interface DraftSet {
  id: string
  weight: string
  reps: string
  seconds: string
  rpe: number | null
  warmup: boolean
  done: boolean
  completedAt?: number
}

export interface DraftExercise {
  id: string
  exerciseId: string
  sets: DraftSet[]
}

export interface WorkoutDraft {
  id: string
  name: string
  startedAt: number
  exercises: DraftExercise[]
}

const DRAFT_KEY = 'cali.workoutDraft.v1'
const REST_KEY = 'cali.restSettings.v1'

export function loadDraft(): WorkoutDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    return raw ? (JSON.parse(raw) as WorkoutDraft) : null
  } catch { return null }
}
export function saveDraft(d: WorkoutDraft | null) {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
    else localStorage.removeItem(DRAFT_KEY)
  } catch { /* stockage indisponible */ }
}

export interface RestSettings { seconds: number; auto: boolean }
export function loadRestSettings(): RestSettings {
  try {
    const s = JSON.parse(localStorage.getItem(REST_KEY) ?? 'null') as RestSettings | null
    if (s && typeof s.seconds === 'number') return s
  } catch { /* ignore */ }
  return { seconds: 120, auto: true }
}
export function saveRestSettings(s: RestSettings) {
  try { localStorage.setItem(REST_KEY, JSON.stringify(s)) } catch { /* ignore */ }
}

export const uid = () => crypto.randomUUID()

export const newSet = (init: Partial<DraftSet> = {}): DraftSet => ({
  id: uid(), weight: '', reps: '', seconds: '', rpe: null, warmup: false, done: false, ...init,
})

export const parseNum = (s: string): number | null => {
  const n = Number(s.replace(',', '.').trim())
  return s.trim() !== '' && Number.isFinite(n) ? n : null
}

export function toValues(s: DraftSet): SetValues {
  const reps = parseNum(s.reps)
  const sec = parseNum(s.seconds)
  return {
    reps: reps && reps > 0 ? reps : null,
    durationSeconds: sec && sec > 0 ? sec : null,
    addedWeightKg: parseNum(s.weight) ?? 0,
    rpe: s.rpe,
  }
}

export const defaultWorkoutName = (d = new Date()) =>
  `Séance du ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`
