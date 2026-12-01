/**
 * Synchronisation Dexie <-> Supabase, offline-first.
 *
 *  - L'app n'écrit JAMAIS directement dans le cloud : tout passe d'abord par Dexie (syncStatus='pending' via `stamp`,
 *    suppressions via tombstones, voir db/writes.ts). Ce module ne fait que rattraper le cloud dès que c'est possible.
 *  - Cycle : PULL d'abord (le cloud plus récent écrase le local non modifié ; un local 'pending' plus récent est gardé),
 *    puis PUSH (upsert des 'pending' + suppressions logiques). Conflits : dernier écrit gagne (updatedAt client).
 *  - Déclencheurs : 'online', retour au premier plan (visibilitychange), connexion, nouvelles écritures locales
 *    (debounce 2 s), minuteur 5 min, bouton « Synchroniser ».
 *  - Aucune exception ne remonte vers l'UI : l'état est exposé par `getSyncSnapshot` / `subscribeSync`.
 */
import { liveQuery, type Table } from 'dexie'
import type { Session, User } from '@supabase/supabase-js'
import { db, type Exercise, type SraCalibration, type SyncStatus, type SyncTable, type Workout, type WorkoutSet } from './database'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase as realClient } from '../lib/supabase'

/** Client utilisé par le moteur (remplaçable dans les tests via `__testSetup`). */
let supabase: SupabaseClient | null = realClient

export type SyncState = 'unconfigured' | 'signed-out' | 'offline' | 'syncing' | 'synced' | 'error'

export interface SyncSnapshot {
  state: SyncState
  /** Éléments locaux pas encore envoyés (modifications + suppressions). */
  pending: number
  lastSyncAt: number | null
  error: string | null
  userEmail: string | null
}

/* ------------------------------------------------------------------ Store minimal (useSyncExternalStore) */

let snap: SyncSnapshot = {
  state: isSupabaseConfigured ? 'signed-out' : 'unconfigured',
  pending: 0,
  lastSyncAt: readNumber('cali.sync.lastAt'),
  error: null,
  userEmail: null,
}
const listeners = new Set<() => void>()
const update = (p: Partial<SyncSnapshot>) => { snap = { ...snap, ...p }; listeners.forEach((l) => l()) }
export const getSyncSnapshot = () => snap
export const subscribeSync = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

function readNumber(key: string): number | null {
  try { const n = Number(localStorage.getItem(key)); return n > 0 ? n : null } catch { return null }
}
const lsGet = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const lsSet = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* ignore */ } }

/* ------------------------------------------------------------------ Correspondance local <-> cloud */

type Remote = Record<string, unknown>
interface TableCfg {
  local: SyncTable
  remote: string
  /** Timestamp de dernière modification d'une ligne locale. */
  ts: (row: never) => number
  toRemote: (row: never, uid: string) => Remote
  fromRemote: (r: Remote) => unknown
}
const cfg = <L,>(c: {
  local: SyncTable; remote: string; ts: (r: L) => number; toRemote: (r: L, uid: string) => Remote; fromRemote: (r: Remote) => L
}) => c as unknown as TableCfg

const n = (v: unknown, fallback = 0) => (v === null || v === undefined ? fallback : Number(v))
const nOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v))

