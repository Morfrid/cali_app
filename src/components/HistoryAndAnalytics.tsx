import { useMemo, useState } from 'react'
import { Clock, Settings, Star } from 'lucide-react'
import clsx from 'clsx'
import { db, type WorkoutSet } from '../db/database'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { summarizeWorkouts, type WorkoutSummary } from '../utils/analytics'
import ExerciseProgress from './ExerciseProgress'
import SettingsModal from './SettingsModal'
import WorkoutEditModal from './WorkoutEditModal'

type Tab = 'sessions' | 'progress'

const fmtDuration = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60)
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`
}

export default function HistoryAndAnalytics() {
  const data = useLiveQuery(async () => {
    const [workouts, sets, exercises] = await Promise.all([db.workouts.toArray(), db.workoutSets.toArray(), db.exercises.orderBy('name').toArray()])
    return { workouts, sets, exercises }
  }, [])
  const [tab, setTab] = useState<Tab>('sessions')
  const [editing, setEditing] = useState<string | null>(null)
  const [settings, setSettings] = useState(false)

  const summaries = useMemo(() => (data ? summarizeWorkouts(data.workouts, data.sets, data.exercises) : []), [data])
  const setsByWorkout = useMemo(() => {
    const m = new Map<string, WorkoutSet[]>()
    data?.sets.forEach((s) => m.set(s.workoutId, [...(m.get(s.workoutId) ?? []), s]))
    return m
  }, [data])

  if (!data) return <div className="pt-8 text-muted">Chargement…</div>
  const editedSummary = summaries.find((s) => s.workout.id === editing)

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Historique</h1>
        <button onClick={() => setSettings(true)} aria-label="Paramètres et sauvegarde" className="rounded-xl border border-line p-2.5 text-muted hover:text-ink"><Settings size={18} /></button>
      </div>

      <div className="mt-4 grid grid-cols-2 rounded-xl bg-card p-1">
        {([['sessions', 'Séances'], ['progress', 'Progression par exercice']] as [Tab, string][]).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={clsx('rounded-lg py-2 text-sm font-medium', k === tab ? 'bg-accent text-white' : 'text-muted')}>{label}</button>
        ))}
      </div>

      <div className="mt-4">
        {tab === 'sessions' ? (
          <ul className="space-y-2 pb-6">
            {summaries.map((s) => <SessionCard key={s.workout.id} s={s} onOpen={() => setEditing(s.workout.id)} />)}
            {summaries.length === 0 && (
              <li className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
                Aucune séance enregistrée. Termine ta première séance dans l'onglet « Séance ».
              </li>
            )}
          </ul>
        ) : (
          <ExerciseProgress exercises={data.exercises} sets={data.sets} workouts={data.workouts} />
        )}
      </div>

      {editedSummary && (
        <WorkoutEditModal
          key={editedSummary.workout.id}
          workout={editedSummary.workout}
          sets={setsByWorkout.get(editedSummary.workout.id) ?? []}
          exercises={data.exercises}
          onClose={() => setEditing(null)}
        />
      )}
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </div>
  )
}

function SessionCard({ s, onOpen }: { s: WorkoutSummary; onOpen: () => void }) {
  const w = s.workout
  const volume = [s.workingSets && `${s.workingSets} séries`, s.totalReps && `${s.totalReps} reps`, s.totalSeconds && `${Math.round(s.totalSeconds)} s sous tension`].filter(Boolean).join(' · ')
  return (
    <li>
      <button onClick={onOpen} className="w-full rounded-2xl border border-line bg-card p-3.5 text-left transition-colors hover:border-accent/60 active:bg-card-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate font-semibold">{w.name}</div>
            <div className="text-xs text-muted">
              {new Date(w.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </div>
          </div>
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted"><Clock size={13} />{fmtDuration(w.durationSeconds)}</span>
        </div>
        <div className="mt-1.5 text-xs text-muted">{volume || 'Aucune série'}</div>
        <div className="mt-1 truncate text-xs text-muted">{s.exerciseNames.join(', ')}</div>
        {s.prs.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {s.prs.map((p) => (
              <span key={p.exerciseId} title={p.kinds.join(', ')} className="flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                <Star size={10} fill="currentColor" /> PR · {p.name} <span className="font-medium opacity-75">({p.kinds.join(', ')})</span>
              </span>
            ))}
          </div>
        )}
      </button>
    </li>
  )
}
