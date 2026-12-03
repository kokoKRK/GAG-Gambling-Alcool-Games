/**
 * Synchronisation en ligne des tables Blackjack / Poker via `room_matches.state`.
 * Fonctions pures (sans store, sans React) : sérialisation et validation de l'état partagé.
 *
 * Modèle : l'état partagé est un instantané complet de la table + une révision `rev`
 * (incrémentée à chaque coup) + l'auteur `by`. Le dernier écrivain gagne ; un client
 * ignore les instantanés plus anciens que sa révision locale et son propre écho.
 */
import type { BlackjackPhase, BlackjackTable } from '../games/blackjack'
import type { PokerPhase, PokerTable } from '../games/poker'
import type { MatchPhase } from '../store/matchStore'

export interface BlackjackSync {
  rev: number
  by: string
  table: BlackjackTable
  bets: Record<string, number>
}

export interface PokerSync {
  rev: number
  by: string
  table: PokerTable
  startChips: Record<string, number>
}

const BJ_PHASES: readonly string[] = ['betting', 'playing', 'dealer', 'settled']
const PK_PHASES: readonly string[] = [
  'waiting',
  'preflop',
  'flop',
  'turn',
  'river',
  'showdown',
  'settled',
]

export function blackjackMatchPhase(phase: BlackjackPhase): MatchPhase {
  if (phase === 'betting') return 'betting'
  if (phase === 'settled') return 'settled'
  return 'playing'
}

export function pokerMatchPhase(phase: PokerPhase): MatchPhase {
  if (phase === 'waiting') return 'betting'
  if (phase === 'settled') return 'settled'
  if (phase === 'showdown') return 'reveal'
  return 'playing'
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v)

function numberRecord(v: unknown): Record<string, number> {
  if (!isRecord(v)) return {}
  const out: Record<string, number> = {}
  for (const [k, n] of Object.entries(v)) {
    if (typeof n === 'number' && Number.isFinite(n)) out[k] = n
  }
  return out
}

function revOf(v: unknown): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0
}

export function parseBlackjackSync(state: unknown): BlackjackSync | null {
  if (!isRecord(state) || !isRecord(state.table)) return null
  const t = state.table
  if (
    !Array.isArray(t.seats) ||
    !Array.isArray(t.dealer) ||
    !Array.isArray(t.deck) ||
    !Array.isArray(t.results) ||
    typeof t.phase !== 'string' ||
    !BJ_PHASES.includes(t.phase) ||
    typeof t.activeSeat !== 'number'
  ) {
    return null
  }
  // Forme multi-mains (split) : `seats[].hands[].cards`. L'ancienne forme (`seats[].hand`) est refusée.
  const validSeat = (s: unknown): boolean =>
    isRecord(s) &&
    typeof s.playerId === 'string' &&
    typeof s.activeHand === 'number' &&
    Array.isArray(s.hands) &&
    s.hands.every(
      (h) => isRecord(h) && Array.isArray(h.cards) && typeof h.bet === 'number' && Number.isFinite(h.bet),
    )
  if (!t.seats.every(validSeat)) return null
  const validResult = (r: unknown): boolean =>
    isRecord(r) && typeof r.playerId === 'string' && typeof r.handIndex === 'number'
  if (!t.results.every(validResult)) return null
  return {
    rev: revOf(state.rev),
    by: typeof state.by === 'string' ? state.by : '',
    table: {
      ...(t as unknown as BlackjackTable),
      shoeDecks: typeof t.shoeDecks === 'number' && t.shoeDecks >= 1 ? t.shoeDecks : 6,
      reshuffled: t.reshuffled === true,
    },
    bets: numberRecord(state.bets),
  }
}

export function parsePokerSync(state: unknown): PokerSync | null {
  if (!isRecord(state) || !isRecord(state.table)) return null
  const t = state.table
  if (
    !Array.isArray(t.players) ||
    !Array.isArray(t.community) ||
    !Array.isArray(t.deck) ||
    typeof t.phase !== 'string' ||
    !PK_PHASES.includes(t.phase) ||
    typeof t.currentPlayerIndex !== 'number' ||
    typeof t.handNumber !== 'number' ||
    !isRecord(t.config)
  ) {
    return null
  }
  if (!t.players.every((p) => isRecord(p) && typeof p.id === 'string' && Array.isArray(p.hand))) {
    return null
  }
  return {
    rev: revOf(state.rev),
    by: typeof state.by === 'string' ? state.by : '',
    table: t as unknown as PokerTable,
    startChips: numberRecord(state.startChips),
  }
}