/** Ordre = ordre de push (les séries arrivent après leurs séances). */
const TABLES: TableCfg[] = [
  cfg<Exercise>({
    local: 'exercises', remote: 'exercises', ts: (r) => r.updatedAt,
    toRemote: (r, uid) => ({
      user_id: uid, id: r.id, name: r.name, category: r.category, metric_type: r.metricType,
      impact_weights: r.impactWeights, default_impact_weights: r.defaultImpactWeights ?? null,
      is_custom: r.isCustom, updated_at: r.updatedAt, deleted_at: null,
    }),
    fromRemote: (r) => ({
      id: String(r.id), name: String(r.name), category: r.category, metricType: r.metric_type,
      impactWeights: r.impact_weights, defaultImpactWeights: r.default_impact_weights ?? undefined,
      isCustom: Boolean(r.is_custom), syncStatus: 'synced', updatedAt: n(r.updated_at),
    } as Exercise),
  }),
  cfg<Workout>({
    local: 'workouts', remote: 'workouts', ts: (r) => r.updatedAt,
    toRemote: (r, uid) => ({
      user_id: uid, id: r.id, date: r.date, name: r.name, duration_seconds: Math.round(r.durationSeconds), notes: r.notes,
      post_workout_feedback: r.postWorkoutFeedback ?? null, updated_at: r.updatedAt, deleted_at: null,
    }),
    fromRemote: (r) => ({
      id: String(r.id), date: n(r.date), name: String(r.name), durationSeconds: n(r.duration_seconds), notes: String(r.notes ?? ''),
      postWorkoutFeedback: r.post_workout_feedback ?? undefined, syncStatus: 'synced', updatedAt: n(r.updated_at),
    } as Workout),
  }),
  cfg<WorkoutSet>({
    local: 'workoutSets', remote: 'workout_sets', ts: (r) => r.updatedAt,
    toRemote: (r, uid) => ({
      user_id: uid, id: r.id, workout_id: r.workoutId, exercise_id: r.exerciseId, set_order: r.setOrder, reps: r.reps,
      duration_seconds: r.durationSeconds, added_weight_kg: r.addedWeightKg, rpe: r.rpe, is_warmup: r.isWarmup,
      completed_at: r.completedAt, updated_at: r.updatedAt, deleted_at: null,
    }),
    fromRemote: (r) => ({
      id: String(r.id), workoutId: String(r.workout_id), exerciseId: String(r.exercise_id), setOrder: n(r.set_order),
      reps: nOrNull(r.reps), durationSeconds: nOrNull(r.duration_seconds), addedWeightKg: n(r.added_weight_kg),
      rpe: nOrNull(r.rpe), isWarmup: Boolean(r.is_warmup), completedAt: n(r.completed_at), syncStatus: 'synced', updatedAt: n(r.updated_at),
    } as WorkoutSet),
  }),
  cfg<SraCalibration>({
    local: 'sraCalibration', remote: 'sra_calibration', ts: (r) => r.lastUpdated,
    toRemote: (r, uid) => ({
      user_id: uid, id: r.id, nervous_tau_hours: r.nervousTauHours, muscular_tau_hours: r.muscularTauHours,
      tendon_tau_hours: r.tendonTauHours, updated_at: r.lastUpdated, deleted_at: null,
    }),
    fromRemote: (r) => ({
      id: String(r.id), nervousTauHours: n(r.nervous_tau_hours), muscularTauHours: n(r.muscular_tau_hours),
      tendonTauHours: n(r.tendon_tau_hours), lastUpdated: n(r.updated_at), syncStatus: 'synced',
    } as SraCalibration),
  }),
]

/* ------------------------------------------------------------------ État interne */

const PAGE = 1000
const PUSH_CHUNK = 200
let started = false
let user: User | null = null
let running = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

const hasNetwork = () => typeof navigator === 'undefined' || navigator.onLine !== false

function schedule(delayMs = 0) {
  clearTimeout(timer)
  timer = setTimeout(() => { void runSync() }, delayMs)
}

const isNetworkError = (e: unknown) =>
  !hasNetwork() || /fetch|network|load failed|timeout|ECONN|offline/i.test(e instanceof Error ? e.message : String(e))

function failure(e: unknown): Error {
  const o = e as { message?: string } | null
  return new Error(o?.message ?? String(e))
}

/* ------------------------------------------------------------------ Curseurs de pull (par utilisateur et table) */

const cursorKey = (uid: string, table: string) => `cali.sync.cursor.${uid}.${table}`

/* ------------------------------------------------------------------ PULL */

async function pullTable(c: TableCfg, uid: string) {
  if (!supabase) return
  const startCursor = lsGet(cursorKey(uid, c.remote))
  let maxSynced = startCursor
  for (let offset = 0; ; offset += PAGE) {
    let q = supabase.from(c.remote).select('*').order('synced_at', { ascending: true }).order('id', { ascending: true })
    if (startCursor) q = q.gte('synced_at', startCursor)
    const { data, error } = await q.range(offset, offset + PAGE - 1)
    if (error) throw failure(error)
    const rows = (data ?? []) as Remote[]
    await applyRemote(c, rows)
    for (const r of rows) {
      const s = String(r.synced_at)
      if (!maxSynced || s > maxSynced) maxSynced = s
    }
    if (rows.length < PAGE) break
  }
  if (maxSynced) lsSet(cursorKey(uid, c.remote), maxSynced)
}

