import { useState } from 'react'
import Navigation, { type TabId } from './components/Navigation'
import ExerciseLibrary from './components/ExerciseLibrary'
import Placeholder from './components/Placeholder'

export default function App() {
  const [tab, setTab] = useState<TabId>('exercises')
  return (
    <div className="flex h-full flex-col md:flex-row">
      <Navigation active={tab} onChange={setTab} />
      <main className="min-h-0 flex-1 overflow-y-auto pb-24 md:pb-0">
        <div className="mx-auto w-full max-w-3xl px-4 pt-[max(1rem,env(safe-area-inset-top))] md:px-8 md:pt-8">
          {tab === 'workout' && <Placeholder title="Séance" text="Saisie des séries — prochaine étape." />}
          {tab === 'history' && <Placeholder title="Historique" text="Historique des séances — à venir." />}
          {tab === 'sra' && <Placeholder title="SRA & Récup" text="Dashboard de récupération — à venir." />}
          {tab === 'exercises' && <ExerciseLibrary />}
        </div>
      </main>
    </div>
  )
}
