/**
 * Moteur SRA (Stress – Recovery – Adaptation) — fonctions pures, sans dépendance à Dexie/React.
 *
 * Modèle par système k ∈ {nervous, muscular, tendinous}, deux composantes (Fatigue / Fitness) :
 *   Readiness_k(t) = 100 + DIP · Σ_i (S_i,k / REF_k) · [ a·e^(−Δ/(m·τ_k)) − (1+a)·e^(−Δ/τ_k) ]
 * avec Δ = heures écoulées depuis la série i (Δ ≥ 0).
 *   - terme −(1+a)·e^(−Δ/τ)  : fatigue, qui se dissipe avec la constante de temps τ (table sraCalibration) ;
 *   - terme +a·e^(−Δ/(m·τ))  : adaptation (fitness), plus lente (m·τ) ;
 *   - à Δ = 0 l'impact net vaut exactement −DIP·S/REF (la fatigue masque l'adaptation), puis la fatigue
 *     retombe plus vite que l'adaptation → dépassement de 100 % = fenêtre de surcompensation.
 * Au repos prolongé, tout tend vers 100 % (pas de gain infini).
 */
import type { ImpactWeights, MetricType, PostWorkoutFeedback } from '../db/types'

export type SraSystem = 'nervous' | 'muscular' | 'tendinous'
export const SRA_SYSTEMS: SraSystem[] = ['nervous', 'muscular', 'tendinous']

export const SYSTEM_LABELS: Record<SraSystem, string> = {
  nervous: 'Système Nerveux',
  muscular: 'Musculaire',
  tendinous: 'Tendons & Articulations',
}

/** τ en heures, par système. */
export type Taus = Record<SraSystem, number>
export const DEFAULT_TAUS: Taus = { nervous: 60, muscular: 48, tendinous: 96 }
/** Bornes de sécurité de l'auto-calibration. */
export const TAU_BOUNDS: Record<SraSystem, [number, number]> = {
  nervous: [24, 120],
  muscular: [24, 96],
  tendinous: [48, 192],
}

/* ---- Constantes du modèle (à affiner avec l'usage réel) ---- */
/** Chute de readiness (points) pour un stress égal à REF juste après la série. */
export const DIP_PER_REF = 25
/** Stress brut « de référence » par système (≈ une séance chargée). */
export const REF_STRESS: Record<SraSystem, number> = { nervous: 55, muscular: 70, tendinous: 45 }
export const ADAPT_GAIN = 2 // a
export const ADAPT_TAU_MULT = 2 // m
export const READINESS_MIN = 30
export const READINESS_MAX = 125
/** RPE supposé quand il n'est pas renseigné. */
export const DEFAULT_RPE = 8
export const LEARNING_RATE = 0.15

const HOUR = 3_600_000

/* ------------------------------------------------------------------ Stress d'une série */

export interface SraSetInput {
  completedAt: number
  reps: number | null
  durationSeconds: number | null
  addedWeightKg: number
  rpe: number | null
  isWarmup: boolean
  metricType: MetricType
  impactWeights: ImpactWeights
}

export type Stress = Record<SraSystem, number>

export const rpeFactor = (rpe: number | null) => Math.pow((rpe ?? DEFAULT_RPE) / 10, 2.5)

/** Charge brute : isométrie → secondes ; reps → répétitions ; « both » → reps + secondes. */
export function setLoad(s: Pick<SraSetInput, 'reps' | 'durationSeconds' | 'addedWeightKg' | 'metricType'>): number {
  const mult = Math.max(0.1, 1 + s.addedWeightKg / 70) // lest négatif (assistance) borné
  const reps = s.reps ?? 0
  const sec = s.durationSeconds ?? 0
  const base = s.metricType === 'seconds' ? sec : s.metricType === 'reps' ? reps : reps + sec
  return base * mult
}

export function setStress(s: SraSetInput): Stress {
  if (s.isWarmup) return { nervous: 0, muscular: 0, tendinous: 0 }
  const raw = rpeFactor(s.rpe) * setLoad(s)
  return {
    nervous: raw * s.impactWeights.nervous,
    muscular: raw * s.impactWeights.muscular,
    tendinous: raw * s.impactWeights.tendinous,
  }
}

export interface Impulse extends Stress { t: number }

export function buildImpulses(sets: SraSetInput[]): Impulse[] {
  return sets
    .filter((s) => !s.isWarmup)
    .map((s) => ({ t: s.completedAt, ...setStress(s) }))
    .filter((i) => i.nervous + i.muscular + i.tendinous > 0)
    .sort((a, b) => a.t - b.t)
}

/* ------------------------------------------------------------------ Readiness */

