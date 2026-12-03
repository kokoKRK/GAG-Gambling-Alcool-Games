import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type GameId = 'lobby' | 'blackjack' | 'roulette' | 'poker'

export interface Player {
  id: string
  name: string
  chips: number
  totalSips: number
  color: string
}

export interface SipEvent {
  id: string
  at: number
  playerId: string
  sips: number
  reason: string
}

export type Screen = 'age-gate' | 'home' | 'lobby' | 'table'

interface PartyState {
  ageVerified: boolean
  screen: Screen
  activeGame: GameId
  players: Player[]
  startingChips: number
  chipsPerSip: number
  lastPenalty: { playerId: string; sips: number; reason: string } | null
  penaltyQueue: { playerId: string; sips: number; reason: string }[]
  sipHistory: SipEvent[]
  verifyAge: () => void
  setScreen: (screen: Screen) => void
  setActiveGame: (game: GameId) => void
  addPlayer: (name: string) => void
  removePlayer: (id: string) => void
  resetBankrolls: () => void
  applyChipDelta: (playerId: string, delta: number, reason?: string) => void
  clearPenalty: () => void
  setStartingChips: (n: number) => void
  setChipsPerSip: (n: number) => void
  clearSipHistory: () => void
}

const PLAYER_COLORS = ['#c9a227', '#c45c4a', '#3d9b6a', '#6ea8d9', '#d4a574', '#b07cc6', '#e8e0c8', '#7ec8a3']

function uid() {
  return Math.random().toString(36).slice(2, 10)
}

export const usePartyStore = create<PartyState>()(
  persist(
    (set, get) => ({
      ageVerified: false,
      screen: 'age-gate',
      activeGame: 'lobby',
      players: [],
      startingChips: 500,
      chipsPerSip: 25,
      lastPenalty: null,
      penaltyQueue: [],
      sipHistory: [],

      verifyAge: () => set({ ageVerified: true, screen: 'home' }),

      setScreen: (screen) => set({ screen }),

      setActiveGame: (game) =>
        set({
          activeGame: game,
          screen: game === 'lobby' ? 'lobby' : 'table',
        }),

      addPlayer: (name) => {
        const trimmed = name.trim().slice(0, 16)
        if (!trimmed) return
        const { players, startingChips } = get()
        if (players.length >= 8) return
        if (players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) return
        set({
          players: [
            ...players,
            {
              id: uid(),
              name: trimmed,
              chips: startingChips,
              totalSips: 0,
              color: PLAYER_COLORS[players.length % PLAYER_COLORS.length],
            },
          ],
        })
      },

      removePlayer: (id) =>
        set({ players: get().players.filter((p) => p.id !== id) }),

      resetBankrolls: () => {
        const { startingChips } = get()
        set({
          players: get().players.map((p) => ({ ...p, chips: startingChips, totalSips: 0 })),
          lastPenalty: null,
          penaltyQueue: [],
          sipHistory: [],
        })
      },

      applyChipDelta: (playerId, delta, reason = 'Résultat de manche') => {
        const state = get()
        let penalty: { playerId: string; sips: number; reason: string } | undefined
        const players = state.players.map((p) => {
          if (p.id !== playerId) return p
          const lost = delta < 0 ? Math.min(p.chips, -delta) : 0
          const nextChips = Math.max(0, p.chips + delta)
          let totalSips = p.totalSips
          if (lost > 0) {
            const sips = Math.max(1, Math.ceil(lost / state.chipsPerSip))
            totalSips += sips
            penalty = { playerId, sips, reason }
          }
          return { ...p, chips: nextChips, totalSips }
        })

        if (!penalty) {
          set({ players })
          return
        }

        const historyEntry: SipEvent = {
          id: uid(),
          at: Date.now(),
          playerId: penalty.playerId,
          sips: penalty.sips,
          reason: penalty.reason,
        }
        const sipHistory = [historyEntry, ...state.sipHistory].slice(0, 40)

        if (!state.lastPenalty) {
          set({ players, lastPenalty: penalty, penaltyQueue: state.penaltyQueue, sipHistory })
        } else {
          set({ players, penaltyQueue: [...state.penaltyQueue, penalty], sipHistory })
        }
      },

      clearPenalty: () => {
        const queue = [...get().penaltyQueue]
        const next = queue.shift() ?? null
        set({ lastPenalty: next, penaltyQueue: queue })
      },

      setStartingChips: (n) => set({ startingChips: Math.max(50, Math.min(5000, n)) }),

      setChipsPerSip: (n) => set({ chipsPerSip: Math.max(5, Math.min(200, Math.floor(n) || 25)) }),

      clearSipHistory: () => set({ sipHistory: [] }),
    }),
    {
      name: 'gag-party-v1',
      partialize: (s) => ({
        ageVerified: s.ageVerified,
        players: s.players,
        startingChips: s.startingChips,
        chipsPerSip: s.chipsPerSip,
        sipHistory: s.sipHistory,
      }),
    },
  ),
)
