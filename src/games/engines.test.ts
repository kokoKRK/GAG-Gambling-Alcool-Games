import { describe, expect, it } from 'vitest'
import { createTable, dealInitial, handValue, placeBets, playerHit, playerStand, resolveDealer } from './blackjack'
import { colorOf, settleBets, spin } from './roulette'
import { chipsToSips } from '../lib/sip'

describe('sip conversion', () => {
  it('convertit les pertes en gorgées', () => {
    expect(chipsToSips(0)).toBe(0)
    expect(chipsToSips(1)).toBe(1)
    expect(chipsToSips(25)).toBe(1)
    expect(chipsToSips(26)).toBe(2)
  })
})

describe('blackjack', () => {
  it('calcule As souple/dur', () => {
    expect(handValue([{ suit: '♠', rank: 'A' }, { suit: '♥', rank: '9' }]).total).toBe(20)
    expect(
      handValue([
        { suit: '♠', rank: 'A' },
        { suit: '♥', rank: '9' },
        { suit: '♦', rank: '5' },
      ]).total,
    ).toBe(15)
  })

  it('enchaîne une manche déterministe', () => {
    let rngValues = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.15, 0.25, 0.35]
    const rng = () => {
      const v = rngValues[0] ?? 0.42
      rngValues = rngValues.slice(1)
      return v
    }
    let table = createTable(['a', 'b'], rng)
    table = placeBets(table, { a: 25, b: 25 })
    table = dealInitial(table, rng)
    expect(table.phase).toBe('playing')
    table = playerStand(table)
    if (table.phase === 'playing') table = playerStand(table)
    if (table.phase === 'dealer') table = resolveDealer(table, rng)
    expect(['settled', 'dealer', 'playing']).toContain(table.phase)
  })

  it('hit peut bust', () => {
    let table = createTable(['a'])
    table = {
      ...table,
      phase: 'playing',
      activeSeat: 0,
      seats: [{ playerId: 'a', hand: [{ suit: '♠', rank: 'K' }, { suit: '♥', rank: '9' }], bet: 10, done: false, busted: false, doubled: false, stood: false }],
      dealer: [{ suit: '♦', rank: '7' }, { suit: '♣', rank: '2' }],
      deck: [
        { suit: '♠', rank: '5' },
        { suit: '♦', rank: '2' },
        { suit: '♣', rank: '3' },
      ],
    }
    table = playerHit(table, () => 0)
    expect(table.seats[0].busted).toBe(true)
    expect(handValue(table.seats[0].hand).total).toBeGreaterThan(21)
  })
})

describe('roulette', () => {
  it('colorie 0 en vert', () => {
    expect(colorOf(0)).toBe('green')
    expect(colorOf(1)).toBe('red')
    expect(colorOf(2)).toBe('black')
  })

  it('settle rouge/noir', () => {
    const result = { number: 1, color: 'red' as const }
    const settled = settleBets([{ id: '1', playerId: 'p', kind: 'red', amount: 50 }], result)
    expect(settled[0].delta).toBe(50)
    const lost = settleBets([{ id: '2', playerId: 'p', kind: 'black', amount: 50 }], result)
    expect(lost[0].delta).toBe(-50)
    expect(lost[0].sips).toBeGreaterThan(0)
  })

  it('spin borné 0-36', () => {
    const r = spin(() => 0.999)
    expect(r.number).toBeGreaterThanOrEqual(0)
    expect(r.number).toBeLessThanOrEqual(36)
  })
})
