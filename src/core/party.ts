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
  canRequest,
  rebuy,
  requestTokens,
  START_STOCK,
  uniqueName,
  type Player,
  type RebuyRequest,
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
  /** Le même joueur revient avec un nouveau téléphone (ou un navigateur vidé) : il garde tout. */
  replacePlayerId: (from: string, to: string) => void
  applyRound: (results: SipResult[]) => void
  give: (from: string, to: string) => boolean
  /** Demandes de rachat de jetons, en attente de validation par le chef (non sauvegardées). */
  requests: RebuyRequest[]
  /** Demande au chef : `sips` gorgées (+1 jeton chacune) et `shots` shots (+3 jetons chacun). */
  requestRebuy: (pid: string, sips: number, shots: number) => boolean
  cancelRebuy: (pid: string) => void
  /** Le chef a vu le joueur boire : les jetons sont crédités. */
  approveRebuy: (pid: string) => boolean
  denyRebuy: (pid: string) => void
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
      requests: [],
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
          shots: 0,
        }
        set({ players: [...players, player] })
        return null
      },

      replacePlayerId: (from, to) =>
        set((s) => {
          if (from === to || !s.players.some((p) => p.id === from) || s.players.some((p) => p.id === to)) return {}
          const swap = (id: string) => (id === from ? to : id)
          return {
            players: s.players.map((p) => (p.id === from ? { ...p, id: to } : p)),
            events: s.events.map((e) => (e.kind === 'give' ? { ...e, pid: swap(e.pid), to: swap(e.to) } : { ...e, pid: swap(e.pid) })),
            requests: s.requests.map((r) => ({ ...r, pid: swap(r.pid) })),
          }
        }),

      removePlayer: (id) =>
        set((s) => ({ players: s.players.filter((p) => p.id !== id), requests: s.requests.filter((r) => r.pid !== id) })),

      applyRound: (results) => {
        const at = Date.now()
        const board: RoundBoard = { fromEvent: eventId, showAt: at + SCOREBOARD_DELAY_MS }
        const add: SipEvent[] = []
        // Seul à table, le gain est affiché mais il n'y a personne à qui le distribuer
        for (const r of results) {
          if (r.drink > 0) add.push({ id: ++eventId, at, kind: 'drink', pid: r.pid, n: r.drink, reason: r.reason })
          if (r.win > 0) add.push({ id: ++eventId, at, kind: 'win', pid: r.pid, n: r.win, reason: r.reason })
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

      requestRebuy: (pid, sips, shots) => {
        const { players, requests } = get()
        const p = players.find((x) => x.id === pid)
        if (!p || !canRequest(p, sips, shots)) return false
        const req: RebuyRequest = { pid, sips, shots }
        set({ requests: [...requests.filter((r) => r.pid !== pid), req] })
        return true
      },

      cancelRebuy: (pid) => set((s) => ({ requests: s.requests.filter((r) => r.pid !== pid) })),

      approveRebuy: (pid) => {
        const { players, requests } = get()
        const req = requests.find((r) => r.pid === pid)
        if (!req) return false
        const next = rebuy(players, req)
        const rest = requests.filter((r) => r.pid !== pid)
        if (!next) {
          set({ requests: rest })
          return false
        }
        const ev: SipEvent = { id: ++eventId, at: Date.now(), kind: 'rebuy', pid, sips: req.sips, shots: req.shots, n: requestTokens(req) }
        set((s) => ({ players: next, requests: rest, events: pushEvents(s.events, [ev]) }))
        return true
      },

      denyRebuy: (pid) => set((s) => ({ requests: s.requests.filter((r) => r.pid !== pid) })),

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
          players: s.players.map((p) => ({ ...p, drunk: 0, given: 0, toGive: 0, stock: START_STOCK, rebuys: 0, shots: 0 })),
          events: [],
          requests: [],
          board: null,
          screen: 'lobby',
        })),
    }),
    {
      name: 'gag-party-v2',
      version: 2,
      // v0 → v1 : 10 jetons par joueur ; v1 → v2 : shots bus pour racheter des jetons
      migrate: (old) => {
        const s = old as { players?: Player[] }
        return {
          ...s,
          players: (s.players ?? []).map((p) => ({ ...p, stock: p.stock ?? START_STOCK, rebuys: p.rebuys ?? 0, shots: p.shots ?? 0 })),
        } as never
      },
      partialize: (s) => ({ ageOk: s.ageOk, players: s.players, settings: s.settings }),
    },
  ),
)
