import { useState } from 'react'
import Navigation, { type TabId } from './components/Navigation'
import ExerciseLibrary from './components/ExerciseLibrary'
import WorkoutTracker from './components/WorkoutTracker'
import SraDashboard from './components/SraDashboard'
import HistoryAndAnalytics from './components/HistoryAndAnalytics'
import SettingsModal from './components/SettingsModal'
import SyncIndicator from './components/SyncIndicator'

export default function App() {
  const [tab, setTab] = useState<TabId>('workout')
  const [settings, setSettings] = useState(false)
  return (
    <div className="flex h-full flex-col md:flex-row">
      <Navigation active={tab} onChange={setTab} />
      <main className="flex min-h-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between px-4 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-8">
          <span className="text-sm font-bold md:invisible">Cali<span className="text-accent">Tracker</span></span>
          <SyncIndicator onClick={() => setSettings(true)} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto pb-24 md:pb-0">
          <div className="mx-auto w-full max-w-3xl px-4 pt-2 md:px-8 md:pt-4">
            {tab === 'workout' && <WorkoutTracker />}
            {tab === 'history' && <HistoryAndAnalytics onOpenSettings={() => setSettings(true)} />}
            {tab === 'sra' && <SraDashboard />}
            {tab === 'exercises' && <ExerciseLibrary />}
          </div>
        </div>
      </main>
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </div>
  )
}
