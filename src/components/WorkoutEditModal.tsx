import { useMemo, useState } from 'react'
import { Trash2, X } from 'lucide-react'
import { db, type Exercise, type Workout, type WorkoutSet } from '../db/database'
import { parseNum } from '../lib/draft'

interface EditSet { id: string; exerciseId: string; setOrder: number; reps: string; seconds: string; weight: string; rpe: number | null; warmup: boolean }

const RPE_OPTIONS = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]
const pad = (n: number) => String(n).padStart(2, '0')
const toLocalInput = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Modification d'une séance passée : nom, date, notes, ressenti, séries (valeurs, échauffement, suppression) ; suppression de la séance. */
export default function WorkoutEditModal({
  workout, sets, exercises, onClose,
}: { workout: Workout; sets: WorkoutSet[]; exercises: Exercise[]; onClose: () => void }) {
  const exName = useMemo(() => new Map(exercises.map((e) => [e.id, e.name])), [exercises])
  const [name, setName] = useState(workout.name)
  const [dateStr, setDateStr] = useState(toLocalInput(workout.date))
  const [notes, setNotes] = useState(workout.notes)
  const [fb, setFb] = useState(workout.postWorkoutFeedback)
  const [rows, setRows] = useState<EditSet[]>(() =>
    [...sets].sort((a, b) => a.setOrder - b.setOrder).map((s) => ({
      id: s.id, exerciseId: s.exerciseId, setOrder: s.setOrder,
      reps: s.reps?.toString() ?? '', seconds: s.durationSeconds?.toString() ?? '', weight: s.addedWeightKg ? String(s.addedWeightKg) : '',
      rpe: s.rpe, warmup: s.isWarmup,
    })))
  const [error, setError] = useState('')

  const patch = (id: string, p: Partial<EditSet>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const groups = useMemo(() => {
    const m = new Map<string, EditSet[]>()
    rows.forEach((r) => m.set(r.exerciseId, [...(m.get(r.exerciseId) ?? []), r]))
    return [...m.entries()]
  }, [rows])

  async function save() {
    const date = new Date(dateStr).getTime()
    if (!Number.isFinite(date)) return setError('Date invalide.')
    for (const r of rows) {
      const reps = parseNum(r.reps), sec = parseNum(r.seconds)
      if ((r.reps && reps === null) || (r.seconds && sec === null) || (r.weight && parseNum(r.weight) === null))
        return setError('Une valeur numérique est invalide.')
      if (!(reps && reps > 0) && !(sec && sec > 0)) return setError(`Une série de « ${exName.get(r.exerciseId) ?? '?'} » n'a ni reps ni durée (supprime-la).`)
    }
    const delta = date - workout.date // décale les séries pour garder la cohérence du moteur SRA
    const keep = new Map(rows.map((r) => [r.id, r]))
    await db.transaction('rw', db.workouts, db.workoutSets, async () => {
      const removed = sets.filter((s) => !keep.has(s.id)).map((s) => s.id)
      if (removed.length) await db.workoutSets.bulkDelete(removed)
      await db.workoutSets.bulkPut(sets.filter((s) => keep.has(s.id)).map((s) => {
        const r = keep.get(s.id)!
        return {
          ...s,
          reps: parseNum(r.reps) || null, durationSeconds: parseNum(r.seconds) || null,
          addedWeightKg: parseNum(r.weight) ?? 0, rpe: r.rpe, isWarmup: r.warmup,
          completedAt: s.completedAt + delta, syncStatus: 'pending' as const,
        }
      }))
      await db.workouts.put({ ...workout, name: name.trim() || workout.name, date, notes: notes.trim(), postWorkoutFeedback: fb, syncStatus: 'pending' })
    })
    onClose()
  }

  async function remove() {
    if (!confirm(`Supprimer définitivement « ${workout.name} » et ses ${sets.length} séries ?`)) return
    await db.transaction('rw', db.workouts, db.workoutSets, async () => {
      await db.workoutSets.where('workoutId').equals(workout.id).delete()
      await db.workouts.delete(workout.id)
    })
    onClose()
  }

  const input = 'h-9 w-full min-w-0 rounded-lg border border-line bg-bg px-1 text-center text-sm outline-none focus:border-accent'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        className="max-h-[94dvh] w-full overflow-y-auto rounded-t-3xl border border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:max-w-lg md:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Modifier la séance</h2>
          <button onClick={onClose} aria-label="Fermer" className="rounded-full p-1.5 text-muted hover:text-ink"><X size={20} /></button>
        </div>

        <div className="mt-3 space-y-2">
          <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Nom" className="w-full rounded-xl border border-line bg-bg px-3 py-2.5 outline-none focus:border-accent" />
          <input type="datetime-local" value={dateStr} onChange={(e) => setDateStr(e.target.value)} aria-label="Date" className="w-full rounded-xl border border-line bg-bg px-3 py-2.5 outline-none focus:border-accent" />
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Notes" className="w-full resize-none rounded-xl border border-line bg-bg px-3 py-2.5 text-sm outline-none focus:border-accent" />
        </div>

        {fb && (
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] text-muted">
            {([['nervousFeeling', 'Nerveux (10=frais)'], ['muscularSoreness', 'Muscles (10=fatigué)'], ['tendonSensitivity', 'Tendons (10=sensible)']] as const).map(([k, label]) => (
              <label key={k}>
                {label}
                <input type="number" min={1} max={10} value={fb[k]} onChange={(e) => setFb({ ...fb, [k]: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} className={input + ' mt-1'} />
              </label>
            ))}
          </div>
        )}

        <div className="mt-4 space-y-3">
          {groups.map(([exId, list]) => (
            <div key={exId}>
              <div className="text-sm font-semibold text-accent-soft">{exName.get(exId) ?? 'Exercice supprimé'}</div>
              <div className="mt-1 grid grid-cols-[1.4rem_1fr_1fr_1fr_3.6rem_2rem_2rem] items-center gap-1 text-center text-[10px] uppercase text-muted">
                <span>#</span><span>Lest</span><span>Reps</span><span>Sec</span><span>RPE</span><span>W</span><span />
              </div>
              {list.map((r, i) => (
                <div key={r.id} className="mt-1 grid grid-cols-[1.4rem_1fr_1fr_1fr_3.6rem_2rem_2rem] items-center gap-1">
                  <span className="text-center text-xs text-muted">{i + 1}</span>
                  <input inputMode="decimal" className={input} value={r.weight} placeholder="0" onChange={(e) => patch(r.id, { weight: e.target.value })} />
                  <input inputMode="decimal" className={input} value={r.reps} onChange={(e) => patch(r.id, { reps: e.target.value })} />
                  <input inputMode="decimal" className={input} value={r.seconds} onChange={(e) => patch(r.id, { seconds: e.target.value })} />
                  <select className={input} value={r.rpe ?? ''} onChange={(e) => patch(r.id, { rpe: e.target.value === '' ? null : Number(e.target.value) })}>
                    <option value="">–</option>{RPE_OPTIONS.map((o) => <option key={o}>{o}</option>)}
                  </select>
                  <input type="checkbox" checked={r.warmup} onChange={(e) => patch(r.id, { warmup: e.target.checked })} aria-label="Échauffement" className="mx-auto h-4 w-4" />
                  <button onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))} aria-label="Supprimer la série" className="text-muted hover:text-red-400"><Trash2 size={16} className="mx-auto" /></button>
                </div>
              ))}
            </div>
          ))}
          {rows.length === 0 && <p className="text-sm text-muted">Aucune série.</p>}
        </div>

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button onClick={() => void remove()} className="flex items-center gap-1.5 rounded-xl border border-red-500/40 px-3 py-2.5 text-sm text-red-400"><Trash2 size={16} /> Supprimer</button>
          <button onClick={() => void save()} className="ml-auto rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white active:scale-95">Enregistrer</button>
        </div>
      </div>
    </div>
  )
}
