import { describe, expect, it } from 'vitest'
import type { Card, Rank } from './cards'
import { act, createBlackjack, deal, dealerDraw, dealerMustDraw, handValue, legalActions, settle, standAll, sumLine, winCombo, type BjState } from './blackjack'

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
    // donne : A=10, B=9, croupier=10 ; A=9, B=7 ; 2e carte du croupier=8  → A 19, B 16, croupier 18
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
    // A : 5+6 = 11, croupier 10 ; A double et tire un 10 → 21 ; croupier tire 7 → 17
    let s = deal(rigged(['5', '10', '6', '10', '7']), { A: 2 })
    expect(legalActions(s, 'A')).toContain('double')
    s = act(s, 'A', 'double')
    expect(s.phase).toBe('dealer')
    s = playDealer(s)
    expect(s.results[0]).toMatchObject({ bet: 4, outcome: 'win', win: 4 })
  })

  it('split en deux mains', () => {
    // A : 8,8 ; croupier 10 ; les mains splittées reçoivent 3 et 2 ; croupier tire 9
    let s = deal(rigged(['8', '10', '8', '3', '2', '9']), { A: 1 })
    expect(legalActions(s, 'A')).toContain('split')
    s = act(s, 'A', 'split')
    // Une main à la fois : la 2e main attend son tour pour recevoir sa carte
    expect(s.seats[0].hands.map((h) => h.cards.length)).toEqual([2, 1])
    expect(s.seats[0].active).toBe(0)
    s = act(s, 'A', 'stand')
    expect(s.seats[0].hands.map((h) => h.cards.length)).toEqual([2, 2])
    expect(s.seats[0].active).toBe(1)
    s = act(s, 'A', 'stand')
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

  it('As au croupier : le joueur joue quand même son tour (6,6 → split possible)', () => {
    // Cas signalé : 6,6 contre un As. Les cartes du split sortent avant la 2e carte du croupier.
    let s = deal(rigged(['6', 'A', '6', '5', '4', '9']), { A: 2 })
    expect(s.dealer).toHaveLength(1)
    expect(s.phase).toBe('playing')
    expect(legalActions(s, 'A')).toEqual(['hit', 'stand', 'double', 'split'])
    s = act(s, 'A', 'split')
    expect(s.seats[0].hands).toHaveLength(2)
    s = standAll(s)
    // le croupier tire sa 2e carte seulement maintenant
    expect(s.dealer).toHaveLength(1)
    expect(dealerMustDraw(s)).toBe(true)
    s = playDealer(s)
    expect(s.dealer.map((x) => x.rank)).toEqual(['A', '9'])
  })

  it('blackjack du croupier tiré après les joueurs : il bat tout sauf un blackjack', () => {
    // A : 10,9 (19) ; B : A,K (blackjack) ; croupier A puis K
    let s = deal(rigged(['10', 'A', 'A', '9', 'K', 'K']), { A: 2, B: 1 })
    expect(s.phase).toBe('playing')
    s = act(s, 'A', 'stand')
    expect(s.phase).toBe('dealer')
    s = playDealer(s)
    expect(s.dealer).toHaveLength(2)
    expect(s.results.find((r) => r.pid === 'A')).toMatchObject({ outcome: 'lose', drink: 2 })
    expect(s.results.find((r) => r.pid === 'B')).toMatchObject({ outcome: 'push', drink: 0, win: 0 })
  })

  it('tout le monde a sauté : le croupier retourne quand même sa 2e carte, puis s’arrête', () => {
    let s = deal(rigged(['10', '5', '6', 'K', '2']), { A: 1 })
    s = act(s, 'A', 'hit')
    expect(s.phase).toBe('dealer')
    s = playDealer(s)
    expect(s.dealer).toHaveLength(2)
    expect(s.results[0]).toMatchObject({ outcome: 'bust', drink: 1 })
  })

  it('le croupier tire jusqu’à 17 et reste sur 17 souple', () => {
    // A : 10,8 ; croupier 6 puis A (17 souple) → reste
    let s = deal(rigged(['10', '6', '8', 'A', '5']), { A: 1 })
    s = act(s, 'A', 'stand')
    s = playDealer(s)
    expect(s.dealer.map((x) => x.rank)).toEqual(['6', 'A'])
    expect(s.results[0]).toMatchObject({ outcome: 'win', win: 1 })
  })

  it('sauter = boire même si le croupier saute aussi', () => {
    let s = deal(rigged(['10', '10', '6', 'K', '6', '10']), { A: 1 })
    s = act(s, 'A', 'hit')
    expect(s.phase).toBe('dealer')
    s = playDealer(s)
    expect(s.results[0]).toMatchObject({ outcome: 'bust', drink: 1 })
  })

  it('re-split jusqu’à 4 mains, pas plus', () => {
    // A : 8,8 ; croupier 10 ; puis que des 8
    let s = deal(rigged(['8', '10', '8', '8', '8', '8', '8', '8', '8']), { A: 1 })
    s = act(s, 'A', 'split')
    s = act(s, 'A', 'split')
    s = act(s, 'A', 'split')
    expect(s.seats[0].hands).toHaveLength(4)
    expect(legalActions(s, 'A')).not.toContain('split')
  })

  it('tirer autant qu’on veut tant qu’on ne dépasse pas 21', () => {
    // A : 2,2 ; croupier 10 ; puis que des 2 (sabot truqué)
    let s = deal(rigged(['2', '10', '2']), { A: 1 })
    for (let i = 0; i < 6; i++) s = act(s, 'A', 'hit')
    expect(s.seats[0].hands[0].cards).toHaveLength(8)
    expect(s.phase).toBe('playing')
  })

  it('doubler après un split, puis une seule carte', () => {
    let s = deal(rigged(['5', '10', '5', '6', '6', '10', '10']), { A: 1 })
    s = act(s, 'A', 'split')
    expect(legalActions(s, 'A')).toContain('double')
    s = act(s, 'A', 'double')
    expect(s.seats[0].hands[0]).toMatchObject({ doubled: true, done: true, bet: 2 })
    expect(s.seats[0].hands[0].cards).toHaveLength(3)
    expect(s.seats[0].active).toBe(1)
  })
})

