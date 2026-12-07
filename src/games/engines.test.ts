import { describe, expect, it } from 'vitest'
import {
  activeHandOf,
  advancePlay,
  canDouble,
  canSplit,
  createShoe,
  createTable,
  dealInitial,
  handValue,
  MAX_HANDS,
  placeBets,
  playerDouble,
  playerHit,
  playerSplit,
  playerStand,
  resolveDealer,
  SHOE_RESHUFFLE_AT,
  shoeCount,
  type BlackjackHand,
  type BlackjackTable,
} from './blackjack'
import type { Card, Rank } from './cards'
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
    expect(table.seats[0].hands[0].cards.length).toBe(2)
    expect(table.seats[1].hands[0].cards.length).toBe(0)
    expect(table.dealer).toHaveLength(2)
    table = playerStand(table)
    if (table.phase === 'playing') {
      expect(table.seats[1].hands[0].cards.length).toBe(2)
      table = playerStand(table)
    }
    if (table.phase === 'dealer') table = resolveDealer(table, rng)
    expect(['settled', 'dealer', 'playing']).toContain(table.phase)
  })

  it('donne croupier avant le 1er joueur ; BJ naturel ne saute pas l’UI', () => {
    // Sabot ≥ seuil de coupe : croupier 7+2, joueur A+K
    const pad = Array.from({ length: 80 }, () => card('4'))
    const shoe = [card('7'), card('2'), card('A'), card('K'), ...pad]
    let table = createTable(['a', 'b'], Math.random, shoe)
    table = placeBets(table, { a: 5, b: 5 })
    table = dealInitial(table, () => 0)
    expect(table.dealer.map((c) => c.rank)).toEqual(['7', '2'])
    expect(table.seats[0].hands[0].cards.map((c) => c.rank)).toEqual(['A', 'K'])
    expect(table.seats[1].hands[0].cards).toHaveLength(0)
    expect(table.message).toBe('BLACKJACK !')
    expect(table.phase).toBe('playing')
    expect(table.activeSeat).toBe(0)
  })

  it('hit peut bust sans avancer tout de suite', () => {
    let table = createTable(['a'])
    table = {
      ...table,
      phase: 'playing',
      activeSeat: 0,
      seats: [{ playerId: 'a', bet: 10, activeHand: 0, hands: [hand(['K', '9'], 10)] }],
      dealer: [
        { suit: '♦', rank: '7' },
        { suit: '♣', rank: '2' },
      ],
      deck: [
        { suit: '♠', rank: '5' },
        { suit: '♦', rank: '2' },
        { suit: '♣', rank: '3' },
      ],
    }
    table = playerHit(table, () => 0)
    expect(table.seats[0].hands[0].busted).toBe(true)
    expect(table.phase).toBe('playing')
    expect(table.message).toBe('Bust !')
    expect(handValue(table.seats[0].hands[0].cards).total).toBeGreaterThan(21)
  })

  it('crée un sabot de 6 jeux mélangé', () => {
    const shoe = createShoe(6)
    expect(shoe).toHaveLength(312)
    expect(shoe.filter((c) => c.rank === 'A' && c.suit === '♠')).toHaveLength(6)
    expect(shoeCount(createTable(['a']))).toBe(312)
  })

  it('conserve le sabot entre manches et le remélange sous le seuil de coupe', () => {
    let table = createTable(['a'])
    table = dealInitial(placeBets(table, { a: 10 }))
    expect(table.reshuffled).toBe(false)
    expect(shoeCount(table)).toBe(312 - 4)

    const lowShoe = createTable(['a'], Math.random, createShoe(6).slice(0, SHOE_RESHUFFLE_AT - 1))
    const dealt = dealInitial(placeBets(lowShoe, { a: 10 }))
    expect(dealt.reshuffled).toBe(true)
    expect(shoeCount(dealt)).toBe(312 - 4)
  })
})

