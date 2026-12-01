import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import clsx from 'clsx'
import { CATEGORIES, db, type Exercise, type ExerciseCategory } from '../db/database'
import { useLiveQuery } from '../hooks/useLiveQuery'
import ExerciseModal from './ExerciseModal'
import ImpactBars from './ImpactBars'
import { metricLabel, sameWeights } from './exerciseUtils'

type MetricFilter = 'all' | 'reps' | 'seconds'

export default function ExerciseLibrary() {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), [])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ExerciseCategory | 'all'>('all')
  const [metric, setMetric] = useState<MetricFilter>('all')
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (exercises ?? []).filter(
      (e) =>
        (category === 'all' || e.category === category) &&
        // « both » apparaît dans les deux filtres
        (metric === 'all' || e.metricType === 'both' || e.metricType === metric) &&
        (!q || e.name.toLowerCase().includes(q)),
    )
  }, [exercises, query, category, metric])

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Exercices</h1>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-sm font-semibold text-white active:scale-95"
        >
          <Plus size={18} /> Créer
        </button>
      </div>

      <div className="relative mt-4">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un exercice…"
          className="w-full rounded-xl border border-line bg-card py-2.5 pl-10 pr-3 outline-none focus:border-accent"
        />
      </div>

      <Chips
        value={category}
        onChange={setCategory}
        options={[['all', 'Toutes'], ...CATEGORIES.map((c) => [c, c] as [ExerciseCategory, string])]}
      />
      <Chips
        value={metric}
        onChange={setMetric}
        options={[['all', 'Tous types'], ['seconds', 'Isométrie'], ['reps', 'Répétitions']]}
      />

      <p className="mt-3 text-xs text-muted">
        {filtered.length} exercice{filtered.length > 1 ? 's' : ''} · touche un exercice pour calibrer son impact
      </p>

      <ul className="mt-2 space-y-2 pb-6">
        {filtered.map((e) => {
          const modified = !!e.defaultImpactWeights && !sameWeights(e.impactWeights, e.defaultImpactWeights)
          return (
            <li key={e.id}>
              <button
                onClick={() => setEditing(e)}
                className="w-full rounded-2xl border border-line bg-card p-3.5 text-left transition-colors hover:border-accent/60 active:bg-card-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{e.name}</div>
                    <div className="text-xs text-muted">
                      {e.category} · {metricLabel(e.metricType)}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {e.isCustom && <Badge>Perso</Badge>}
                    {modified && <Badge>Calibré</Badge>}
                  </div>
                </div>
                <ImpactBars weights={e.impactWeights} className="mt-3" />
              </button>
            </li>
          )
        })}
        {exercises && filtered.length === 0 && (
          <li className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">Aucun exercice trouvé.</li>
        )}
      </ul>

      {editing && <ExerciseModal exercise={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Badge({ children }: { children: string }) {
  return <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent-soft">{children}</span>
}

function Chips<T extends string>({
  value, onChange, options,
}: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={clsx(
            'shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium',
            v === value ? 'border-accent bg-accent text-white' : 'border-line bg-card text-muted hover:text-ink',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