/** Applique un lot distant : dernier écrit gagne ; un 'pending' local plus récent (ou une suppression locale plus récente) est conservé. */
async function applyRemote(c: TableCfg, rows: Remote[]) {
  if (rows.length === 0) return
  const table = db[c.local] as unknown as Table<{ id: string; syncStatus: SyncStatus }, string>
  await db.transaction('rw', table, db.tombstones, async () => {
    const ids = rows.map((r) => String(r.id))
    const locals = await table.bulkGet(ids)
    const tombs = await db.tombstones.bulkGet(ids.map((id) => `${c.local}:${id}`))
    const toPut: unknown[] = []
    const toDelete: string[] = []
    rows.forEach((r, i) => {
      const remoteTs = n(r.updated_at)
      const local = locals[i]
      const tomb = tombs[i]
      if (tomb && tomb.deletedAt > remoteTs) return // suppression locale plus récente : sera poussée
      if (local && local.syncStatus === 'pending' && c.ts(local as never) > remoteTs) return // modification locale plus récente
      if (r.deleted_at !== null && r.deleted_at !== undefined) { if (local) toDelete.push(ids[i]) } else toPut.push(c.fromRemote(r))
    })
    if (toDelete.length) await table.bulkDelete(toDelete)
    if (toPut.length) await (table as unknown as Table<unknown, string>).bulkPut(toPut)
  })
}

/* ------------------------------------------------------------------ PUSH */

async function pushTable(c: TableCfg, uid: string) {
  if (!supabase) return
  const table = db[c.local] as unknown as Table<{ id: string; syncStatus: SyncStatus }, string>
  const pending = await table.where('syncStatus').equals('pending').toArray()
  for (let i = 0; i < pending.length; i += PUSH_CHUNK) {
    const chunk = pending.slice(i, i + PUSH_CHUNK)
    const { error } = await supabase.from(c.remote).upsert(chunk.map((r) => c.toRemote(r as never, uid)), { onConflict: 'user_id,id' })
    if (error) throw failure(error)
    // Ne marque 'synced' que si la ligne n'a pas été modifiée pendant l'envoi.
    await db.transaction('rw', table, async () => {
      const current = await table.bulkGet(chunk.map((r) => r.id))
      const ok = chunk.filter((r, k) => current[k] && c.ts(current[k] as never) === c.ts(r as never)).map((r) => r.id)
      await Promise.all(ok.map((id) => table.update(id, { syncStatus: 'synced' })))
    })
  }
}

async function pushTombstones(uid: string) {
  if (!supabase) return
  const tombs = await db.tombstones.toArray()
  for (const c of [...TABLES].reverse()) { // séries avant séances
    const mine = tombs.filter((t) => t.table === c.local)
    for (let i = 0; i < mine.length; i += PUSH_CHUNK) {
      const chunk = mine.slice(i, i + PUSH_CHUNK)
      const ts = Math.max(...chunk.map((t) => t.deletedAt))
      const { error } = await supabase.from(c.remote).update({ deleted_at: ts, updated_at: ts }).eq('user_id', uid).in('id', chunk.map((t) => t.rowId))
      if (error) throw failure(error)
      // Ne retire que les tombstones inchangées (une ligne recréée entre-temps a déjà supprimé la sienne).
      await db.transaction('rw', db.tombstones, async () => {
        const current = await db.tombstones.bulkGet(chunk.map((t) => t.key))
        await db.tombstones.bulkDelete(chunk.filter((t, k) => current[k]?.deletedAt === t.deletedAt).map((t) => t.key))
      })
    }
  }
}

/* ------------------------------------------------------------------ Cycle de synchronisation */

export async function syncNow(): Promise<void> {
  await runSync()
}

async function runSync() {
  if (!supabase) return update({ state: 'unconfigured' })
  if (!user) return
  if (!hasNetwork()) return update({ state: 'offline' })
  if (running) { again = true; return }
  running = true
  update({ state: 'syncing', error: null })
  try {
    const uid = user.id
    for (const c of TABLES) await pullTable(c, uid)
    for (const c of TABLES) await pushTable(c, uid)
    await pushTombstones(uid)
    const now = Date.now()
    lsSet('cali.sync.lastAt', String(now))
    update({ state: 'synced', lastSyncAt: now, error: null })
  } catch (e) {
    if (isNetworkError(e)) {
      update({ state: 'offline' })
      schedule(30_000)
    } else {
      console.error('Sync échouée', e)
      update({ state: 'error', error: failure(e).message })
      schedule(60_000)
    }
  } finally {
    running = false
    if (again) { again = false; schedule(500) }
  }
}

