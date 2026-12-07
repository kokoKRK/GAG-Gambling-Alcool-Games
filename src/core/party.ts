/**
 * État de la soirée, côté TV (la TV est l'autorité) : joueurs, gorgées,
 * réglages, écran affiché. Sauvegardé dans le navigateur de la TV.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  applyResults,
  giveSips,
  MAX_PLAYERS,
  pickColor,
  rebuy,
  START_STOCK,
  uniqueName,
  type RebuyKind,
  type Player,
  type SipEvent,
  type SipResult,
} from './sips'

export type GameId = 'blackjack' | 'roulette' | 'poker'
export type Screen = 'lobby' | GameId | 'recap'

export const GAMES: Record<GameId, { name: string; emoji: string; min: number; pitch: string }> = {
  blackjack: { name: 'Blackjack', emoji: '21', min: 1, pitch: 'Bats le croupier sans dépasser 21.' },
  roulette: { name: 'Roulette', emoji: '36', min: 1, pitch: 'Rouge, noir, douzaine ou numéro plein.' },
  poker: { name: 'Poker', emoji: 'A♠', min: 2, pitch: "Texas Hold'em, cartes cachées sur ton téléphone." },
}

export const BET_LIMITS = [3, 5, 10] as const

interface Settings {
  /** Mise maximale par manche (gorgées). */
  maxBet: number
}

/** Fin de manche : le tableau des scores s'affiche à `showAt`, jusqu'à la manche suivante. */
export interface RoundBoard {
  /** Les événements d'id > fromEvent appartiennent à cette manche (pertes + gorgées reçues). */
  fromEvent: number
  showAt: number
}

/** Délai entre la fin d'une manche et l'apparition du tableau des scores. */
export const SCOREBOARD_DELAY_MS = 5000

interface PartyState {
  ageOk: boolean
  board: RoundBoard | null
  /** Le jeu passe à la manche suivante : on range le tableau des scores. */
  endRound: () => void
  screen: Screen
  players: Player[]
  settings: Settings
  events: SipEvent[]
  confirmAge: () => void
  go: (screen: Screen) => void
  /** Assoit un joueur (téléphone). Renvoie une raison de refus, sinon null. */
  addPlayer: (id: string, name: string) => string | null
  removePlayer: (id: string) => void
  applyRound: (results: SipResult[]) => void
  give: (from: string, to: string) => boolean
  /** Réserve vide : 10 gorgées contre 5 shots ou un cul sec. */
  rebuy: (pid: string, how: RebuyKind) => boolean
  /** Distribue au hasard ce qu'un joueur n'a pas donné (téléphone éteint…). */
  giveRandomly: (from: string) => void
  setMaxBet: (n: number) => void
  newParty: () => void
}

let eventId = 0
const pushEvents = (events: SipEvent[], add: SipEvent[]) => [...events, ...add].slice(-300)

export const usePartyStore = create<PartyState>()(
  persist(
    (set, get) => ({
      ageOk: false,
      board: null,
      screen: 'lobby',
      players: [],
      settings: { maxBet: 5 },
      events: [],

      confirmAge: () => set({ ageOk: true }),
      go: (screen) => set({ screen, board: null }),
      endRound: () => set({ board: null }),

      addPlayer: (id, name) => {
        const { players } = get()
        if (players.some((p) => p.id === id)) return null
        if (players.length >= MAX_PLAYERS) return `La table est pleine (${MAX_PLAYERS} joueurs).`
        const player: Player = {
          id,
          name: uniqueName(players, name),
          color: pickColor(players),
          drunk: 0,
          given: 0,
          toGive: 0,
          stock: START_STOCK,
          rebuys: 0,
        }
        set({ players: [...players, player] })
        return null
      },

      removePlayer: (id) => set((s) => ({ players: s.players.filter((p) => p.id !== id) })),

      applyRound: (results) => {
        const at = Date.now()
        const board: RoundBoard = { fromEvent: eventId, showAt: at + SCOREBOARD_DELAY_MS }
        const add: SipEvent[] = []
        const solo = get().players.length < 2
        for (const r of results) {
          if (r.drink > 0) add.push({ id: ++eventId, at, kind: 'drink', pid: r.pid, n: r.drink, reason: r.reason })
          if (r.win > 0 && !solo) add.push({ id: ++eventId, at, kind: 'win', pid: r.pid, n: r.win, reason: r.reason })
        }
        set((s) => ({ players: applyResults(s.players, results), events: pushEvents(s.events, add), board }))
      },

      give: (from, to) => {
        const next = giveSips(get().players, from, to, 1)
        if (!next) return false
        const ev: SipEvent = { id: ++eventId, at: Date.now(), kind: 'give', pid: from, to, n: 1 }
        set((s) => ({ players: next, events: pushEvents(s.events, [ev]) }))
        return true
      },

      rebuy: (pid, how) => {
        const next = rebuy(get().players, pid)
        if (!next) return false
        const ev: SipEvent = { id: ++eventId, at: Date.now(), kind: 'rebuy', pid, how, n: START_STOCK }
        set((s) => ({ players: next, events: pushEvents(s.events, [ev]) }))
        return true
      },

      giveRandomly: (from) => {
        for (;;) {
          const { players } = get()
          const giver = players.find((p) => p.id === from)
          const others = players.filter((p) => p.id !== from)
          if (!giver || giver.toGive <= 0 || others.length === 0) return
          const to = others[Math.floor(Math.random() * others.length)]
          if (!get().give(from, to.id)) return
        }
      },

      setMaxBet: (n) => set((s) => ({ settings: { ...s.settings, maxBet: n } })),

      newParty: () =>
        set((s) => ({
          players: s.players.map((p) => ({ ...p, drunk: 0, given: 0, toGive: 0, stock: START_STOCK, rebuys: 0 })),
          events: [],
          board: null,
          screen: 'lobby',
        })),
    }),
    {
      name: 'gag-party-v2',
      version: 1,
      // v0 → v1 : réserve de 10 gorgées par joueur
      migrate: (old) => {
        const s = old as { players?: Player[] }
        return { ...s, players: (s.players ?? []).map((p) => ({ ...p, stock: p.stock ?? START_STOCK, rebuys: p.rebuys ?? 0 })) } as never
      },
      partialize: (s) => ({ ageOk: s.ageOk, players: s.players, settings: s.settings }),
    },
  ),
)
