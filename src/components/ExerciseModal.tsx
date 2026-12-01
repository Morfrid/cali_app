import { useState } from 'react'
import { RotateCcw, Trash2, X } from 'lucide-react'
import clsx from 'clsx'
import { CATEGORIES, db, type Exercise, type ExerciseCategory, type ImpactWeights, type MetricType } from '../db/database'
import { deleteRows } from '../db/writes'
import { METRIC_LABELS, SYSTEMS, sameWeights } from './exerciseUtils'

const FALLBACK: ImpactWeights = { nervous: 0.5, muscular: 0.5, tendinous: 0.5 }
const round = (n: number) => Math.round(n * 100) / 100

/** Création (exercise = null) ou édition d'un exercice ; les coefficients sont éditables pour tous. */
export default function ExerciseModal({ exercise, onClose }: { exercise: Exercise | null; onClose: () => void }) {
  const isNew = exercise === null
  const locked = !isNew && !exercise.isCustom // nom/catégorie/mesure figés pour les exercices de base
  const [name, setName] = useState(exercise?.name ?? '')
  const [category, setCategory] = useState<ExerciseCategory>(exercise?.category ?? 'Push')
  const [metric, setMetric] = useState<MetricType>(exercise?.metricType ?? 'reps')
  const [weights, setWeights] = useState<ImpactWeights>(exercise?.impactWeights ?? FALLBACK)
  const [error, setError] = useState('')

  const defaults = exercise?.defaultImpactWeights
  const canReset = !!defaults && !sameWeights(weights, defaults)

  async function save() {
    const trimmed = name.trim()
    if (!trimmed) return setError('Le nom est obligatoire.')
    const dup = await db.exercises.where('name').equalsIgnoreCase(trimmed).first()
    if (dup && dup.id !== exercise?.id) return setError('Un exercice porte déjà ce nom.')
    const base = {
      name: trimmed, category, metricType: metric, impactWeights: weights,
      syncStatus: 'pending' as const, updatedAt: Date.now(),
    }
    if (isNew) {
      await db.exercises.add({ id: crypto.randomUUID(), ...base, isCustom: true })
    } else {
      await db.exercises.update(exercise.id, base)
    }
    onClose()
  }

  async function remove() {
    if (!exercise || !confirm(`Supprimer « ${exercise.name} » ?`)) return
    const used = await db.workoutSets.where('exerciseId').equals(exercise.id).count()
    if (used > 0 && !confirm(`Cet exercice est utilisé dans ${used} série(s) de l'historique. Supprimer quand même ?`)) return
    await deleteRows('exercises', [exercise.id])
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:max-w-md md:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{isNew ? 'Nouvel exercice' : exercise.name}</h2>
          <button onClick={onClose} aria-label="Fermer" className="rounded-full p-1.5 text-muted hover:text-ink">
            <X size={20} />
          </button>
        </div>

        {!locked && (
          <div className="mt-4 space-y-3">
            <Field label="Nom">
              <input
                value={name}
                onChange={(e) => { setName(e.target.value); setError('') }}
                autoFocus={isNew}
                placeholder="Ex : One-arm Handstand"
                className="w-full rounded-xl border border-line bg-bg px-3 py-2.5 outline-none focus:border-accent"
              />
            </Field>
            <Field label="Catégorie">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExerciseCategory)}
                className="w-full rounded-xl border border-line bg-bg px-3 py-2.5 outline-none focus:border-accent"
              >
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Type de mesure">
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(METRIC_LABELS) as MetricType[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMetric(m)}
                    className={clsx(
                      'rounded-xl border px-2 py-2 text-xs font-medium',
                      m === metric ? 'border-accent bg-accent/15 text-accent-soft' : 'border-line text-muted',
                    )}
                  >
                    {METRIC_LABELS[m]}
                  </button>
                ))}
              </div>
            </Field>
          </div>
        )}
        {locked && <p className="mt-1 text-xs text-muted">{exercise.category} · {METRIC_LABELS[exercise.metricType]}</p>}

        <h3 className="mt-5 text-sm font-semibold">Impact physiologique</h3>
        <p className="text-xs text-muted">Ajuste selon l'effort réel que ce mouvement représente pour toi.</p>
        <div className="mt-3 space-y-4">
          {SYSTEMS.map((s) => (
            <div key={s.key}>
              <div className="flex justify-between text-sm">
                <span className="flex items-center gap-2"><i className={clsx('h-2 w-2 rounded-full', s.color)} />{s.label}</span>
                <span className="tabular-nums text-accent-soft">{weights[s.key].toFixed(2)}</span>
              </div>
              <input
                type="range" min={0.1} max={1} step={0.05}
                value={weights[s.key]}
                onChange={(e) => setWeights({ ...weights, [s.key]: round(Number(e.target.value)) })}
                className="mt-1 w-full"
                aria-label={`Impact ${s.label}`}
              />
            </div>
          ))}
        </div>

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

        <div className="mt-6 flex flex-wrap gap-2">
          {canReset && (
            <button
              onClick={() => setWeights(defaults!)}
              className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2.5 text-sm text-muted hover:text-ink"
            >
              <RotateCcw size={16} /> Réinitialiser par défaut
            </button>
          )}
          {!isNew && exercise.isCustom && (
            <button onClick={remove} className="flex items-center gap-1.5 rounded-xl border border-red-500/40 px-3 py-2.5 text-sm text-red-400">
              <Trash2 size={16} /> Supprimer
            </button>
          )}
          <button onClick={save} className="ml-auto rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white active:scale-95">
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
    </label>
  )
}