/* ------------------------------------------------------------------ Utilisateur / démarrage */

async function handleUser(u: User | null) {
  if (u && user && u.id === user.id) { user = u; return } // simple rafraîchissement de jeton
  user = u
  if (!u) {
    lsSet('cali.sync.hint', null)
    update({ state: 'signed-out', userEmail: null, error: null })
    return
  }
  const last = lsGet('cali.sync.userId')
  if (last && last !== u.id) {
    const merge = confirm(
      'Les données de cet appareil ont été synchronisées avec un autre compte.\n\n' +
      'OK : les fusionner dans ce compte.\nAnnuler : se déconnecter (rien n\'est envoyé).',
    )
    if (!merge) { await supabase?.auth.signOut(); return }
  }
  lsSet('cali.sync.userId', u.id)
  lsSet('cali.sync.hint', u.email ?? '')
  update({ state: hasNetwork() ? 'syncing' : 'offline', userEmail: u.email ?? null })
  schedule(0)
}

/** Idempotent. À appeler une fois, sans await, après le premier rendu. Aucune requête n'est faite hors connexion. */
export function startSync() {
  if (started) return
  started = true
  if (!supabase) return

  liveQuery(async () => {
    const counts = await Promise.all([
      db.exercises.where('syncStatus').equals('pending').count(),
      db.workouts.where('syncStatus').equals('pending').count(),
      db.workoutSets.where('syncStatus').equals('pending').count(),
      db.sraCalibration.where('syncStatus').equals('pending').count(),
      db.tombstones.count(),
    ])
    return counts.reduce((a, b) => a + b, 0)
  }).subscribe({
    next: (pending) => { update({ pending }); if (pending > 0 && user) schedule(2000) },
    error: (e) => console.error(e),
  })

  window.addEventListener('online', () => schedule(0))
  window.addEventListener('offline', () => { if (user) update({ state: 'offline' }) })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(0) })
  setInterval(() => { if (document.visibilityState === 'visible') schedule(0) }, 5 * 60_000)

  // La session est lue depuis le localStorage ; un rafraîchissement de jeton hors-ligne échoue sans effet.
  supabase.auth.onAuthStateChange((_event, session: Session | null) => { setTimeout(() => { void handleUser(session?.user ?? null) }, 0) })
  void supabase.auth.getSession().then(({ data }) => {
    if (data.session) return void handleUser(data.session.user)
    // Hors-ligne avec jeton expiré : on garde l'indication « connecté » en attendant le réseau.
    const hint = lsGet('cali.sync.hint')
    if (hint !== null && !hasNetwork()) update({ state: 'offline', userEmail: hint || null })
  }).catch(() => { /* ignore */ })
}

/* ------------------------------------------------------------------ Authentification (utilisée par l'écran de connexion) */

export interface AuthResult { ok: boolean; message: string }

export async function signInWithPassword(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, message: 'Synchronisation non configurée.' }
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  return error ? { ok: false, message: error.message } : { ok: true, message: 'Connecté.' }
}

export async function signUpWithPassword(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, message: 'Synchronisation non configurée.' }
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
  if (error) return { ok: false, message: error.message }
  return { ok: true, message: data.session ? 'Compte créé et connecté.' : 'Compte créé : confirme ton e-mail (lien reçu) puis connecte-toi.' }
}

export async function signInWithMagicLink(email: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, message: 'Synchronisation non configurée.' }
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
  return error ? { ok: false, message: error.message } : { ok: true, message: 'Lien envoyé : ouvre-le depuis cet appareil.' }
}

/** Déconnexion : les données locales sont conservées (l'app reste utilisable hors compte). */
export async function signOut(): Promise<void> {
  await supabase?.auth.signOut()
}

/** Réservé aux tests : injecte un faux client et un utilisateur, expose le cycle de synchro. */
export const __test = {
  setup(client: unknown, u: { id: string; email?: string } | null) {
    supabase = client as SupabaseClient | null
    user = u as User | null
  },
  runSync,
}
