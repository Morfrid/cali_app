import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { initDatabase } from './db/database'
import { startSync } from './db/syncManager'

void initDatabase().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  // Non bloquant : l'app est déjà utilisable. Aucune requête réseau n'est lancée hors connexion.
  startSync()
  // Demande au navigateur de ne pas purger IndexedDB sous pression de stockage (données d'entraînement).
  void navigator.storage?.persist?.().catch(() => {})
})
