import { useState } from 'react'
import clsx from 'clsx'
import type { PostWorkoutFeedback } from '../db/database'

interface Slider {
  key: keyof PostWorkoutFeedback
  title: string
  low: string
  high: string
  color: string
}

const SLIDERS: Slider[] = [
  { key: 'nervousFeeling', title: 'État nerveux / explosivité', low: '1 = épuisé', high: '10 = frais', color: 'bg-nervous' },
  { key: 'muscularSoreness', title: 'Fatigue / congestion musculaire', low: '1 = aucune', high: '10 = extrême', color: 'bg-muscular' },
  { key: 'tendonSensitivity', title: 'Sensibilité tendineuse / articulaire', low: '1 = zéro douleur', high: '10 = très sensible', color: 'bg-tendon' },
]

/** Calibration post-séance : 3 notes sur 10 enregistrées avec la séance. */
export default function FinishModal({
  summary, onConfirm, onClose,
}: {
  summary: string
  onConfirm: (feedback: PostWorkoutFeedback, notes: string) => void | Promise<void>
  onClose: () => void
}) {
  const [fb, setFb] = useState<PostWorkoutFeedback>({ nervousFeeling: 5, muscularSoreness: 5, tendonSensitivity: 5 })
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[94dvh] w-full overflow-y-auto rounded-t-3xl border border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:max-w-md md:rounded-3xl"
      >
        <h2 className="text-lg font-bold">Calibration post-séance</h2>
        <p className="text-xs text-muted">{summary} · ces notes calibrent ton moteur de récupération.</p>

        <div className="mt-5 space-y-6">
          {SLIDERS.map((s) => (
            <div key={s.key}>
              <div className="flex items-baseline justify-between">
                <span className="flex items-center gap-2 text-sm font-medium"><i className={clsx('h-2 w-2 rounded-full', s.color)} />{s.title}</span>
                <span className="text-2xl font-bold tabular-nums text-accent-soft">{fb[s.key]}</span>
              </div>
              <input
                type="range" min={1} max={10} step={1}
                value={fb[s.key]}
                onChange={(e) => setFb({ ...fb, [s.key]: Number(e.target.value) })}
                className="mt-2 h-8 w-full"
                aria-label={s.title}
              />
              <div className="flex justify-between text-[11px] text-muted"><span>{s.low}</span><span>{s.high}</span></div>
            </div>
          ))}
        </div>

        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (optionnel)"
          rows={2}
          className="mt-5 w-full resize-none rounded-xl border border-line bg-bg px-3 py-2.5 text-sm outline-none focus:border-accent"
        />

        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="rounded-xl border border-line px-4 py-3 text-sm text-muted">Retour</button>
          <button
            disabled={saving}
            onClick={async () => { setSaving(true); await onConfirm(fb, notes.trim()) }}
            className="flex-1 rounded-xl bg-accent py-3 font-semibold text-white active:scale-[0.98] disabled:opacity-60"
          >
            Enregistrer la séance
          </button>
        </div>
      </div>
    </div>
  )
}
