import clsx from 'clsx'
import { useSync } from '../hooks/useSync'

/** Pastille discrète : verte = synchronisé, orange = en attente de réseau, bleue animée = synchronisation, grise = local seul. */
export default function SyncIndicator({ onClick }: { onClick: () => void }) {
  const s = useSync()

  let dot = 'bg-zinc-500'
  let label = 'Local'
  let title = 'Données stockées sur cet appareil uniquement. Touche pour te connecter.'
  let pulse = false

  switch (s.state) {
    case 'synced':
      dot = 'bg-emerald-400'; label = 'Synchronisé'; title = 'Toutes les données sont synchronisées.'; break
    case 'syncing':
      dot = 'bg-sky-400'; pulse = true; label = 'Synchronisation…'; title = 'Synchronisation en cours.'; break
    case 'offline':
      dot = 'bg-amber-400'; label = s.pending > 0 ? `En attente · ${s.pending}` : 'En attente de réseau'
      title = 'En attente de réseau — données sauvegardées localement, elles seront envoyées dès le retour de la connexion.'; break
    case 'error':
      dot = 'bg-amber-400'; label = 'Synchro en pause'; title = `Erreur de synchronisation : ${s.error ?? 'inconnue'}. Nouvelle tentative automatique.`; break
    case 'unconfigured':
      label = 'Local'; title = 'Synchronisation cloud non configurée.'; break
    case 'signed-out':
      label = 'Local'; title = 'Non connecté : données stockées sur cet appareil uniquement. Touche pour te connecter.'; break
  }
  // Connecté, en ligne, modifications en attente d'envoi : on l'annonce comme une synchro imminente.
  if (s.state === 'synced' && s.pending > 0) { dot = 'bg-sky-400'; pulse = true; label = 'Synchronisation…' }

  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={`${label}. ${title}`}
      className="flex items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1 text-[11px] text-muted hover:text-ink"
    >
      <span className="relative flex h-2 w-2">
        {pulse && <span className={clsx('absolute inline-flex h-full w-full animate-ping rounded-full opacity-75', dot)} />}
        <span className={clsx('relative inline-flex h-2 w-2 rounded-full', dot)} />
      </span>
      <span className="max-w-[9.5rem] truncate">{label}</span>
    </button>
  )
}
