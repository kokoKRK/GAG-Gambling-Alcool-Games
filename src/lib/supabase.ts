import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

function isSafeAnonKey(key: string | undefined): boolean {
  if (!key) return false
  if (key.startsWith('sb_secret_')) return false
  try {
    const payload = key.split('.')[1]
    if (!payload) return true // sb_publishable_… et formats non-JWT
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }
    if (json.role === 'service_role') return false
  } catch {
    /* clé non-JWT : OK si ce n'est pas sb_secret_ */
  }
  return true
}

export const supabaseConfigured = Boolean(url && anon && isSafeAnonKey(anon))
/** Alias utilisé par certains modules / docs agents */
export const isSupabaseConfigured = supabaseConfigured

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, anon!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null
