import { useRef, useState } from 'react'
import { Download, Upload, X } from 'lucide-react'
import AccountSection from './AccountSection'
import { downloadBackup, parseBackup, restoreBackup, type BackupFile } from '../utils/backup'

export default function SettingsModal({ onClose }: { onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ file: string; backup: BackupFile } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function onExport() {
    try { setMsg({ ok: true, text: `Sauvegarde téléchargée (${await downloadBackup()}).` }) }
    catch (e) { setMsg({ ok: false, text: `Export impossible : ${(e as Error).message}` }) }
  }

  async function onFile(file: File | undefined) {
    setMsg(null); setPending(null)
    if (!file) return
    try { setPending({ file: file.name, backup: parseBackup(await file.text()) }) }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
    if (fileRef.current) fileRef.current.value = ''
  }

  async function onRestore(mode: 'merge' | 'replace') {
    if (!pending) return
    if (mode === 'replace' && !confirm('Remplacer TOUTES les données locales par cette sauvegarde ? Les données actuelles seront perdues.')) return
    setBusy(true)
    try {
      await restoreBackup(pending.backup, mode)
      setMsg({ ok: true, text: mode === 'replace' ? 'Données remplacées par la sauvegarde.' : 'Sauvegarde fusionnée avec les données existantes.' })
      setPending(null)
    } catch (e) {
      setMsg({ ok: false, text: `Import échoué (rien n'a été modifié) : ${(e as Error).message}` })
    } finally { setBusy(false) }
  }

  const counts = pending?.backup.tables

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:max-w-md md:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Paramètres</h2>
          <button onClick={onClose} aria-label="Fermer" className="rounded-full p-1.5 text-muted hover:text-ink"><X size={20} /></button>
        </div>
        <AccountSection />

        <h3 className="mt-5 text-sm font-semibold">Sauvegarde manuelle</h3>
        <p className="mt-1 text-xs text-muted">
          Toutes tes données vivent dans ce navigateur. Exporte-les régulièrement : c'est ta sauvegarde de secours
          (changement de téléphone, données du navigateur effacées…).
        </p>

        <button onClick={() => void onExport()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 font-semibold text-white active:scale-[0.98]">
          <Download size={18} /> Exporter en JSON
        </button>

        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        <button onClick={() => fileRef.current?.click()} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-line py-3 font-medium active:bg-card-2">
          <Upload size={18} /> Importer un fichier JSON
        </button>

        {pending && counts && (
          <div className="mt-4 rounded-2xl border border-accent/40 bg-accent/10 p-3.5 text-sm">
            <div className="font-semibold">{pending.file}</div>
            <div className="mt-1 text-xs text-muted">
              {counts.workouts.length} séances · {counts.workoutSets.length} séries · {counts.exercises.length} exercices
              {pending.backup.exportedAt && ` · exporté le ${new Date(pending.backup.exportedAt).toLocaleDateString('fr-FR')}`}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button disabled={busy} onClick={() => void onRestore('merge')} className="rounded-xl bg-accent py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                Fusionner
              </button>
              <button disabled={busy} onClick={() => void onRestore('replace')} className="rounded-xl border border-red-500/50 py-2.5 text-sm font-semibold text-red-400 disabled:opacity-60">
                Tout remplacer
              </button>
            </div>
            <p className="mt-2 text-[11px] text-muted">Fusionner garde tes données actuelles et écrase seulement les éléments de même identifiant.</p>
          </div>
        )}

        {msg && <p className={`mt-4 text-sm ${msg.ok ? 'text-teal-400' : 'text-red-400'}`}>{msg.text}</p>}
      </div>
    </div>
  )
}
