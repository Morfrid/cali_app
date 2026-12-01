import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight, Plus, Timer, X } from 'lucide-react'
import clsx from 'clsx'
import { db, type Exercise, type PostWorkoutFeedback } from '../db/database'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  defaultWorkoutName, loadDraft, loadRestSettings, newSet, saveDraft, saveRestSettings, toValues, uid,
  type DraftExercise, type RestSettings, type WorkoutDraft,
} from '../lib/draft'
import { requestWakeLock, unlockAudio } from '../lib/feedback'
import { calibrateAfterWorkout } from '../utils/sraStore'
import ExerciseBlock from './ExerciseBlock'
import ExercisePicker from './ExercisePicker'
import FinishModal from './FinishModal'
import RestTimer from './RestTimer'

const fmtClock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + `:${String(sec).padStart(2, '0')}`
}

export default function WorkoutTracker() {
  const [draft, setDraft] = useState<WorkoutDraft | null>(loadDraft)
  useEffect(() => saveDraft(draft), [draft])

  return draft
    ? <ActiveWorkout draft={draft} setDraft={setDraft} />
    : <StartScreen onStart={setDraft} />
}

/* ------------------------------------------------------------------ Écran de démarrage */

function StartScreen({ onStart }: { onStart: (d: WorkoutDraft) => void }) {
  const templates = useLiveQuery(async () => {
    const recent = await db.workouts.orderBy('date').reverse().limit(10).toArray()
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e.name]))
    return Promise.all(recent.map(async (w) => {
      const sets = await db.workoutSets.where('workoutId').equals(w.id).sortBy('setOrder')
      const names = [...new Set(sets.map((s) => exercises.get(s.exerciseId) ?? '?'))]
      return { workout: w, sets, names }
    }))
  }, [])

  function blank(name = defaultWorkoutName(), exercises: DraftExercise[] = []): WorkoutDraft {
    unlockAudio()
    return { id: uid(), name, startedAt: Date.now(), exercises }
  }

  function fromTemplate(t: NonNullable<typeof templates>[number]) {
    const blocks: DraftExercise[] = []
    for (const s of t.sets) {
      let b = blocks.find((x) => x.exerciseId === s.exerciseId)
      if (!b) { b = { id: uid(), exerciseId: s.exerciseId, sets: [] }; blocks.push(b) }
      b.sets.push(newSet({ warmup: s.isWarmup }))
    }
    onStart(blank(t.workout.name, blocks))
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Séance</h1>
      <button
        onClick={() => onStart(blank())}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-4 text-lg font-semibold text-white active:scale-[0.98]"
      >
        <Plus size={22} /> Démarrer une séance vide
      </button>

      <h2 className="mt-8 text-sm font-semibold text-muted">Depuis une séance précédente</h2>
      <ul className="mt-2 space-y-2 pb-6">
        {templates?.map((t) => (
          <li key={t.workout.id}>
            <button
              onClick={() => fromTemplate(t)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-card p-3.5 text-left active:bg-card-2"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold">{t.workout.name}</div>
                <div className="text-xs text-muted">
                  {new Date(t.workout.date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · {t.sets.length} séries
                </div>
                <div className="mt-1 truncate text-xs text-muted">{t.names.join(', ')}</div>
              </div>
              <ChevronRight size={18} className="shrink-0 text-muted" />
            </button>
          </li>
        ))}
        {templates && templates.length === 0 && (
          <li className="rounded-2xl border border-dashed border-line p-5 text-center text-sm text-muted">
            Aucune séance enregistrée pour l'instant.
          </li>
        )}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------------ Séance en cours */

function ActiveWorkout({ draft, setDraft }: { draft: WorkoutDraft; setDraft: (d: WorkoutDraft | null) => void }) {
  const exerciseList = useLiveQuery(() => db.exercises.toArray(), [])
  const byId = useMemo(() => new Map((exerciseList ?? []).map((e) => [e.id, e])), [exerciseList])

  const [now, setNow] = useState(Date.now())
  const [picking, setPicking] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [showRest, setShowRest] = useState(false)
  const [rest, setRest] = useState<RestSettings>(loadRestSettings)
  const [restEnd, setRestEnd] = useState<number | null>(null)
  const [restTotal, setRestTotal] = useState(0)

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => {
    let lock: { release: () => void } | undefined
    let cancelled = false
    void requestWakeLock().then((l) => { if (cancelled) l.release(); else lock = l })
    return () => { cancelled = true; lock?.release() }
  }, [])

  const updateRest = (r: RestSettings) => { setRest(r); saveRestSettings(r) }
  const startRest = (seconds = rest.seconds) => { unlockAudio(); setRestTotal(seconds); setRestEnd(Date.now() + seconds * 1000) }
  const stopRest = useCallback(() => setRestEnd(null), [])
  const adjustRest = (d: number) => {
    setRestEnd((e) => (e === null ? e : Math.max(Date.now() + 1000, e + d * 1000)))
    setRestTotal((t) => Math.max(15, t + d))
  }

  const patchBlock = (b: DraftExercise) =>
    setDraft({ ...draft, exercises: draft.exercises.map((x) => (x.id === b.id ? b : x)) })

  function addExercise(e: Exercise) {
    unlockAudio()
    setDraft({ ...draft, exercises: [...draft.exercises, { id: uid(), exerciseId: e.id, sets: [newSet()] }] })
    setPicking(false)
  }

  const doneCount = draft.exercises.reduce((n, b) => n + b.sets.filter((s) => s.done).length, 0)
  const elapsed = Math.max(0, Math.floor((now - draft.startedAt) / 1000))

  function tryFinish() {
    if (doneCount > 0) return setFinishing(true)
    if (confirm('Aucune série validée. Abandonner cette séance ?')) discard()
  }
  function discard() { setRestEnd(null); setDraft(null) }

  async function save(feedback: PostWorkoutFeedback, notes: string) {
    let order = 0
    const sets = draft.exercises.flatMap((b) =>
      b.sets.filter((s) => s.done).map((s) => {
        const v = toValues(s)
        return {
          id: uid(), workoutId: draft.id, exerciseId: b.exerciseId, setOrder: ++order,
          reps: v.reps, durationSeconds: v.durationSeconds, addedWeightKg: v.addedWeightKg,
          rpe: v.rpe, isWarmup: s.warmup, completedAt: s.completedAt ?? Date.now(), syncStatus: 'pending' as const, updatedAt: Date.now(),
        }
      }),
    )
    await db.transaction('rw', db.workouts, db.workoutSets, async () => {
      await db.workouts.add({
        id: draft.id, date: draft.startedAt, name: draft.name.trim() || defaultWorkoutName(),
        durationSeconds: elapsed, notes, postWorkoutFeedback: feedback, syncStatus: 'pending', updatedAt: Date.now(),
      })
      await db.workoutSets.bulkAdd(sets)
    })
    // Auto-calibration SRA ; une erreur ici ne doit pas faire perdre la séance déjà sauvegardée.
    await calibrateAfterWorkout(draft.id).catch((e) => console.error('Calibration SRA échouée', e))
    discard()
  }

  return (
    <div className="pb-28">
      {/* En-tête : chrono global discret */}
      <header className="sticky top-0 z-20 -mx-4 flex items-center gap-2 border-b border-line bg-bg/95 px-4 py-2.5 backdrop-blur md:-mx-8 md:px-8">
        <div className="min-w-0 flex-1">
          <input
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            aria-label="Nom de la séance"
            className="w-full truncate bg-transparent font-semibold outline-none"
          />
          <div className="text-xs tabular-nums text-muted">{fmtClock(elapsed)} · {doneCount} série{doneCount > 1 ? 's' : ''}</div>
        </div>
        <button
          onClick={() => setShowRest((v) => !v)}
          aria-label="Réglages du repos"
          className={clsx('flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs', showRest ? 'border-accent text-accent-soft' : 'border-line text-muted')}
        >
          <Timer size={16} /> {fmtClock(rest.seconds)}
        </button>
        <button onClick={tryFinish} className="rounded-xl bg-accent px-3.5 py-2 text-sm font-semibold text-white active:scale-95">Terminer</button>
      </header>

      {showRest && (
        <div className="mt-3 rounded-2xl border border-line bg-card p-4">
          <div className="flex items-baseline justify-between text-sm">
            <span>Temps de repos</span>
            <span className="font-semibold tabular-nums text-accent-soft">{fmtClock(rest.seconds)}</span>
          </div>
          <input
            type="range" min={30} max={300} step={15} value={rest.seconds}
            onChange={(e) => updateRest({ ...rest, seconds: Number(e.target.value) })}
            className="mt-2 w-full" aria-label="Durée du repos"
          />
          <label className="mt-3 flex items-center justify-between text-sm">
            Lancer automatiquement après chaque série
            <input type="checkbox" checked={rest.auto} onChange={(e) => updateRest({ ...rest, auto: e.target.checked })} className="h-5 w-5" />
          </label>
          <button onClick={() => startRest()} className="mt-3 w-full rounded-xl border border-line py-2 text-sm text-muted active:bg-card-2">
            Lancer le repos maintenant
          </button>
        </div>
      )}

      <div className="mt-3 space-y-3">
        {draft.exercises.map((b) => {
          const ex = byId.get(b.exerciseId)
          if (!ex) return exerciseList ? <MissingExercise key={b.id} onRemove={() => setDraft({ ...draft, exercises: draft.exercises.filter((x) => x.id !== b.id) })} /> : null
          return (
            <ExerciseBlock
              key={b.id}
              exercise={ex}
              block={b}
              onChange={patchBlock}
              onRemove={() => setDraft({ ...draft, exercises: draft.exercises.filter((x) => x.id !== b.id) })}
              onSetCompleted={() => { unlockAudio(); if (rest.auto) startRest() }}
            />
          )
        })}
      </div>

      <button
        onClick={() => setPicking(true)}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-accent/60 py-3.5 font-medium text-accent-soft active:bg-accent/10"
      >
        <Plus size={18} /> Ajouter un exercice
      </button>
      <button onClick={() => confirm('Annuler la séance en cours ? Tout sera perdu.') && discard()} className="mx-auto mt-4 flex items-center gap-1 text-xs text-muted hover:text-red-400">
        <X size={14} /> Annuler la séance
      </button>

      {restEnd !== null && <RestTimer endsAt={restEnd} total={restTotal} onAdjust={adjustRest} onStop={stopRest} />}
      {picking && <ExercisePicker onPick={addExercise} onClose={() => setPicking(false)} />}
      {finishing && (
        <FinishModal
          summary={`${fmtClock(elapsed)} · ${doneCount} série${doneCount > 1 ? 's' : ''}`}
          onConfirm={save}
          onClose={() => setFinishing(false)}
        />
      )}
    </div>
  )
}

function MissingExercise({ onRemove }: { onRemove: () => void }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-red-500/40 bg-card p-3.5 text-sm">
      <span className="text-red-400">Exercice introuvable (supprimé ?)</span>
      <button onClick={onRemove} className="text-muted underline">Retirer</button>
    </div>
  )
}
