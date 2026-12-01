import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { CATEGORIES, db, type Exercise, type ExerciseCategory } from '../db/database'
import { useLiveQuery } from '../hooks/useLiveQuery'
import Chips from './Chips'
import { metricLabel } from './exerciseUtils'

export default function ExercisePicker({
  onPick, onClose, title = 'Ajouter un exercice',
}: { onPick: (e: Exercise) => void; onClose: () => void; title?: string }) {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), [])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ExerciseCategory | 'all'>('all')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (exercises ?? []).filter(
      (e) => (category === 'all' || e.category === category) && (!q || e.name.toLowerCase().includes(q)),
    )
  }, [exercises, query, category])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88dvh] w-full flex-col rounded-t-3xl border border-line bg-card px-4 pt-4 md:h-[80dvh] md:max-w-md md:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Fermer" className="rounded-full p-1.5 text-muted hover:text-ink"><X size={20} /></button>
        </div>
        <div className="relative mt-3">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher…"
            className="w-full rounded-xl border border-line bg-bg py-2.5 pl-10 pr-3 outline-none focus:border-accent"
          />
        </div>
        <Chips
          value={category}
          onChange={setCategory}
          options={[['all', 'Toutes'], ...CATEGORIES.map((c) => [c, c] as [ExerciseCategory, string])]}
        />
        <ul className="mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
          {filtered.map((e) => (
            <li key={e.id}>
              <button
                onClick={() => onPick(e)}
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-3 text-left active:bg-card-2"
              >
                <div className="font-medium">{e.name}</div>
                <div className="text-xs text-muted">{e.category} · {metricLabel(e.metricType)}</div>
              </button>
            </li>
          ))}
          {exercises && filtered.length === 0 && <li className="p-6 text-center text-muted">Aucun résultat.</li>}
        </ul>
      </div>
    </div>
  )
}
