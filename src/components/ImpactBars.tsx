import clsx from 'clsx'
import type { ImpactWeights } from '../db/database'
import { SYSTEMS } from './exerciseUtils'

export default function ImpactBars({ weights, className }: { weights: ImpactWeights; className?: string }) {
  return (
    <div className={clsx('grid grid-cols-3 gap-3', className)}>
      {SYSTEMS.map((s) => (
        <div key={s.key}>
          <div className="flex justify-between text-[10px] text-muted">
            <span>{s.label}</span>
            <span>{weights[s.key].toFixed(2)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
            <div className={clsx('h-full rounded-full', s.color)} style={{ width: `${weights[s.key] * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}
