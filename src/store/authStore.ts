import { create } from 'zustand'
import type { Session, User } from '@supabase/supabase-js'
import { applyDailyReset, DAILY_COINS, todayLocalISO } from '../lib/economy'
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
  hydrate: () => Promise<void>
  signUp: (email: string, password: string, displayName: string) => Promise<boolean>
  signIn: (email: string, password: string) => Promise<boolean>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  ready: false,
  session: null,
  user: null,
  profile: null,
  error: null,

  hydrate: async () => {
    if (!supabase) {
      set({ ready: true, error: null })
      return
    }
    const { data } = await supabase.auth.getSession()
    set({ session: data.session, user: data.session?.user ?? null, ready: true })
    if (data.session?.user) await get().refreshProfile()
    supabase.auth.onAuthStateChange((_event, session) => {
      set({ session, user: session?.user ?? null })
      if (session?.user) void get().refreshProfile()
      else set({ profile: null })
    })
  },

  signUp: async (email, password, displayName) => {
    if (!supabase) {
      set({ error: 'Supabase non configuré (vars VITE_SUPABASE_*).' })
      return false
    }
    set({ error: null })
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error || !data.user) {
      set({ error: error?.message ?? 'Inscription impossible' })
      return false
    }
    const today = todayLocalISO()
    await supabase.from('profiles').upsert({
      id: data.user.id,
      display_name: displayName.slice(0, 24) || email.split('@')[0],
      coins: DAILY_COINS,
      last_daily_reset: today,
      active_skin: 'felt-classic',
      owned_skins: ['felt-classic'],
      sip_bank: 0,
    })
    set({ session: data.session, user: data.user })
    await get().refreshProfile()
    return true
  },

  signIn: async (email, password) => {
    if (!supabase) {
      set({ error: 'Supabase non configuré (vars VITE_SUPABASE_*).' })
      return false
    }
    set({ error: null })
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      set({ error: error.message })
      return false
    }
    set({ session: data.session, user: data.user })
    await get().refreshProfile()
    return true
  },

  signOut: async () => {
    if (supabase) await supabase.auth.signOut()
    set({ session: null, user: null, profile: null })
  },

  refreshProfile: async () => {
    if (!supabase || !get().user) return
    const uid = get().user!.id
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
    if (error) {
      set({ error: error.message })
      return
    }
    if (!data) return
    const reset = applyDailyReset({
      coins: data.coins as number,
      lastDailyReset: data.last_daily_reset as string,
    })
    if (reset.coins !== data.coins || reset.lastDailyReset !== data.last_daily_reset) {
      await supabase
        .from('profiles')
        .update({ coins: reset.coins, last_daily_reset: reset.lastDailyReset })
        .eq('id', uid)
    }
    set({
      profile: {
        id: data.id,
        display_name: data.display_name,
        coins: reset.coins,
        last_daily_reset: reset.lastDailyReset!,
        active_skin: data.active_skin,
        owned_skins: data.owned_skins ?? ['felt-classic'],
        sip_bank: data.sip_bank ?? 0,
      },
      error: null,
    })
  },
}))

export { supabaseConfigured }
