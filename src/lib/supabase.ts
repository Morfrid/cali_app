import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** false si les variables d'environnement manquent : l'app reste 100 % locale, sans erreur. */
export const isSupabaseConfigured = Boolean(url && anonKey)

/**
 * Client unique. Créé sans aucune requête réseau ; la session est lue depuis le localStorage.
 * `null` quand Supabase n'est pas configuré.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null
