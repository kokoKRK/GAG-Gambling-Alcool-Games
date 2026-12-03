import { create } from 'zustand'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { patchRoomLocal, useRoomStore } from './roomStore'
import { usePartyStore } from './partyStore'

export type MatchGame = 'blackjack' | 'roulette' | 'poker'
export type MatchPhase = 'lobby' | 'betting' | 'playing' | 'reveal' | 'settled'

export interface Match {
  game: MatchGame
  phase: MatchPhase
  state: Record<string, unknown>
}

interface MatchStore {
  /** Partie partagée du salon courant (null = aucune table lancée). */
  match: Match | null
  busy: boolean
  error: string | null
  startMatch: (game: MatchGame) => Promise<boolean>
  /** `null` = conserver la valeur actuelle côté serveur. */
  patchState: (phase: MatchPhase | null, state: Record<string, unknown> | null) => Promise<boolean>
  endMatch: () => Promise<boolean>
  refresh: () => Promise<void>
  clearError: () => void
  /** Miroir à plat de match (compat. tables existantes). */
  game: MatchGame | null
  phase: MatchPhase | null
  state: Record<string, unknown>
  /** Compat : le suivi realtime est global ; relit la partie (l'hôte la crée si absente). */
  connect: (roomId: string, isHost: boolean, game: MatchGame) => Promise<void>
  disconnect: () => void
  patch: (phase: MatchPhase, state: Record<string, unknown>) => Promise<boolean>
}

const NO_ROOM = 'Aucun salon actif.'
const PHASES: readonly MatchPhase[] = ['lobby', 'betting', 'playing', 'reveal', 'settled']
const GAMES: readonly MatchGame[] = ['blackjack', 'roulette', 'poker']

let channel: RealtimeChannel | null = null
let boundRoomId: string | null = null

export function toMatch(row: unknown): Match | null {
  if (!row || typeof row !== 'object') return null
  const r = row as Record<string, unknown>
  if (!GAMES.includes(r.game as MatchGame)) return null
  const phase = PHASES.includes(r.phase as MatchPhase) ? (r.phase as MatchPhase) : 'lobby'
  const state =
    r.state && typeof r.state === 'object' && !Array.isArray(r.state)
      ? (r.state as Record<string, unknown>)
      : {}
  return { game: r.game as MatchGame, phase, state }
}

function errText(e: { message: string } | null | undefined, fallback: string): string {
  return e?.message ? `${fallback} (${e.message})` : fallback
}

function stopChannel(): void {
  if (channel && supabase) void supabase.removeChannel(channel)
  channel = null
}

function bind(roomId: string | null): void {
  if (roomId === boundRoomId) return
  boundRoomId = roomId
  stopChannel()
  useMatchStore.setState({ match: null, error: null })
  if (!roomId || !supabase) return
  channel = supabase
    .channel(`gag-match-${roomId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'room_matches', filter: `room_id=eq.${roomId}` },
      (payload) => {
        if (boundRoomId !== roomId) return
        if (payload.eventType === 'DELETE') {
          useMatchStore.setState({ match: null })
          return
        }
        useMatchStore.setState({ match: toMatch(payload.new) })
      },
    )
    .subscribe((status) => {
      // Une fois abonné, on récupère l'état courant (évite de rater un INSERT antérieur)
      if (status === 'SUBSCRIBED') void useMatchStore.getState().refresh()
    })
  void useMatchStore.getState().refresh()
}

export const useMatchStore = create<MatchStore>((set, get) => ({
  match: null,
  game: null,
  phase: null,
  state: {},

  connect: async (roomId, isHost, game) => {
    if (useRoomStore.getState().room?.id !== roomId) return
    await get().refresh()
    if (!get().match && isHost) await get().startMatch(game)
  },
  disconnect: () => {},
  patch: (phase, state) => get().patchState(phase, state),
  busy: false,
  error: null,

  clearError: () => set({ error: null }),

  refresh: async () => {
    const room = useRoomStore.getState().room
    if (!supabase || !room) return
    const { data, error } = await supabase
      .from('room_matches')
      .select('game, phase, state')
      .eq('room_id', room.id)
      .maybeSingle()
    if (useRoomStore.getState().room?.id !== room.id) return
    if (error) {
      set({ error: errText(error, 'Table partagée indisponible') })
      return
    }
    set({ match: toMatch(data) })
  },

  startMatch: async (game) => {
    const room = useRoomStore.getState().room
    if (!supabase || !room) {
      set({ error: NO_ROOM })
      return false
    }
    set({ busy: true, error: null })
    try {
      const { data, error } = await supabase.rpc('start_match', {
        p_room_id: room.id,
        p_game: game,
      })
      if (error) {
        set({ error: errText(error, 'Impossible de lancer la table') })
        return false
      }
      set({ match: toMatch(data) ?? { game, phase: 'betting', state: { version: 1 } } })
      patchRoomLocal({ status: 'playing' })
      return true
    } finally {
      set({ busy: false })
    }
  },

  patchState: async (phase, state) => {
    const room = useRoomStore.getState().room
    if (!supabase || !room) {
      set({ error: NO_ROOM })
      return false
    }
    const { data, error } = await supabase.rpc('patch_match_state', {
      p_room_id: room.id,
      p_phase: phase,
      p_state: state,
    })
    if (error) {
      set({ error: errText(error, 'Synchronisation de la table impossible') })
      return false
    }
    const next = toMatch(data)
    if (next) set({ match: next })
    return true
  },

  endMatch: async () => {
    const room = useRoomStore.getState().room
    if (!supabase || !room) {
      set({ error: NO_ROOM })
      return false
    }
    set({ busy: true, error: null })
    try {
      const { error } = await supabase.rpc('end_match', { p_room_id: room.id })
      if (error) {
        set({ error: errText(error, 'Impossible de revenir au salon') })
        return false
      }
      set({ match: null })
      patchRoomLocal({ status: 'open' })
      return true
    } finally {
      set({ busy: false })
    }
  },
}))

// Suit le salon courant : (ré)abonnement realtime à room_matches
useRoomStore.subscribe((state, prev) => {
  if (state.room?.id !== prev.room?.id) {
    bind(state.room?.id ?? null)
  } else if (
    state.room?.status === 'playing' &&
    prev.room?.status !== 'playing' &&
    !useMatchStore.getState().match
  ) {
    // Statut « en jeu » sans événement match reçu → on resynchronise
    void useMatchStore.getState().refresh()
  }
})

// Miroir à plat de match
useMatchStore.subscribe((s, prev) => {
  if (s.match === prev.match) return
  useMatchStore.setState({
    game: s.match?.game ?? null,
    phase: s.match?.phase ?? null,
    state: s.match?.state ?? {},
  })
})

// Fin de table (ou salon quitté) → on restaure les joueurs locaux et on sort de la table
useMatchStore.subscribe((state, prev) => {
  if (!prev.match || state.match) return
  const party = usePartyStore.getState()
  if (!party.onlineMode) return
  const wasOnTable = party.screen === 'table'
  party.exitOnlineParty()
  if (wasOnTable) party.setScreen('online')
  usePartyStore.setState({ activeGame: 'lobby' })
})

// Salon déjà présent à l'import (ex. rechargement à chaud)
bind(useRoomStore.getState().room?.id ?? null)
