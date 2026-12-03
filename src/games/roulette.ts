import { chipsToSips, DEFAULT_CHIPS_PER_SIP } from '../lib/sip'
import type { RandomFn } from './cards'

export type RouletteColor = 'green' | 'red' | 'black'

export type BetKind =
  | 'straight'
  | 'red'
  | 'black'
  | 'odd'
  | 'even'
  | 'low'
  | 'high'
  | 'dozen'
  | 'column'

export interface RouletteBet {
  id: string
  playerId: string
  kind: BetKind
  amount: number
  /** Pour straight: 0-36 ; dozen/column: 1|2|3 */
  value?: number
}

export interface SpinResult {
  number: number
  color: RouletteColor
}

export interface RouletteSettlement {
  playerId: string
  delta: number
  sips: number
}

const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])

export function colorOf(n: number): RouletteColor {
  if (n === 0) return 'green'
  return REDS.has(n) ? 'red' : 'black'
}

export function spin(random: RandomFn = Math.random): SpinResult {
  const number = Math.floor(random() * 37)
  return { number, color: colorOf(number) }
}

function columnHit(column: number, n: number): boolean {
  if (n === 0) return false
  if (column === 1) return n % 3 === 1
  if (column === 2) return n % 3 === 2
  return n % 3 === 0
}

function payoutMultiplier(bet: RouletteBet, result: SpinResult): number {
  const n = result.number
  switch (bet.kind) {
    case 'straight':
      return bet.value === n ? 36 : 0
    case 'red':
      return result.color === 'red' ? 2 : 0
    case 'black':
      return result.color === 'black' ? 2 : 0
    case 'odd':
      return n !== 0 && n % 2 === 1 ? 2 : 0
    case 'even':
      return n !== 0 && n % 2 === 0 ? 2 : 0
    case 'low':
      return n >= 1 && n <= 18 ? 2 : 0
    case 'high':
      return n >= 19 && n <= 36 ? 2 : 0
    case 'dozen': {
      const d = bet.value ?? 1
      const min = (d - 1) * 12 + 1
      const max = d * 12
      return n >= min && n <= max ? 3 : 0
    }
    case 'column':
      return columnHit(bet.value ?? 1, n) ? 3 : 0
    default:
      return 0
  }
}

export function settleBets(
  bets: RouletteBet[],
  result: SpinResult,
  chipsPerSip = DEFAULT_CHIPS_PER_SIP,
): RouletteSettlement[] {
  const byPlayer = new Map<string, number>()

  for (const bet of bets) {
    const mult = payoutMultiplier(bet, result)
    const delta = mult > 0 ? bet.amount * (mult - 1) : -bet.amount
    byPlayer.set(bet.playerId, (byPlayer.get(bet.playerId) ?? 0) + delta)
  }

  return [...byPlayer.entries()].map(([playerId, delta]) => ({
    playerId,
    delta,
    sips: delta < 0 ? chipsToSips(-delta, chipsPerSip) : 0,
  }))
}

export function betId(): string {
  return Math.random().toString(36).slice(2, 9)
}
