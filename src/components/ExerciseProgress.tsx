import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChevronDown } from 'lucide-react'
import clsx from 'clsx'
import type { Exercise, Workout, WorkoutSet } from '../db/database'
import { exerciseRecords, exerciseSessions, filterRange, type RangeKey, type SessionPoint } from '../utils/analytics'
import { fmtSet } from '../lib/workoutStats'
import ExercisePicker from './ExercisePicker'

const RANGES: [RangeKey, string][] = [['1m', '1 mois'], ['3m', '3 mois'], ['1y', '1 an'], ['all', 'Tout']]
type Mode = 'best' | 'weight' | 'score'

const fmtDate = (t: number, withYear = false) =>
  new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(withYear ? { year: '2-digit' } : {}) })
const r1 = (n: number) => String(Math.round(n * 10) / 10)

export default function ExerciseProgress({
  exercises, sets, workouts,
}: { exercises: Exercise[]; sets: WorkoutSet[]; workouts: Workout[] }) {
  // Exercice par défaut : le dernier entraîné
  const lastTrained = useMemo(() => {
    const dateOf = new Map(workouts.map((w) => [w.id, w.date]))
    let best: WorkoutSet | undefined
    for (const s of sets) if (!s.isWarmup && (!best || (dateOf.get(s.workoutId) ?? 0) > (dateOf.get(best.workoutId) ?? 0))) best = s
    return best?.exerciseId
  }, [sets, workouts])

  const [pickedId, setPickedId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [range, setRange] = useState<RangeKey>('3m')
  const [mode, setMode] = useState<Mode>('best')

  const exercise = exercises.find((e) => e.id === (pickedId ?? lastTrained)) ?? exercises[0]
  const sessions = useMemo(() => (exercise ? exerciseSessions(exercise, sets, workouts) : []), [exercise, sets, workouts])
  const records = useMemo(() => (exercise ? exerciseRecords(exercise, sets, workouts) : null), [exercise, sets, workouts])
  const visible = useMemo(() => filterRange(sessions, range), [sessions, range])

  if (!exercise || !records) return <p className="mt-6 text-muted">Aucun exercice.</p>

  const unit = exercise.metricType === 'seconds' ? 's' : exercise.metricType === 'reps' ? ' reps' : ''
  const hasWeight = sessions.some((s) => s.maxWeight > 0)
  const activeMode: Mode = mode === 'weight' && !hasWeight ? 'best' : mode
  const modeKeys: Record<Mode, [keyof SessionPoint, keyof SessionPoint, string]> = {
    best: ['best', 'runningBest', exercise.metricType === 'seconds' ? 'Max hold (s)' : 'Max reps'],
    weight: ['maxWeight', 'runningMaxWeight', 'Lest max (kg)'],
    score: ['score', 'runningScore', 'Score estimé'],
  }
  const [sessKey, runKey, modeLabel] = modeKeys[activeMode]
  const withYear = range === 'all' || range === '1y'

  const axis = { stroke: '#8b8b97', fontSize: 10 }
  const tip = { contentStyle: { background: '#121216', border: '1px solid #26262e', borderRadius: 12, fontSize: 12 } }

  return (
    <div className="space-y-4 pb-8">
      <button onClick={() => setPicking(true)} className="flex w-full items-center justify-between rounded-2xl border border-line bg-card px-4 py-3 text-left active:bg-card-2">
        <div>
          <div className="text-[11px] text-muted">Exercice</div>
          <div className="font-semibold text-accent-soft">{exercise.name}</div>
        </div>
        <ChevronDown size={18} className="text-muted" />
      </button>

      <div className="flex gap-2">
        {RANGES.map(([k, label]) => (
          <button key={k} onClick={() => setRange(k)} className={clsx('flex-1 rounded-full border py-1.5 text-xs font-medium', k === range ? 'border-accent bg-accent text-white' : 'border-line bg-card text-muted')}>
            {label}
          </button>
        ))}
      </div>

      {sessions.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">Aucune donnée pour cet exercice.</p>
      ) : (
        <>
          <section className="rounded-2xl border border-line bg-card p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Évolution du record</h3>
              <div className="flex gap-1">
                {([['best', exercise.metricType === 'seconds' ? 'Hold' : 'Reps'], ['weight', 'Lest'], ['score', 'Score']] as [Mode, string][])
                  .filter(([m]) => m !== 'weight' || hasWeight)
                  .map(([m, label]) => (
                    <button key={m} onClick={() => setMode(m)} className={clsx('rounded-lg px-2.5 py-1 text-xs', m === activeMode ? 'bg-accent/20 text-accent-soft' : 'text-muted')}>{label}</button>
                  ))}
              </div>
            </div>
            {visible.length === 0 ? <p className="py-10 text-center text-sm text-muted">Aucune séance sur cette période.</p> : (
              <div className="mt-2 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={visible} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid stroke="#26262e" strokeDasharray="3 3" />
                    <XAxis dataKey="date" type="number" domain={['dataMin', 'dataMax']} scale="time" tickFormatter={(t: number) => fmtDate(t, withYear)} {...axis} />
                    <YAxis {...axis} domain={[0, 'auto']} />
                    <Tooltip {...tip} labelFormatter={(t) => fmtDate(Number(t), true)} formatter={(v, n) => [r1(Number(v)), String(n)]} />
                    <Line type="stepAfter" dataKey={runKey as string} name="Record" stroke="#a78bfa" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey={sessKey as string} name={`Séance · ${modeLabel}`} stroke="#8b8b97" strokeWidth={1} dot={{ r: 3, fill: '#8b8b97' }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            {activeMode === 'score' && <p className="mt-1 text-[11px] text-muted">Score = capacité maximale estimée à RPE 10 (reps + répétitions en réserve, ou secondes ×(1 + 0,1 × (10 − RPE))), × (1 + lest/70).</p>}
          </section>

          <section className="rounded-2xl border border-line bg-card p-3.5">
            <h3 className="text-sm font-semibold">Volume par séance <span className="font-normal text-muted">({exercise.metricType === 'seconds' ? 'secondes' : 'reps'}, × kg si lest)</span></h3>
            {visible.length === 0 ? <p className="py-10 text-center text-sm text-muted">Aucune séance sur cette période.</p> : (
              <div className="mt-2 h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={visible.map((p) => ({ ...p, label: fmtDate(p.date, withYear) }))} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid stroke="#26262e" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" {...axis} />
                    <YAxis {...axis} />
                    <Tooltip {...tip} cursor={{ fill: '#ffffff10' }} formatter={(v) => [r1(Number(v)), 'Volume']} />
                    <Bar dataKey="volume" fill="#8b5cf6" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-card p-3.5">
            <h3 className="text-sm font-semibold">Records personnels</h3>
            <dl className="mt-2 divide-y divide-line text-sm">
              {records.maxHold && <Rec label="Max Hold" value={`${r1(records.maxHold.value)} s`} date={records.maxHold.date} />}
              {records.maxReps && <Rec label="Max Reps" value={`${records.maxReps.value} reps`} date={records.maxReps.date} />}
              {records.maxWeight && <Rec label="Lest max" value={`+${r1(records.maxWeight.value)} kg`} date={records.maxWeight.date} />}
              {records.bestEstimated && (
                <Rec label="Meilleure série estimée" value={`${r1(records.bestEstimated.score)}${unit.trim() === 's' ? ' s éq.' : ' éq.'}`}
                  sub={fmtSet({ reps: records.bestEstimated.set.reps, durationSeconds: records.bestEstimated.set.durationSeconds, addedWeightKg: records.bestEstimated.set.addedWeightKg, rpe: records.bestEstimated.set.rpe })}
                  date={records.bestEstimated.date} />
              )}
              {records.bestVolume && <Rec label="Meilleur volume (séance)" value={r1(records.bestVolume.value)} date={records.bestVolume.date} />}
            </dl>
          </section>
        </>
      )}

      {picking && <ExercisePicker title="Choisir un exercice" onPick={(e) => { setPickedId(e.id); setPicking(false) }} onClose={() => setPicking(false)} />}
    </div>
  )
}

function Rec({ label, value, date, sub }: { label: string; value: string; date: number; sub?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <dt>{label}</dt>
        {sub && <div className="truncate text-[11px] text-muted">{sub}</div>}
      </div>
      <dd className="shrink-0 text-right">
        <div className="font-semibold tabular-nums text-accent-soft">{value}</div>
        <div className="text-[11px] text-muted">{fmtDate(date, true)}</div>
      </dd>
    </div>
  )
}
