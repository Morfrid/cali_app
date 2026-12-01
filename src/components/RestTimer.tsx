import { useEffect, useRef, useState } from 'react'
import { Minus, Plus, SkipForward } from 'lucide-react'
import { beep } from '../lib/feedback'

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Compte à rebours basé sur un timestamp de fin (robuste aux onglets en arrière-plan). */
export default function RestTimer({
  endsAt, total, onAdjust, onStop,
}: { endsAt: number; total: number; onAdjust: (deltaSeconds: number) => void; onStop: () => void }) {
  const [now, setNow] = useState(Date.now())
  const finished = useRef(false)

  useEffect(() => { finished.current = false }, [endsAt])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [])

  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000))
  const done = remaining === 0

  useEffect(() => {
    if (!done || finished.current) return
    finished.current = true
    beep()
    const t = setTimeout(onStop, 4000)
    return () => clearTimeout(t)
  }, [done, onStop])

  const pct = Math.min(100, Math.max(0, (1 - remaining / Math.max(total, 1)) * 100))

  return (
    <div className="fixed inset-x-0 bottom-[calc(3.9rem+env(safe-area-inset-bottom))] z-20 px-3 md:bottom-4 md:left-56">
      <div className="relative mx-auto flex max-w-3xl items-center gap-2 overflow-hidden rounded-2xl border border-accent/50 bg-card-2 p-2 shadow-lg shadow-black/50">
        <button onClick={() => onAdjust(-15)} aria-label="Moins 15 secondes" className="rounded-xl p-2.5 text-muted active:bg-line"><Minus size={18} /></button>
        <div className="flex-1 text-center">
          <div className="text-[10px] uppercase tracking-wide text-muted">{done ? 'Repos terminé' : 'Repos'}</div>
          <div className={done ? 'text-2xl font-bold text-accent-soft' : 'text-2xl font-bold tabular-nums'}>{fmt(remaining)}</div>
        </div>
        <button onClick={() => onAdjust(15)} aria-label="Plus 15 secondes" className="rounded-xl p-2.5 text-muted active:bg-line"><Plus size={18} /></button>
        <button onClick={onStop} aria-label="Passer le repos" className="rounded-xl bg-accent/20 p-2.5 text-accent-soft active:bg-accent/40"><SkipForward size={18} /></button>
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-line"><div className="h-full bg-accent transition-[width]" style={{ width: `${pct}%` }} /></div>
      </div>
    </div>
  )
}
