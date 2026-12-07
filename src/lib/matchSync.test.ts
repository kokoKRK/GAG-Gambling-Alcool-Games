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

  it('relit une table splittée (plusieurs mains, sabot, résultats par main)', () => {
    let table = createTable(['a'])
    table = dealInitial(placeBets(table, { a: 25 }))
    const first = table.seats[0].hands[0]
    table = {
      ...table,
      seats: [
        {
          ...table.seats[0],
          hands: [
            { ...first, cards: [{ suit: '♠', rank: '8' }, { suit: '♥', rank: '3' }], fromSplit: true },
            { ...first, cards: [{ suit: '♦', rank: '8' }, { suit: '♣', rank: '2' }], fromSplit: true },
          ],
        },
      ],
      results: [
        { playerId: 'a', handIndex: 0, bet: 25, delta: 25, outcome: 'win', sips: 0 },
        { playerId: 'a', handIndex: 1, bet: 25, delta: -25, outcome: 'lose', sips: 1 },
      ],
    }
    const parsed = parseBlackjackSync(roundTrip({ rev: 1, by: 'a', table, bets: { a: 25 } }))
    expect(parsed?.table.seats[0].hands).toHaveLength(2)
    expect(parsed?.table.deck).toHaveLength(table.deck.length)
    expect(parsed?.table.shoeDecks).toBe(6)
    expect(parsed?.table.results.map((r) => r.handIndex)).toEqual([0, 1])
  })

  it('refuse l’ancienne forme à une seule main par siège', () => {
    const table = createTable(['a'])
    const legacy = {
      ...table,
      seats: [{ playerId: 'a', hand: [], bet: 10, done: false }],
    }
    expect(parseBlackjackSync({ rev: 1, by: 'a', table: legacy, bets: {} })).toBeNull()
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