const clampR = (r: number) => Math.min(READINESS_MAX, Math.max(READINESS_MIN, r))

export function readinessAt(impulses: Impulse[], system: SraSystem, tau: number, t: number): number {
  let sum = 0
  const slow = ADAPT_TAU_MULT * tau
  for (const imp of impulses) {
    if (imp.t > t) break // trié par t
    const w = imp[system]
    if (w === 0) continue
    const dh = (t - imp.t) / HOUR
    sum += (w / REF_STRESS[system]) * (ADAPT_GAIN * Math.exp(-dh / slow) - (1 + ADAPT_GAIN) * Math.exp(-dh / tau))
  }
  return clampR(100 + DIP_PER_REF * sum)
}

export function readinessAll(impulses: Impulse[], taus: Taus, t: number): Record<SraSystem, number> {
  return {
    nervous: readinessAt(impulses, 'nervous', taus.nervous, t),
    muscular: readinessAt(impulses, 'muscular', taus.muscular, t),
    tendinous: readinessAt(impulses, 'tendinous', taus.tendinous, t),
  }
}

export interface CurvePoint { t: number; nervous: number; muscular: number; tendinous: number }

export function simulate(impulses: Impulse[], taus: Taus, fromMs: number, toMs: number, stepHours = 3): CurvePoint[] {
  const out: CurvePoint[] = []
  for (let t = fromMs; t <= toMs; t += stepHours * HOUR) out.push({ t, ...readinessAll(impulses, taus, t) })
  return out
}

/* ------------------------------------------------------------------ Statut & analyse */

export type ReadinessStatus = 'fatigue' | 'partial' | 'recovered' | 'peak' | 'high'

/** <85 fatigue · 85–95 récupération partielle · 95–100 récupéré · 100–110 surcompensation optimale · >110 très frais. */
export function readinessStatus(r: number): ReadinessStatus {
  if (r < 85) return 'fatigue'
  if (r < 95) return 'partial'
  if (r <= 100) return 'recovered'
  if (r <= 110) return 'peak'
  return 'high'
}

export const STATUS_LABELS: Record<ReadinessStatus, string> = {
  fatigue: 'Fatigué',
  partial: 'Récupération partielle',
  recovered: 'Récupéré',
  peak: 'Surcompensation',
  high: 'Très frais',
}

export interface SystemAnalysis {
  system: SraSystem
  readiness: number
  status: ReadinessStatus
  /** Heures avant d'atteindre 100 % (0 si déjà ≥ 100) ; null si non atteint sous 21 jours. */
  hoursTo100: number | null
  /** Heures avant d'atteindre 95 % (0 si déjà ≥ 95) ; null si non atteint sous 21 jours. */
  hoursTo95: number | null
  /** Pic de surcompensation à venir (> 100 %), s'il existe dans les 21 prochains jours. */
  peak: { hours: number; value: number } | null
}

const HORIZON_H = 21 * 24

export function analyzeSystem(impulses: Impulse[], taus: Taus, system: SraSystem, now: number): SystemAnalysis {
  const readiness = readinessAt(impulses, system, taus[system], now)
  let hoursTo100: number | null = readiness >= 99.5 ? 0 : null
  let hoursTo95: number | null = readiness >= 95 ? 0 : null
  let best = readiness, bestH = 0
  for (let h = 1; h <= HORIZON_H; h++) {
    const r = readinessAt(impulses, system, taus[system], now + h * HOUR)
    if (hoursTo95 === null && r >= 95) hoursTo95 = h
    if (hoursTo100 === null && r >= 99.5) hoursTo100 = h
    if (r > best) { best = r; bestH = h }
  }
  const peak = bestH > 0 && best > 100.5 && best > readiness + 0.3 ? { hours: bestH, value: best } : null
  return { system, readiness, status: readinessStatus(readiness), hoursTo100, hoursTo95, peak }
}

export function analyzeAll(impulses: Impulse[], taus: Taus, now: number): Record<SraSystem, SystemAnalysis> {
  return {
    nervous: analyzeSystem(impulses, taus, 'nervous', now),
    muscular: analyzeSystem(impulses, taus, 'muscular', now),
    tendinous: analyzeSystem(impulses, taus, 'tendinous', now),
  }
}

/* ------------------------------------------------------------------ Auto-calibration */

/**
 * Traduit les notes /10 du ressenti en readiness « vécue » (60 % = au plus bas, 105 % = au plus frais).
 * nervousFeeling : 10 = frais ; muscularSoreness / tendonSensitivity : 10 = très mal.
 */
