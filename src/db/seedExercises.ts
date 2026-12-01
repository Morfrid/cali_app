import type { Exercise, ExerciseCategory, MetricType } from './types'

type Row = [string, ExerciseCategory, MetricType, number, number, number] // nom, cat, mesure, nerveux, musculaire, tendineux

// Bras tendus (Planche, Front Lever, Iron Cross, Maltese) : nervous & tendinous 0.85–1.0 par défaut.
const ROWS: Row[] = [
  // Straight-Arm Push
  ['Full Planche', 'Straight-Arm Push', 'seconds', 1.0, 0.9, 1.0],
  ['Straddle Planche', 'Straight-Arm Push', 'seconds', 0.95, 0.85, 0.95],
  ['Advanced Tuck Planche', 'Straight-Arm Push', 'seconds', 0.88, 0.75, 0.9],
  ['Tuck Planche', 'Straight-Arm Push', 'seconds', 0.85, 0.65, 0.85],
  ['Planche Lean', 'Straight-Arm Push', 'seconds', 0.6, 0.5, 0.8], // préparation, moins intense qu'une vraie planche
  ['Planche Press', 'Straight-Arm Push', 'reps', 0.95, 0.9, 0.95],
  ['Maltese', 'Straight-Arm Push', 'seconds', 1.0, 0.95, 1.0],
  // Straight-Arm Pull
  ['Front Lever', 'Straight-Arm Pull', 'seconds', 0.95, 0.85, 0.95],
  ['Straddle Front Lever', 'Straight-Arm Pull', 'seconds', 0.9, 0.8, 0.9],
  ['Advanced Tuck Front Lever', 'Straight-Arm Pull', 'seconds', 0.85, 0.7, 0.88],
  ['Tuck Front Lever', 'Straight-Arm Pull', 'seconds', 0.85, 0.6, 0.85],
  ['Back Lever', 'Straight-Arm Pull', 'seconds', 0.85, 0.7, 0.9],
  ['Iron Cross', 'Straight-Arm Pull', 'seconds', 1.0, 0.95, 1.0],
  ['Skin the Cat', 'Straight-Arm Pull', 'reps', 0.5, 0.5, 0.75],
  // Push
  ['Planche Push-ups', 'Push', 'reps', 0.95, 0.95, 0.9],
  ['Pseudo Planche Push-ups', 'Push', 'reps', 0.55, 0.7, 0.6],
  ['90° Push-ups', 'Push', 'reps', 0.9, 0.9, 0.85],
  ['Handstand Push-ups', 'Push', 'reps', 0.75, 0.85, 0.55],
  ['Weighted Dips', 'Push', 'reps', 0.6, 0.85, 0.55],
  ['Archer Push-ups', 'Push', 'reps', 0.5, 0.7, 0.4],
  ['Pike Push-ups', 'Push', 'reps', 0.35, 0.6, 0.3],
  ['Push-ups', 'Push', 'reps', 0.2, 0.5, 0.2],
  // Pull
  ['Muscle-up', 'Pull', 'reps', 0.8, 0.8, 0.65],
  ['Weighted Pull-ups', 'Pull', 'reps', 0.65, 0.85, 0.5],
  ['Pull-ups', 'Pull', 'reps', 0.4, 0.65, 0.35],
  ['Front Lever Pull-ups', 'Pull', 'reps', 0.9, 0.9, 0.8],
  ['Front Lever Touches', 'Pull', 'reps', 0.85, 0.85, 0.8],
  ['Archer Pull-ups', 'Pull', 'reps', 0.6, 0.75, 0.5],
  ['Ring Rows', 'Pull', 'reps', 0.2, 0.5, 0.25],
  // Core
  ['Dragon Flag', 'Core', 'reps', 0.7, 0.8, 0.5],
  ['L-Sit', 'Core', 'seconds', 0.4, 0.55, 0.35],
  ['Hanging Leg Raises', 'Core', 'reps', 0.3, 0.6, 0.25],
  ['Hollow Body Hold', 'Core', 'seconds', 0.2, 0.45, 0.15],
  // Legs
  ['Pistol Squats', 'Legs', 'reps', 0.5, 0.75, 0.5],
  ['Nordic Curl', 'Legs', 'reps', 0.5, 0.85, 0.7],
]

export const slug = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export function buildSeedExercises(): Exercise[] {
  return ROWS.map(([name, category, metricType, nervous, muscular, tendinous]) => ({
    id: `ex-${slug(name)}`,
    name,
    category,
    metricType,
    impactWeights: { nervous, muscular, tendinous },
    defaultImpactWeights: { nervous, muscular, tendinous },
    isCustom: false,
    // Les exercices d'usine existent sur chaque appareil : 'synced' + updatedAt 0 pour ne jamais écraser
    // une version calibrée du cloud. Ils ne sont poussés qu'une fois modifiés par l'utilisateur.
    syncStatus: 'synced',
    updatedAt: 0,
  }))
}
