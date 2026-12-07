import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Supabase ne sert qu'au **Realtime Broadcast** (lien TV ⇄ téléphones).
 * Aucune table, aucun compte : la clé publique (anon / publishable) suffit.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Refuse une clé secrète publiée par erreur dans le bundle. */
export function isSafePublicKey(key: string | undefined): boolean {
  if (!key) return false
  if (key.startsWith('sb_secret_')) return false
  try {
    const payload = key.split('.')[1]
    if (!payload) return true // sb_publishable_…
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }
    return json.role !== 'service_role'
  } catch {
    return true
  }
}

export const supabaseConfigured = Boolean(url && anon && isSafePublicKey(anon))

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null