const card = (rank: Rank, suit: Card['suit'] = '♠'): Card => ({ rank, suit })

function hand(ranks: Rank[], bet: number, extra: Partial<BlackjackHand> = {}): BlackjackHand {
  return {
    cards: ranks.map((r) => card(r)),
    bet,
    done: false,
    busted: false,
    doubled: false,
    stood: false,
    fromSplit: false,
    splitAces: false,
    ...extra,
  }
}

function playing(
  hands: BlackjackHand[][],
  deckRanks: Rank[],
  dealer: Rank[] = ['10', '7'],
): BlackjackTable {
  return {
    ...createTable(hands.map((_, i) => `p${i}`)),
    phase: 'playing',
    activeSeat: 0,
    seats: hands.map((h, i) => ({ playerId: `p${i}`, bet: h[0].bet, activeHand: 0, hands: h })),
    dealer: dealer.map((r) => card(r, '♦')),
    deck: deckRanks.map((r) => card(r, '♣')),
  }
}

describe('blackjack split', () => {
  it('split sépare sans piocher (1 carte par main)', () => {
    let table = playing([[hand(['8', '8'], 20)]], ['3', '2', '9'])
    expect(canSplit(table)).toBe(true)
    table = playerSplit(table)
    const hands = table.seats[0].hands
    expect(hands).toHaveLength(2)
    expect(hands.map((h) => h.bet)).toEqual([20, 20])
    expect(hands[0].cards.map((c) => c.rank)).toEqual(['8'])
    expect(hands[1].cards.map((c) => c.rank)).toEqual(['8'])
    expect(hands.every((h) => h.fromSplit && !h.done)).toBe(true)
    expect(table.seats[0].activeHand).toBe(0)
    expect(table.phase).toBe('playing')
    expect(canDouble(table)).toBe(true)
  })

  it('après split : hit puis re-split sur le même joueur', () => {
    let table = playing([[hand(['8', '8'], 10)], [hand(['9', '7'], 10)]], ['8', '3', '2', '4', '5'])
    table = playerSplit(table) // [8] | [8]
    expect(table.activeSeat).toBe(0)
    expect(canSplit(table)).toBe(false) // 1 carte : pas encore
    table = playerHit(table) // [8,8] | [8]
    expect(canSplit(table)).toBe(true)
    table = playerSplit(table) // 3 mains
    expect(table.activeSeat).toBe(0)
    expect(table.seats[0].hands).toHaveLength(3)
    expect(table.phase).toBe('playing')
  })

  it('autorise le split de deux cartes valant 10 (10 + K)', () => {
    expect(canSplit(playing([[hand(['10', 'K'], 10)]], ['2', '3']))).toBe(true)
    expect(canSplit(playing([[hand(['9', 'K'], 10)]], ['2', '3']))).toBe(false)
    expect(canSplit(playing([[hand(['8', '8', '2'], 10)]], ['2', '3']))).toBe(false)
  })

  it('plafonne à 4 mains par joueur', () => {
    let table = playing([[hand(['8', '8'], 10)]], ['8', '8', '8', '8', '8', '8', '2', '3'])
    table = playerSplit(table) // [8]|[8]
    table = playerHit(table) // [8,8]|[8]
    table = playerSplit(table) // 3
    // active on first 1-card hand — hit then split again
    table = playerHit(table)
    table = playerSplit(table)
    expect(table.seats[0].hands.length).toBeGreaterThanOrEqual(3)
    expect(table.seats[0].hands.length).toBeLessThanOrEqual(MAX_HANDS)
  })

  it('split d’As : 1 carte, puis une pioche chacune', () => {
    let table = playing([[hand(['A', 'A'], 10)], [hand(['9', '7'], 10)]], ['5', 'K'])
    table = playerSplit(table)
    const hands = table.seats[0].hands
    expect(hands.every((h) => h.splitAces && !h.done)).toBe(true)
    expect(hands[0].cards).toHaveLength(1)
    table = playerHit(table)
    expect(table.seats[0].hands[0].done).toBe(true)
    expect(table.seats[0].hands[0].cards).toHaveLength(2)
  })

  it('double après split (1 carte) : main close, UI avance ensuite', () => {
    let table = playing([[hand(['8', '8'], 10)]], ['3', '2', '10'])
    table = playerSplit(table)
    expect(canDouble(table)).toBe(true)
    table = playerDouble(table)
    const first = table.seats[0].hands[0]
    expect(first.doubled).toBe(true)
    expect(first.bet).toBe(20)
    expect(first.done).toBe(true)
    // Pas d’advance auto : on reste sur la main doublée pour voir la carte
    expect(table.seats[0].activeHand).toBe(0)
    expect(table.phase).toBe('playing')
    table = advancePlay(table, 'Double')
    expect(table.seats[0].activeHand).toBe(1)

    let aces = playing([[hand(['A', 'A'], 10)]], ['4', '5'])
    aces = playerSplit(aces)
    expect(canDouble(aces)).toBe(false)
  })

  it('3 mains après re-split : on joue bien la 3ᵉ avant le joueur suivant', () => {
    let table = playing([[hand(['8', '8'], 10)], [hand(['9', '7'], 10)]], ['8', '3', '2', '4', '5'])
    table = playerSplit(table) // [8]|[8]
    table = playerHit(table) // [8,8]|[8]
    table = playerSplit(table) // 3 mains
    expect(table.seats[0].hands).toHaveLength(3)
    expect(table.seats[0].activeHand).toBe(0)
    table = playerStand(table)
    expect(table.activeSeat).toBe(0)
    expect(table.seats[0].activeHand).toBe(1)
    table = playerDouble(table)
    expect(table.seats[0].hands[1].done).toBe(true)
    expect(table.seats[0].activeHand).toBe(1)
    table = advancePlay(table, 'Double')
    expect(table.activeSeat).toBe(0)
    expect(table.seats[0].activeHand).toBe(2)
    expect(table.seats[0].hands[2].done).toBe(false)
    table = playerStand(table)
    expect(table.activeSeat).toBe(1)
  })

  it('enchaîne les mains d’un joueur avant de passer au suivant', () => {
    let table = playing([[hand(['8', '8'], 10)], [hand(['9', '7'], 10)]], ['3', '2', '4'])
    table = playerSplit(table)
    table = playerStand(table)
    expect(table.activeSeat).toBe(0)
    expect(table.seats[0].activeHand).toBe(1)
    table = playerStand(table)
    expect(table.activeSeat).toBe(1)
    table = playerStand(table)
    expect(table.phase).toBe('dealer')
  })

  it('après stand sur main 1 du split, joue encore la main 2 (pas le joueur suivant)', () => {
    let table = playing([[hand(['9', '9'], 10)], [hand(['5', '6'], 10)]], ['2', '3'])
    table = playerSplit(table)
    expect(table.seats[0].hands).toHaveLength(2)
    expect(table.seats[0].activeHand).toBe(0)
    table = playerHit(table) // 9+2
    table = playerStand(table)
    expect(table.phase).toBe('playing')
    expect(table.activeSeat).toBe(0)
    expect(table.seats[0].activeHand).toBe(1)
    expect(table.seats[0].hands[1].done).toBe(false)
    expect(activeHandOf(table)?.cards.map((c) => c.rank)).toEqual(['9'])
  })

  it('règle une entrée de résultat par main', () => {
    let table = playing([[hand(['8', '8'], 10)]], ['10', '3'], ['10', '9'])
    table = playerSplit(table)
    table = playerHit(table) // 8+10
    table = playerStand(table)
    table = playerHit(table) // 8+3
    table = playerStand(table)
    const settled = resolveDealer(table)
    expect(settled.results).toHaveLength(2)
    expect(settled.results.map((r) => r.handIndex)).toEqual([0, 1])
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
