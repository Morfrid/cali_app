import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { RotateCcw } from 'lucide-react'
import clsx from 'clsx'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  analyzeAll, DEFAULT_TAUS, formatHours, readinessStatus, recommend, simulate, SRA_SYSTEMS, STATUS_LABELS, SYSTEM_LABELS,
  type ReadinessStatus, type SraSystem, type SystemAnalysis, type Tone,
} from '../utils/sraEngine'
import { loadImpulses, loadTaus, resetCalibration } from '../utils/sraStore'

const DAY = 86_400_000
const STATUS_COLOR: Record<ReadinessStatus, string> = {
  fatigue: '#f87171',
  partial: '#fbbf24',
  recovered: '#2dd4bf',
  peak: '#4ade80',
  high: '#4ade80',
}
const LINE_COLOR: Record<SraSystem, string> = { nervous: '#38bdf8', muscular: '#f472b6', tendinous: '#fbbf24' }
const TONE_STYLE: Record<Tone, string> = {
  rest: 'border-red-400/40 bg-red-400/10',
  caution: 'border-amber-400/40 bg-amber-400/10',
  good: 'border-teal-400/40 bg-teal-400/10',
  peak: 'border-green-400/50 bg-green-400/10',
}

export default function SraDashboard() {
  const data = useLiveQuery(async () => ({ impulses: await loadImpulses(), taus: await loadTaus() }), [])
  const [now, setNow] = useState(Date.now())
  const [hidden, setHidden] = useState<Partial<Record<SraSystem, boolean>>>({})
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t) }, [])

  const model = useMemo(() => {
    if (!data) return null
    const { impulses, taus } = data
    const analysis = analyzeAll(impulses, taus, now)
    const curve = simulate(impulses, taus, now - 7 * DAY, now + 7 * DAY, 3)
    return { analysis, curve, taus, empty: impulses.length === 0, rec: recommend(analysis) }
  }, [data, now])

  if (!model) return <div className="pt-8 text-muted">Chargement…</div>
  const { analysis, curve, taus, empty, rec } = model

  return (
    <div className="pb-8">
      <h1 className="text-2xl font-bold">SRA & Récup</h1>

      {empty && (
        <p className="mt-4 rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
          Aucune série enregistrée sur les 60 derniers jours : tout est à 100 %. Termine une séance pour alimenter le modèle.
        </p>
      )}

      <div className={clsx('mt-4 rounded-2xl border p-4', TONE_STYLE[rec.tone])}>
        <div className="text-xs font-semibold uppercase tracking-wide text-muted">{rec.title}</div>
        <p className="mt-1 text-sm leading-relaxed">{rec.text}</p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {SRA_SYSTEMS.map((k) => <Gauge key={k} a={analysis[k]} />)}
      </div>

      <section className="mt-4 rounded-2xl border border-line bg-card p-3.5">
        <h2 className="text-sm font-semibold">Courbes SRA · 7 jours passés / 7 jours projetés</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {SRA_SYSTEMS.map((k) => (
            <button
              key={k}
              onClick={() => setHidden((h) => ({ ...h, [k]: !h[k] }))}
              aria-pressed={!hidden[k]}
              className={clsx('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs', hidden[k] ? 'border-line text-muted/50' : 'border-line text-ink')}
            >
              <i className="h-2 w-2 rounded-full" style={{ background: hidden[k] ? '#52525b' : LINE_COLOR[k] }} />
              {SYSTEM_LABELS[k]}
            </button>
          ))}
        </div>
        <div className="mt-2 h-72 w-full">
          <Chart curve={curve} now={now} hidden={hidden} />
        </div>
        <p className="mt-1 text-[11px] text-muted">
          Zone verte = fenêtre de pic (100–110 %). La projection suppose aucune nouvelle séance.
        </p>
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-card p-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Constantes de récupération (τ)</h2>
          <button
            onClick={() => confirm('Remettre les constantes par défaut (60 / 48 / 96 h) ?') && void resetCalibration()}
            className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-muted hover:text-ink"
          >
            <RotateCcw size={13} /> Réinitialiser
          </button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
          {SRA_SYSTEMS.map((k) => {
            const d = taus[k] - DEFAULT_TAUS[k]
            return (
              <div key={k} className="rounded-xl bg-bg p-2">
                <div className="text-muted">{SYSTEM_LABELS[k].split(' ')[0]}</div>
                <div className="text-base font-semibold tabular-nums">{Math.round(taus[k] * 10) / 10} h</div>
                <div className="text-[10px] text-muted">{d === 0 ? 'défaut' : `${d > 0 ? '+' : ''}${Math.round(d * 10) / 10} h vs défaut`}</div>
              </div>
            )
          })}
        </div>
        <p className="mt-2 text-[11px] text-muted">
          Ajustées automatiquement (apprentissage 0,15) à chaque calibration post-séance : ressenti plus fatigué que prévu → récupération plus lente.
        </p>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ Jauge */

function subtitle(a: SystemAnalysis): string[] {
  const lines: string[] = []
  if (a.readiness < 99.5) {
    lines.push(a.hoursTo100 === null ? 'Retour à 100 % : > 21 j' : `Retour à 100 % dans ~${formatHours(a.hoursTo100)}`)
    if (a.peak) lines.push(`Pic dans ~${formatHours(a.peak.hours)} (${Math.round(a.peak.value)} %)`)
  } else if (a.peak) {
    lines.push(`Pic de surcompensation dans ~${formatHours(a.peak.hours)} (${Math.round(a.peak.value)} %)`)
  } else {
    lines.push(a.readiness > 100.5 ? 'Surcompensation en cours (déclin)' : 'Prêt')
  }
  return lines
}

function Gauge({ a }: { a: SystemAnalysis }) {
  const R = 42, C = 2 * Math.PI * R
  const color = STATUS_COLOR[a.status]
  const fill = Math.min(100, a.readiness) / 100
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line bg-card p-3.5 sm:flex-col sm:text-center">
      <div className="relative h-24 w-24 shrink-0" role="img" aria-label={`${SYSTEM_LABELS[a.system]} ${Math.round(a.readiness)} %`}>
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={R} fill="none" stroke="#26262e" strokeWidth="9" />
          <circle
            cx="50" cy="50" r={R} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
            strokeDasharray={`${C * fill} ${C}`}
            style={{ transition: 'stroke-dasharray .6s', filter: a.readiness > 100 ? `drop-shadow(0 0 4px ${color})` : undefined }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-xl font-bold tabular-nums">{Math.round(a.readiness)}%</div>
      </div>
      <div className="min-w-0">
        <div className="font-semibold">{SYSTEM_LABELS[a.system]}</div>
        <div className="text-xs font-medium" style={{ color }}>{STATUS_LABELS[readinessStatus(a.readiness)]}</div>
        {subtitle(a).map((l) => <div key={l} className="mt-0.5 text-[11px] text-muted">{l}</div>)}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Graphique */

function Chart({ curve, now, hidden }: { curve: ReturnType<typeof simulate>; now: number; hidden: Partial<Record<SraSystem, boolean>> }) {
  const from = curve[0].t, to = curve[curve.length - 1].t
  const visible = SRA_SYSTEMS.filter((k) => !hidden[k])
  const values = curve.flatMap((p) => visible.map((k) => p[k]))
  const lo = Math.min(80, Math.floor(Math.min(...values, 100) / 5) * 5)
  const hi = Math.max(112, Math.ceil(Math.max(...values, 100) / 5) * 5)

  const ticks: number[] = []
  const d = new Date(from); d.setHours(24, 0, 0, 0)
  for (let t = d.getTime(); t <= to; t += DAY) ticks.push(t) // minuits locaux (DST ignoré, ±1 h)

  const fmtDay = (t: number) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })
  const fmtFull = (t: number) => new Date(t).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={curve} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
        <CartesianGrid stroke="#26262e" strokeDasharray="3 3" />
        <XAxis dataKey="t" type="number" domain={[from, to]} ticks={ticks} tickFormatter={fmtDay} stroke="#8b8b97" fontSize={10} />
        <YAxis domain={[lo, hi]} tickFormatter={(v: number) => `${v}%`} stroke="#8b8b97" fontSize={10} />
        <ReferenceArea
          y1={100} y2={110} fill="#4ade80" fillOpacity={0.12} stroke="none"
          label={{ value: 'Fenêtre de pic', position: 'insideTopRight', fill: '#4ade80', fontSize: 10 }}
        />
        <ReferenceLine y={85} stroke="#f87171" strokeOpacity={0.35} strokeDasharray="4 4" />
        <ReferenceLine x={now} stroke="#a78bfa" strokeWidth={1.5} label={{ value: 'Maintenant', position: 'insideTopLeft', fill: '#a78bfa', fontSize: 10 }} />
        <Tooltip
          contentStyle={{ background: '#121216', border: '1px solid #26262e', borderRadius: 12, fontSize: 12 }}
          labelFormatter={(t) => fmtFull(Number(t))}
          formatter={(v, name) => [`${Number(v).toFixed(1)} %`, String(name)]}
        />
        {SRA_SYSTEMS.map((k) => (
          <Line
            key={k} type="monotone" dataKey={k} name={SYSTEM_LABELS[k]} stroke={LINE_COLOR[k]} strokeWidth={2}
            dot={false} activeDot={{ r: 4 }} hide={!!hidden[k]} isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}
