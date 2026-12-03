import { describe, expect, it } from 'vitest'
import { createTable, dealInitial, placeBets } from '../games/blackjack'
import { createPokerTable, startHand } from '../games/poker'
import {
  blackjackMatchPhase,
  parseBlackjackSync,
  parsePokerSync,
  pokerMatchPhase,
} from './matchSync'

const roundTrip = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

describe('matchSync blackjack', () => {
  it('relit un état sérialisé (JSON) sans perte', () => {
    let table = createTable(['a', 'b'])
    table = dealInitial(placeBets(table, { a: 25, b: 50 }))
    const parsed = parseBlackjackSync(
      roundTrip({ rev: 3, by: 'a', table, bets: { a: 25, b: 50 } }),
    )
    expect(parsed?.rev).toBe(3)
    expect(parsed?.by).toBe('a')
    expect(parsed?.table).toEqual(table)
    expect(parsed?.bets).toEqual({ a: 25, b: 50 })
  })

  it('refuse un état vide ou invalide', () => {
    expect(parseBlackjackSync({ version: 1 })).toBeNull()
    expect(parseBlackjackSync(null)).toBeNull()
    expect(parseBlackjackSync({ table: { seats: 1 } })).toBeNull()
  })

  it('associe les phases de table aux phases de match', () => {
    expect(blackjackMatchPhase('betting')).toBe('betting')
    expect(blackjackMatchPhase('dealer')).toBe('playing')
    expect(blackjackMatchPhase('settled')).toBe('settled')
  })
})

describe('matchSync poker', () => {
  it('relit un état sérialisé (JSON) sans perte', () => {
    const base = createPokerTable({
      players: [
        { id: 'a', name: 'A', chips: 500 },
        { id: 'b', name: 'B', chips: 500 },
      ],
      chipsPerSip: 25,
    })
    const table = startHand(base)
    const parsed = parsePokerSync(roundTrip({ rev: 1, by: 'a', table, startChips: { a: 500, b: 500 } }))
    expect(parsed?.table.handNumber).toBe(1)
    expect(parsed?.table.players).toHaveLength(2)
    expect(parsed?.startChips).toEqual({ a: 500, b: 500 })
  })

  it('refuse un état invalide', () => {
    expect(parsePokerSync({ version: 1 })).toBeNull()
    expect(parsePokerSync({ table: { players: [], phase: 'nope' } })).toBeNull()
  })

  it('associe les phases de table aux phases de match', () => {
    expect(pokerMatchPhase('waiting')).toBe('betting')
    expect(pokerMatchPhase('flop')).toBe('playing')
    expect(pokerMatchPhase('showdown')).toBe('reveal')
    expect(pokerMatchPhase('settled')).toBe('settled')
  })
})
