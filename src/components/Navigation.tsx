import { Activity, Dumbbell, History, Library, type LucideIcon } from 'lucide-react'
import clsx from 'clsx'

export type TabId = 'workout' | 'history' | 'sra' | 'exercises'

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: 'workout', label: 'Séance', icon: Dumbbell },
  { id: 'history', label: 'Historique', icon: History },
  { id: 'sra', label: 'SRA & Récup', icon: Activity },
  { id: 'exercises', label: 'Exercices', icon: Library },
]

export default function Navigation({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  return (
    <nav
      className={clsx(
        'fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-card/95 backdrop-blur pb-[env(safe-area-inset-bottom)]',
        'md:static md:w-56 md:flex-col md:gap-1 md:border-r md:border-t-0 md:p-3 md:pb-3',
      )}
    >
      <div className="hidden px-3 pb-4 pt-2 text-lg font-bold md:block">
        Cali<span className="text-accent">Tracker</span>
      </div>
      {TABS.map(({ id, label, icon: Icon }) => {
        const on = id === active
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            aria-current={on ? 'page' : undefined}
            className={clsx(
              'flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors',
              'md:flex-none md:flex-row md:gap-3 md:rounded-xl md:px-3 md:py-2.5 md:text-sm',
              on ? 'text-accent-soft md:bg-accent/15' : 'text-muted hover:text-ink',
            )}
          >
            <Icon size={22} />
            {label}
          </button>
        )
      })}
    </nav>
  )
}
