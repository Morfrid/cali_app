import type { ImpactWeights, MetricType } from '../db/database'

export const METRIC_LABELS: Record<MetricType, string> = {
  reps: 'Répétitions',
  seconds: 'Isométrie (s)',
  both: 'Reps + secondes',
}
export const metricLabel = (m: MetricType) => METRIC_LABELS[m]

export const sameWeights = (a: ImpactWeights, b: ImpactWeights) =>
  a.nervous === b.nervous && a.muscular === b.muscular && a.tendinous === b.tendinous

export const SYSTEMS = [
  { key: 'nervous', label: 'Nerveux', color: 'bg-nervous' },
  { key: 'muscular', label: 'Musculaire', color: 'bg-muscular' },
  { key: 'tendinous', label: 'Tendineux', color: 'bg-tendon' },
] as const
