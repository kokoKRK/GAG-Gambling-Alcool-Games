import { describe, expect, it } from 'vitest'
import type { Card, Rank } from './cards'
import { act, createBlackjack, deal, dealerDraw, dealerMustDraw, handValue, legalActions, settle, standAll, type BjState } from './blackjack'

const c = (rank: Rank, suit: Card['suit'] = '♠'): Card => ({ rank, suit })

/** Sabot truqué : les cartes sortent dans l'ordre donné, puis des 2. */
function rigged(order: Rank[]): BjState {
  const s = createBlackjack(() => 0.5)
  return { ...s, shoe: [...order.map((r) => c(r)), ...Array.from({ length: 80 }, () => c('2'))] }
}

function playDealer(s: BjState): BjState {
  let x = s
  while (dealerMustDraw(x)) x = dealerDraw(x)
  return settle(x)
}

describe('blackjack', () => {
  it('compte les As souples', () => {
    expect(handValue([c('A'), c('6')])).toEqual({ total: 17, soft: true })
    expect(handValue([c('A'), c('6'), c('K')])).toEqual({ total: 17, soft: false })
    expect(handValue([c('A'), c('A'), c('9')]).total).toBe(21)
  })

  it('perdre = boire sa mise, gagner = distribuer', () => {
    // donne : A=10, B=9, croupier=10 ; A=9, B=7, croupier=8  → A 19, B 16, croupier 18
    let s = deal(rigged(['10', '9', '10', '9', '7', '8']), { A: 2, B: 3 })
    expect(s.phase).toBe('playing')
    s = act(s, 'A', 'stand')
    s = act(s, 'B', 'stand')
    expect(s.phase).toBe('dealer')
    s = playDealer(s)
    const a = s.results.find((r) => r.pid === 'A')!
    const b = s.results.find((r) => r.pid === 'B')!
    expect(a).toMatchObject({ outcome: 'win', win: 2, drink: 0 })
    expect(b).toMatchObject({ outcome: 'lose', drink: 3, win: 0 })
  })

  it('refuse une action hors tour', () => {
    const s = deal(rigged(['10', '9', '10', '9', '7', '8']), { A: 1, B: 1 })
    expect(legalActions(s, 'B')).toEqual([])
    expect(act(s, 'B', 'hit')).toBe(s)
  })

  it('doubler double la mise et clôt la main', () => {
    // A : 5+6 = 11, croupier 10+7 ; A double et tire un 10 → 21
    let s = deal(rigged(['5', '10', '6', '7', '10']), { A: 2 })
    expect(legalActions(s, 'A')).toContain('double')
    s = act(s, 'A', 'double')
    expect(s.phase).toBe('dealer')
    s = playDealer(s)
    expect(s.results[0]).toMatchObject({ bet: 4, outcome: 'win', win: 4 })
  })

  it('split en deux mains', () => {
    // A : 8,8 ; croupier 10,9 ; puis les mains splittées reçoivent 3 et 2
    let s = deal(rigged(['8', '10', '8', '9', '3', '2']), { A: 1 })
    expect(legalActions(s, 'A')).toContain('split')
    s = act(s, 'A', 'split')
    expect(s.seats[0].hands.map((h) => h.cards.length)).toEqual([2, 2])
    s = standAll(s)
    s = playDealer(s)
    expect(s.results).toHaveLength(2)
    expect(s.results.every((r) => r.drink === 1)).toBe(true)
  })

  it('blackjack naturel = 1,5× arrondi au-dessus', () => {
    let s = deal(rigged(['A', '9', 'K', '8']), { A: 3 })
    expect(s.phase).toBe('dealer')
    s = playDealer(s)
    expect(s.results[0]).toMatchObject({ outcome: 'blackjack', win: 5 })
  })

  it('blackjack du croupier : fin immédiate', () => {
    const s = deal(rigged(['10', 'A', '9', 'K']), { A: 2 })
    expect(s.phase).toBe('settled')
    expect(s.results[0]).toMatchObject({ outcome: 'lose', drink: 2 })
  })

  it('sauter = boire même si le croupier saute aussi', () => {
    let s = deal(rigged(['10', '10', '6', '6', 'K', '10']), { A: 1 })
    s = act(s, 'A', 'hit')
    expect(s.phase).toBe('dealer')
    s = playDealer(s)
    expect(s.results[0]).toMatchObject({ outcome: 'bust', drink: 1 })
  })

  it('re-split jusqu’à 4 mains, pas plus', () => {
    // A : 8,8 ; croupier 10,9 ; puis que des 8
    let s = deal(rigged(['8', '10', '8', '9', '8', '8', '8', '8', '8', '8']), { A: 1 })
    s = act(s, 'A', 'split')
    s = act(s, 'A', 'split')
    s = act(s, 'A', 'split')
    expect(s.seats[0].hands).toHaveLength(4)
    expect(legalActions(s, 'A')).not.toContain('split')
  })

  it('tirer autant qu’on veut tant qu’on ne dépasse pas 21', () => {
    // A : 2,2 ; croupier 10,9 ; puis que des 2 (sabot truqué)
    let s = deal(rigged(['2', '10', '2', '9']), { A: 1 })
    for (let i = 0; i < 6; i++) s = act(s, 'A', 'hit')
    expect(s.seats[0].hands[0].cards).toHaveLength(8)
    expect(s.phase).toBe('playing')
  })

  it('doubler après un split, puis une seule carte', () => {
    let s = deal(rigged(['5', '10', '5', '9', '6', '6', '10', '10']), { A: 1 })
    s = act(s, 'A', 'split')
    expect(legalActions(s, 'A')).toContain('double')
    s = act(s, 'A', 'double')
    expect(s.seats[0].hands[0]).toMatchObject({ doubled: true, done: true, bet: 2 })
    expect(s.seats[0].hands[0].cards).toHaveLength(3)
    expect(s.seats[0].active).toBe(1)
  })
})