export function feedbackToReadiness(fb: PostWorkoutFeedback): Record<SraSystem, number> {
  const toR = (q: number) => 60 + 45 * q
  return {
    nervous: toR((fb.nervousFeeling - 1) / 9),
    muscular: toR(1 - (fb.muscularSoreness - 1) / 9),
    tendinous: toR(1 - (fb.tendonSensitivity - 1) / 9),
  }
}

/** Écart minimal (en points) sous lequel on considère le modèle correct. */
const DEADBAND = 5

/**
 * Ajuste chaque τ de ±(learningRate × écart normalisé) :
 * ressenti plus fatigué que prédit (prédit − vécu > 0) → τ augmente (récupération plus lente) ; l'inverse le réduit.
 * Exemple : prédit 95 %, vécu 75 % → écart 20 → τ × (1 + 0.15 × 0.5) = +7,5 %.
 */
export function calibrateTaus(
  taus: Taus,
  predicted: Record<SraSystem, number>,
  feedback: PostWorkoutFeedback,
  learningRate = LEARNING_RATE,
): Taus {
  const felt = feedbackToReadiness(feedback)
  const next = { ...taus }
  for (const k of SRA_SYSTEMS) {
    const err = predicted[k] - felt[k]
    if (Math.abs(err) < DEADBAND) continue
    const delta = Math.max(-1, Math.min(1, err / 40))
    const [lo, hi] = TAU_BOUNDS[k]
    next[k] = Math.round(Math.min(hi, Math.max(lo, taus[k] * (1 + learningRate * delta))) * 10) / 10
  }
  return next
}

/* ------------------------------------------------------------------ Recommandation */

export type Tone = 'rest' | 'caution' | 'good' | 'peak'
export interface Recommendation { tone: Tone; title: string; text: string }

const SHORT: Record<SraSystem, string> = { nervous: 'SNC', muscular: 'Muscles', tendinous: 'Tendons' }
const pct = (r: number) => `${Math.round(r)}%`

export function formatHours(h: number): string {
  if (h < 1) return '< 1 h'
  if (h < 48) return `${Math.round(h)} h`
  const d = Math.floor(h / 24), rem = Math.round(h - d * 24)
  return rem ? `${d} j ${rem} h` : `${d} j`
}

export function recommend(a: Record<SraSystem, SystemAnalysis>): Recommendation {
  const r = { nervous: a.nervous.readiness, muscular: a.muscular.readiness, tendinous: a.tendinous.readiness }
  const lows = SRA_SYSTEMS.filter((k) => r[k] < 95).sort((x, y) => r[x] - r[y])
  const state = lows.map((k) => `${SHORT[k]} à ${pct(r[k])}`).join(', ')
  const straightArmRisk = Math.min(r.nervous, r.tendinous)

  if (lows.length === 0) {
    const inWindow = SRA_SYSTEMS.some((k) => r[k] > 100 && r[k] <= 110)
    return inWindow
      ? { tone: 'peak', title: 'Fenêtre de surcompensation', text: `Tous les systèmes sont à ≥ 95 % et certains au-dessus de 100 % : c'est le moment idéal pour viser un PR ou une tenue maximale (Planche, Front Lever…).` }
      : { tone: 'good', title: 'Prêt à performer', text: `Tout est récupéré (≥ 95 %). Tu peux placer ta séance la plus exigeante : isométries bras tendus à haute intensité, skills et séries lourdes.` }
  }

  const advice: string[] = []
  if (straightArmRisk < 85) advice.push('évite les isométries max bras tendus (Planche, Front Lever, Iron Cross, Maltese) aujourd\'hui')
  else if (straightArmRisk < 95) advice.push('limite les tenues bras tendus (variantes tuck / séries courtes, RPE ≤ 8)')
  if (r.muscular < 85) advice.push('réduis le volume de poussée/tirage')
  if (r.nervous < 85 && r.tendinous >= 85) advice.push('évite les efforts explosifs ou maximaux')

  const severe = lows.filter((k) => r[k] < 85).length
  let tone: Tone = severe > 0 ? 'rest' : 'caution'
  let ending: string
  if (severe >= 2) ending = 'privilégie du repos ou de la mobilité légère'
  else if (severe === 1) ending = 'privilégie du volume léger ou du repos'
  else ending = 'une séance modérée (volume contrôlé, loin de l\'échec) reste possible'

  const hoursTo95 = Math.max(...lows.map((k) => a[k].hoursTo95 ?? HORIZON_H))
  const eta = hoursTo95 >= HORIZON_H ? '' : ` Retour à ≥ 95 % partout dans ~${formatHours(hoursTo95)}.`
  if (severe === 0 && advice.length === 0) tone = 'caution'
  return {
    tone,
    title: severe ? 'Récupération en cours' : 'Presque récupéré',
    text: `${state} : ${[...advice, ending].join(', ')}.${eta}`,
  }
}
