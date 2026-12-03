import { create } from 'zustand'
import type { Session, User } from '@supabase/supabase-js'
import { ensureDailyReset } from '../lib/economy'
import { supabase, supabaseConfigured } from '../lib/supabase'

export interface Profile {
  id: string
  display_name: string
  coins: number
  last_daily_reset: string
  active_skin: string
  owned_skins: string[]
  sip_bank: number
}

interface AuthState {
  ready: boolean
  session: Session | null
  user: User | null
  profile: Profile | null
  error: string | null
  /** Inscription OK mais confirmation e-mail requise (pas de session). */
  pendingEmailConfirm: boolean
  hydrate: () => Promise<void>
  signUp: (email: string, password: string, displayName: string) => Promise<boolean>
  signIn: (email: string, password: string) => Promise<boolean>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  resetPassword: (email: string) => Promise<boolean>
}

const AUTH_FAIL = 'Identifiants invalides ou compte inaccessible.'

export const useAuthStore = create<AuthState>((set, get) => ({
  ready: false,
  session: null,
  user: null,
  profile: null,
  error: null,
  pendingEmailConfirm: false,

  hydrate: async () => {
    if (!supabase) {
      set({ ready: true, error: null })
      return
    }
    const { data } = await supabase.auth.getSession()
    set({ session: data.session, user: data.session?.user ?? null, ready: true })
    if (data.session?.user) await get().refreshProfile()
    supabase.auth.onAuthStateChange((_event, session) => {
      // Évite les appels sync dans le callback Auth (recommandation Supabase)
      window.setTimeout(() => {
        set({ session, user: session?.user ?? null })
        if (session?.user) void get().refreshProfile()
        else set({ profile: null })
      }, 0)
    })
  },

  signUp: async (email, password, displayName) => {
    if (!supabase) {
      set({ error: 'Supabase non configuré (vars VITE_SUPABASE_*).', pendingEmailConfirm: false })
      return false
    }
    set({ error: null, pendingEmailConfirm: false })
    const pseudo = displayName.trim().slice(0, 24) || 'joueur'
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: pseudo } },
    })
    if (error) {
      set({ error: AUTH_FAIL })
      return false
    }
    // Confirmation e-mail : pas de session → le trigger crée le profil ; pas d'upsert client
    if (!data.session) {
      set({ session: null, user: null, profile: null, pendingEmailConfirm: true, error: null })
      return true
    }
    set({ session: data.session, user: data.user, pendingEmailConfirm: false })
    await get().refreshProfile()
    return true
  },

  signIn: async (email, password) => {
    if (!supabase) {
      set({ error: 'Supabase non configuré (vars VITE_SUPABASE_*).' })
      return false
    }
    set({ error: null, pendingEmailConfirm: false })
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      set({ error: AUTH_FAIL })
      return false
    }
    set({ session: data.session, user: data.user })
    await get().refreshProfile()
    return true
  },

  signOut: async () => {
    if (supabase) await supabase.auth.signOut()
    set({ session: null, user: null, profile: null, pendingEmailConfirm: false })
  },

  resetPassword: async (email) => {
    if (!supabase) {
      set({ error: 'Supabase non configuré (vars VITE_SUPABASE_*).' })
      return false
    }
    set({ error: null })
    const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
    if (error) {
      set({ error: AUTH_FAIL })
      return false
    }
    set({ error: null })
    return true
  },

  refreshProfile: async () => {
    if (!supabase || !get().user) return
    const uid = get().user!.id
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
    if (error) {
      set({ error: AUTH_FAIL })
      return
    }
    if (!data) return

    // Préférer RPC serveur si migration 002 est appliquée
    const { data: claimed, error: rpcErr } = await supabase.rpc('claim_daily_reset')
    if (!rpcErr && claimed) {
      const row = Array.isArray(claimed) ? claimed[0] : claimed
      set({
        profile: {
          id: row.id,
          display_name: row.display_name,
          coins: row.coins,
          last_daily_reset: row.last_daily_reset,
          active_skin: row.active_skin,
          owned_skins: row.owned_skins ?? ['felt-classic'],
          sip_bank: row.sip_bank ?? 0,
        },
        error: null,
      })
      return
    }

    // Fallback local (projet sans 002) — ne pas faire confiance en prod
    const local = ensureDailyReset({
      coins: data.coins as number,
      last_daily_reset: data.last_daily_reset as string,
    })
    const coins = local?.coins ?? (data.coins as number)
    const last = local?.last_daily_reset ?? (data.last_daily_reset as string)
    if (local) {
      await supabase
        .from('profiles')
        .update({ coins: local.coins, last_daily_reset: local.last_daily_reset })
        .eq('id', uid)
    }
    set({
      profile: {
        id: data.id,
        display_name: data.display_name,
        coins,
        last_daily_reset: last,
        active_skin: data.active_skin,
        owned_skins: data.owned_skins ?? ['felt-classic'],
        sip_bank: data.sip_bank ?? 0,
      },
      error: null,
    })
  },
}))

export { supabaseConfigured }