describe('annonces de victoire', () => {
  const hand = (doubled = false) => ({ cards: [], bet: doubled ? 4 : 2, doubled, done: true, fromSplit: false })
  const r = (h: number, outcome: 'win' | 'lose' | 'blackjack', win = 2) => ({ pid: 'a', hand: h, bet: 2, outcome, drink: outcome === 'lose' ? 2 : 0, win: outcome === 'lose' ? 0 : win })
  it('gagné, doublé, split, combo', () => {
    expect(winCombo({ pid: 'a', hands: [hand()], active: 0 }, [r(0, 'lose')])).toBeNull()
    expect(winCombo({ pid: 'a', hands: [hand()], active: 0 }, [r(0, 'win')])?.title).toBe('GAGNÉ !')
    expect(winCombo({ pid: 'a', hands: [hand(true)], active: 0 }, [r(0, 'win', 4)])).toMatchObject({ title: 'DOUBLE GAGNANT !', win: 4 })
    expect(winCombo({ pid: 'a', hands: [hand(), hand()], active: 0 }, [r(0, 'win'), r(1, 'win')])?.title).toBe('SPLIT GAGNANT ×2 !')
    expect(winCombo({ pid: 'a', hands: [hand(), hand()], active: 0 }, [r(0, 'win'), r(1, 'lose')])?.title).toBe('1/2 MAINS GAGNÉES !')
    expect(winCombo({ pid: 'a', hands: [hand(), hand(true)], active: 0 }, [r(0, 'lose'), r(1, 'win', 4)])?.title).toBe('COMBO SPLIT + DOUBLE !')
    expect(winCombo({ pid: 'a', hands: [hand()], active: 0 }, [r(0, 'blackjack', 3)])?.title).toBe('BLACKJACK !')
  })
  it('calcul en direct', () => {
    expect(sumLine([{ rank: '4', suit: '♠' }, { rank: 'Q', suit: '♥' }, { rank: 'A', suit: '♦' }] as never)).toBe('4 + 10 + A')
  })
})

describe('split : une main à la fois, resplit jusqu’à 4 mains', () => {
  it('10,10 → split → la 1re main fait 21 (pas un blackjack), la 2e se joue ensuite', () => {
    // A : 10,10 ; croupier 9 ; 1re main reçoit A (21), puis 10 → resplit possible sur la 2e
    let s = deal(rigged(['10', '9', 'K', 'A', '10', '10', '5', '7', '8', '9']), { A: 1 })
    s = act(s, 'A', 'split')
    // 1re main : 10 + A = 21, close d'office ; on passe à la 2e qui reçoit sa carte maintenant
    expect(s.seats[0].hands[0].cards.map((c) => c.rank)).toEqual(['10', 'A'])
    expect(s.seats[0].hands[0].done).toBe(true)
    expect(s.phase).toBe('playing')
    expect(s.seats[0].active).toBe(1)
    expect(s.seats[0].hands[1].cards.map((c) => c.rank)).toEqual(['K', '10'])
    // K,10 : même valeur → on peut re-splitter
    expect(legalActions(s, 'A')).toContain('split')
    s = act(s, 'A', 'split')
    expect(s.seats[0].hands).toHaveLength(3)
    expect(s.seats[0].hands[1].cards.map((c) => c.rank)).toEqual(['K', '10'])
    expect(legalActions(s, 'A')).toContain('split')
    s = act(s, 'A', 'split')
    expect(s.seats[0].hands).toHaveLength(4)
    // 4 mains : plus de split possible
    expect(legalActions(s, 'A')).not.toContain('split')
    while (s.phase === 'playing') s = act(s, 'A', 'stand')
    s = playDealer(s)
    // la main à 21 après split est un « Gagné », pas un blackjack
    expect(s.results[0].outcome).not.toBe('blackjack')
  })
})
