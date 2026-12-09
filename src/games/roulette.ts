/**
 * Roulette européenne en gorgées (moteur pur, sans UI).
 *
 * Gains (à distribuer) : chances simples ×1, douzaine ×2, numéro plein ×5,
 * plafonnés à `WIN_CAP` gorgées par joueur et par tour. Mise perdue = gorgées bues.
 * Le zéro fait perdre toutes les chances simples et les douzaines.
 */
import { randomInt, type RandomFn } from './cards'

export type RouletteBet =
  | { kind: 'red' | 'black' | 'even' | 'odd' | 'low' | 'high' }
  | { kind: 'dozen'; d: 1 | 2 | 3 }
  | { kind: 'number'; n: number }

export interface PlacedBet {
  pid: string
  bet: RouletteBet
  stake: number
}

export const WIN_CAP = 15

/** Ordre des cases sur une roue européenne (pour l'animation). */
export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29,
  7, 28, 12, 35, 3, 26,
]

export const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])

export function colorOf(n: number): 'red' | 'black' | 'green' {
  if (n === 0) return 'green'
  return RED_NUMBERS.has(n) ? 'red' : 'black'
}

export function multiplier(bet: RouletteBet): number {
  if (bet.kind === 'number') return 5
  if (bet.kind === 'dozen') return 2
  return 1
}

export function wins(bet: RouletteBet, n: number): boolean {
  if (bet.kind === 'number') return bet.n === n
  if (n === 0) return false
  switch (bet.kind) {
    case 'red':
      return RED_NUMBERS.has(n)
    case 'black':
      return !RED_NUMBERS.has(n)
    case 'even':
      return n % 2 === 0
    case 'odd':
      return n % 2 === 1
    case 'low':
      return n <= 18
    case 'high':
      return n >= 19
    case 'dozen':
      return Math.ceil(n / 12) === bet.d
  }
}

export function betLabel(bet: RouletteBet): string {
  switch (bet.kind) {
    case 'red':
      return 'Rouge'
    case 'black':
      return 'Noir'
    case 'even':
      return 'Pair'
    case 'odd':
      return 'Impair'
    case 'low':
      return '1–18'
    case 'high':
      return '19–36'
    case 'dozen':
      return `${bet.d === 1 ? '1re' : `${bet.d}e`} douzaine`
    case 'number':
      return `N° ${bet.n}`
  }
}

/** Identifiant stable d'une case de mise (« red », « dozen-2 », « number-17 »). */
export function betKey(bet: RouletteBet): string {
  if (bet.kind === 'dozen') return `dozen-${bet.d}`
  if (bet.kind === 'number') return `number-${bet.n}`
  return bet.kind
}

export function parseBetKey(key: string): RouletteBet | null {
  if (['red', 'black', 'even', 'odd', 'low', 'high'].includes(key)) return { kind: key } as RouletteBet
  const dz = /^dozen-([123])$/.exec(key)
  if (dz) return { kind: 'dozen', d: Number(dz[1]) as 1 | 2 | 3 }
  const nb = /^number-(\d{1,2})$/.exec(key)
  if (nb && Number(nb[1]) <= 36) return { kind: 'number', n: Number(nb[1]) }
  return null
}

export function spinWheel(random: RandomFn = Math.random): number {
  return randomInt(37, random)
}

export interface RouletteOutcome {
  pid: string
  staked: number
  drink: number
  win: number
  hits: string[]
}

/** Règle un tour : pour chaque joueur, gorgées bues (mises perdues) et à distribuer (gains). */
export function settleRoulette(bets: readonly PlacedBet[], n: number): RouletteOutcome[] {
  const byPlayer = new Map<string, RouletteOutcome>()
  for (const b of bets) {
    const o = byPlayer.get(b.pid) ?? { pid: b.pid, staked: 0, drink: 0, win: 0, hits: [] }
    o.staked += b.stake
    if (wins(b.bet, n)) {
      o.win += b.stake * multiplier(b.bet)
      o.hits.push(betLabel(b.bet))
    } else {
      o.drink += b.stake
    }
    byPlayer.set(b.pid, o)
  }
  return [...byPlayer.values()].map((o) => ({ ...o, win: Math.min(o.win, WIN_CAP) }))
}
