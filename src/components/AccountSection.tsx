import { useState } from 'react'
import { LogOut, RefreshCw } from 'lucide-react'
import { useSync } from '../hooks/useSync'
import { signInWithMagicLink, signInWithPassword, signOut, signUpWithPassword, syncNow, type AuthResult } from '../db/syncManager'
import { isSupabaseConfigured } from '../lib/supabase'

const field = 'w-full rounded-xl border border-line bg-bg px-3 py-2.5 text-sm outline-none focus:border-accent'

/** Compte & synchronisation : jamais bloquant, l'app fonctionne sans connexion ni compte. */
export default function AccountSection() {
  const s = useSync()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<AuthResult | null>(null)

  if (!isSupabaseConfigured) {
    return (
      <section className="mt-4 rounded-2xl border border-line bg-bg p-3.5 text-sm">
        <h3 className="font-semibold">Compte & synchronisation</h3>
        <p className="mt-1 text-xs text-muted">
          Synchronisation cloud non configurée : l'app fonctionne en mode local. Pour l'activer, renseigne
          <code className="mx-1 rounded bg-card px-1">VITE_SUPABASE_URL</code> et
          <code className="mx-1 rounded bg-card px-1">VITE_SUPABASE_ANON_KEY</code> dans <code className="rounded bg-card px-1">.env.local</code> (voir <code className="rounded bg-card px-1">.env.example</code>), puis relance.
        </p>
      </section>
    )
  }

  const signedIn = s.userEmail !== null || s.state === 'synced' || s.state === 'syncing'

  async function run(fn: () => Promise<AuthResult>) {
    setBusy(true); setRes(null)
    try { setRes(await fn()) } catch (e) { setRes({ ok: false, message: (e as Error).message }) } finally { setBusy(false) }
  }
  const valid = /\S+@\S+\.\S+/.test(email)

  return (
    <section className="mt-4 rounded-2xl border border-line bg-bg p-3.5">
      <h3 className="text-sm font-semibold">Compte & synchronisation</h3>

      {signedIn ? (
        <div className="mt-2 text-sm">
          <div className="truncate">Connecté : <b>{s.userEmail ?? '…'}</b></div>
          <div className="mt-1 text-xs text-muted">
            {s.lastSyncAt ? `Dernière synchro : ${new Date(s.lastSyncAt).toLocaleString('fr-FR')}` : 'Pas encore synchronisé'}
            {s.pending > 0 && ` · ${s.pending} élément(s) en attente`}
          </div>
          {s.state === 'error' && <div className="mt-1 text-xs text-amber-300">Erreur : {s.error}</div>}
          <div className="mt-3 flex gap-2">
            <button onClick={() => void syncNow()} disabled={s.state === 'syncing'} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-sm font-semibold text-white disabled:opacity-60">
              <RefreshCw size={15} className={s.state === 'syncing' ? 'animate-spin' : ''} /> Synchroniser
            </button>
            <button onClick={() => confirm('Se déconnecter ? Tes données restent sur cet appareil.') && void signOut()} className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2.5 text-sm text-muted">
              <LogOut size={15} /> Déconnexion
            </button>
          </div>
        </div>
      ) : (
        <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); if (valid && password) void run(() => signInWithPassword(email, password)) }}>
          <p className="text-xs text-muted">Optionnel : connecte-toi pour sauvegarder et retrouver tes données sur tous tes appareils.</p>
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" className={field} />
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mot de passe" className={field} />
          <div className="grid grid-cols-2 gap-2">
            <button type="submit" disabled={busy || !valid || !password} className="rounded-xl bg-accent py-2.5 text-sm font-semibold text-white disabled:opacity-50">Se connecter</button>
            <button type="button" disabled={busy || !valid || password.length < 6} onClick={() => void run(() => signUpWithPassword(email, password))} className="rounded-xl border border-line py-2.5 text-sm disabled:opacity-50">Créer un compte</button>
          </div>
          <button type="button" disabled={busy || !valid} onClick={() => void run(() => signInWithMagicLink(email))} className="w-full rounded-xl border border-line py-2.5 text-sm text-muted disabled:opacity-50">
            Recevoir un lien magique par e-mail
          </button>
        </form>
      )}
      {res && <p className={`mt-2 text-xs ${res.ok ? 'text-teal-400' : 'text-red-400'}`}>{res.message}</p>}
    </section>
  )
}
