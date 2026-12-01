import { Check, Plus, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import type { Exercise } from '../db/database'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { addToPr, beatsPr, fmtPrev, fmtSet, loadExerciseStats, type PrSnapshot } from '../lib/workoutStats'
import { newSet, parseNum, toValues, type DraftExercise, type DraftSet } from '../lib/draft'
import ImpactBars from './ImpactBars'

const RPE_OPTIONS = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]

interface Props {
  exercise: Exercise
  block: DraftExercise
  onChange: (b: DraftExercise) => void
  onRemove: () => void
  onSetCompleted: () => void
}

export default function ExerciseBlock({ exercise, block, onChange, onRemove, onSetCompleted }: Props) {
  const stats = useLiveQuery(() => loadExerciseStats(exercise.id), [exercise.id])
  const mt = exercise.metricType
  const showReps = mt !== 'seconds'
  const showSec = mt !== 'reps'
  const cols = ['1.75rem', 'minmax(0,1fr)', '3.6rem', showReps && '3.4rem', showSec && '3.4rem', '3.9rem', '2.5rem']
    .filter(Boolean).join(' ')

  // « Précédent » : n-ième série de travail de la dernière séance
  const workingIndex = new Map<string, number>()
  block.sets.filter((s) => !s.warmup).forEach((s, i) => workingIndex.set(s.id, i))
  const prevFor = (s: DraftSet) => {
    const i = workingIndex.get(s.id)
    return i === undefined ? undefined : stats?.last[i]
  }

  // PR courant = historique + séries déjà validées plus haut dans cette séance
  const prFlags = new Set<string>()
  if (stats) {
    let run: PrSnapshot = stats.pr
    for (const s of block.sets) {
      if (!s.done || s.warmup) continue
      const v = toValues(s)
      if (beatsPr(run, v)) prFlags.add(s.id)
      run = addToPr(run, v)
    }
  }

  const patch = (id: string, p: Partial<DraftSet>) =>
    onChange({ ...block, sets: block.sets.map((s) => (s.id === id ? { ...s, ...p } : s)) })

  function toggleDone(s: DraftSet) {
    if (s.done) return patch(s.id, { done: false, completedAt: undefined })
    // champs vides → valeurs de la série précédente (ou de la séance passée)
    const prev = prevFor(s)
    const before = block.sets[block.sets.indexOf(s) - 1]
    const fill = (cur: string, fromBefore: string | undefined, fromPrev: number | null | undefined) =>
      cur.trim() !== '' ? cur : fromBefore?.trim() ? fromBefore : fromPrev ? String(fromPrev) : ''
    const filled: DraftSet = {
      ...s,
      reps: showReps ? fill(s.reps, before?.reps, prev?.reps) : '',
      seconds: showSec ? fill(s.seconds, before?.seconds, prev?.durationSeconds) : '',
      weight: fill(s.weight, before?.weight, prev?.addedWeightKg) || '0',
      rpe: s.rpe ?? before?.rpe ?? prev?.rpe ?? null,
    }
    const v = toValues(filled)
    if (!v.reps && !v.durationSeconds) return patch(s.id, filled) // rien à valider : on pré-remplit seulement
    patch(s.id, { ...filled, done: true, completedAt: Date.now() })
    onSetCompleted()
  }

  function addSet() {
    const last = block.sets[block.sets.length - 1]
    onChange({
      ...block,
      sets: [...block.sets, newSet(last ? { weight: last.weight, reps: last.reps, seconds: last.seconds, rpe: last.rpe } : {})],
    })
  }

  const removeSet = (id: string) => onChange({ ...block, sets: block.sets.filter((s) => s.id !== id) })

  const pr = stats?.pr
  const lastWorking = stats?.last ?? []

  return (
    <section className="rounded-2xl border border-line bg-card p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-accent-soft">{exercise.name}</h3>
          <div className="text-[11px] text-muted">{exercise.category}</div>
        </div>
        <button
          onClick={() => confirm(`Retirer « ${exercise.name} » de la séance ?`) && onRemove()}
          aria-label="Retirer l'exercice"
          className="rounded-lg p-1.5 text-muted hover:text-red-400"
        >
          <Trash2 size={17} />
        </button>
      </div>

      {/* Badges Dernière fois / PR */}
      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
        <span className="rounded-lg bg-bg px-2 py-1 text-muted">
          <b className="font-semibold text-ink">Dernière fois</b>{' '}
          {lastWorking.length ? lastWorking.map(fmtSet).join(' / ') : '—'}
        </span>
        <span className="rounded-lg bg-accent/10 px-2 py-1 text-accent-soft">
          <b className="font-semibold">All-Time PR</b>{' '}
          {pr && pr.count > 0 ? prText(pr, showReps, showSec) : '—'}
        </span>
      </div>

      <ImpactBars weights={exercise.impactWeights} className="mt-3 opacity-80" />

      {/* En-têtes */}
      <div className="mt-3 grid items-center gap-1.5 text-center text-[10px] uppercase tracking-wide text-muted" style={{ gridTemplateColumns: cols }}>
        <span>#</span><span className="text-left">Précédent</span><span>Lest kg</span>
        {showReps && <span>Reps</span>}{showSec && <span>Sec</span>}<span>RPE</span><span />
      </div>

      <div className="mt-1 space-y-1">
        {block.sets.map((s, i) => {
          const prev = prevFor(s)
          const num = block.sets.slice(0, i + 1).filter((x) => !x.warmup).length
          return (
            <div key={s.id}>
              <div
                className={clsx('grid items-center gap-1.5 rounded-xl py-0.5', s.done && 'bg-accent/10')}
                style={{ gridTemplateColumns: cols }}
              >
                <button
                  onClick={() => patch(s.id, { warmup: !s.warmup })}
                  onContextMenu={(e) => { e.preventDefault(); removeSet(s.id) }}
                  aria-label="Basculer échauffement"
                  title="Toucher : échauffement · Clic droit : supprimer la série"
                  className={clsx('text-center text-sm font-semibold', s.warmup ? 'text-amber-400' : 'text-muted')}
                >
                  {s.warmup ? 'W' : num}
                </button>
                <span className="truncate text-left text-xs text-muted">{prev && !s.warmup ? fmtPrev(prev) : '—'}</span>
                <Field value={s.weight} placeholder={prev?.addedWeightKg ? String(prev.addedWeightKg) : '0'} done={s.done} onChange={(v) => patch(s.id, { weight: v })} />
                {showReps && <Field value={s.reps} placeholder={prev?.reps ? String(prev.reps) : ''} done={s.done} onChange={(v) => patch(s.id, { reps: v })} />}
                {showSec && <Field value={s.seconds} placeholder={prev?.durationSeconds ? String(prev.durationSeconds) : ''} done={s.done} onChange={(v) => patch(s.id, { seconds: v })} />}
                <select
                  value={s.rpe ?? ''}
                  onChange={(e) => patch(s.id, { rpe: e.target.value === '' ? null : Number(e.target.value) })}
                  aria-label="RPE"
                  className="h-10 w-full rounded-lg border border-line bg-bg px-1 text-center text-sm outline-none focus:border-accent"
                >
                  <option value="">–</option>
                  {RPE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <button
                  onClick={() => toggleDone(s)}
                  aria-label={s.done ? 'Annuler la validation' : 'Valider la série'}
                  aria-pressed={s.done}
                  className={clsx(
                    'flex h-10 items-center justify-center rounded-lg border active:scale-90',
                    s.done ? 'border-accent bg-accent text-white' : 'border-line bg-bg text-muted',
                  )}
                >
                  <Check size={18} />
                </button>
              </div>
              {prFlags.has(s.id) && (
                <div className="pr-pop mt-0.5 flex justify-end pr-1">
                  <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-300">★ NEW PR</span>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="mt-2 flex gap-2">
        <button onClick={addSet} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-bg py-2.5 text-sm font-medium text-muted active:bg-card-2">
          <Plus size={16} /> Ajouter une série
        </button>
        {block.sets.length > 1 && (
          <button
            onClick={() => removeSet(block.sets[block.sets.length - 1].id)}
            className="rounded-xl bg-bg px-3 text-xs text-muted active:bg-card-2"
          >
            Retirer la dernière
          </button>
        )}
      </div>
    </section>
  )
}

function prText(pr: PrSnapshot, reps: boolean, sec: boolean) {
  const parts: string[] = []
  if (sec && pr.maxSeconds) parts.push(`${pr.maxSeconds}s`)
  if (reps && pr.maxReps) parts.push(`${pr.maxReps} reps`)
  if (pr.maxWeight > 0) parts.push(`+${pr.maxWeight}kg`)
  parts.push(`vol. ${Math.round(pr.maxVolume * 10) / 10}`)
  return parts.join(' · ')
}

function Field({ value, placeholder, done, onChange }: { value: string; placeholder: string; done: boolean; onChange: (v: string) => void }) {
  const invalid = value !== '' && parseNum(value) === null
  return (
    <input
      inputMode="decimal"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => e.target.select()}
      className={clsx(
        'h-10 w-full min-w-0 rounded-lg border bg-bg px-1 text-center text-sm tabular-nums outline-none placeholder:text-muted/50 focus:border-accent',
        invalid ? 'border-red-500' : 'border-line',
        done && 'font-semibold',
      )}
    />
  )
}
