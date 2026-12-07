import { describe, expect, it } from 'vitest'
import { applyResults, betCap, boardRows, rebuy, giveSips, partyAwards, pickColor, uniqueName, type Player, type SipEvent } from './sips'

const p = (id: string, extra: Partial<Player> = {}): Player => ({
  id, name: id, color: '#fff', drunk: 0, given: 0, toGive: 0, stock: 10, rebuys: 0, ...extra,
})

describe('gorgées', () => {
  it('perdre fait boire, gagner donne des gorgées à distribuer', () => {
    const out = applyResults([p('a'), p('b')], [
      { pid: 'a', drink: 3, win: 0, reason: 'x' },
      { pid: 'b', drink: 0, win: 2, reason: 'x' },
    ])
    expect(out[0]).toMatchObject({ drunk: 3, toGive: 0 })
    expect(out[1]).toMatchObject({ drunk: 0, toGive: 2 })
  })

  it('seul à la table, on ne peut rien distribuer', () => {
    expect(applyResults([p('a')], [{ pid: 'a', drink: 0, win: 4, reason: 'x' }])[0].toGive).toBe(0)
  })

  it('distribuer une gorgée', () => {
    const out = giveSips([p('a', { toGive: 1 }), p('b')], 'a', 'b')!
    expect(out[0]).toMatchObject({ toGive: 0, given: 1 })
    expect(out[1]).toMatchObject({ drunk: 1 })
    expect(giveSips(out, 'a', 'b')).toBeNull()
    expect(giveSips([p('a', { toGive: 1 })], 'a', 'a')).toBeNull()
  })

  it('pseudos uniques et couleurs libres', () => {
    const players: Player[] = [p('1', { name: 'Léa', color: '#e0c56a' })]
    expect(uniqueName(players, 'léa')).toBe('léa 2')
    expect(pickColor(players)).not.toBe('#e0c56a')
  })

  it('bilan', () => {
    const a = partyAwards([p('a', { drunk: 5 }), p('b', { drunk: 2, given: 4 })])
    expect(a.thirstiest?.id).toBe('a')
    expect(a.generous?.id).toBe('b')
    expect(a.total).toBe(7)
  })
})

describe('boardRows', () => {
  it('compte les pertes de la manche et les gorgées reçues, pas celles d’avant', () => {
    const players = [
      { id: 'a', name: 'Léa', color: '#1', drunk: 5, given: 0, toGive: 2, stock: 10, rebuys: 0 },
      { id: 'b', name: 'Tom', color: '#2', drunk: 4, given: 0, toGive: 0, stock: 10, rebuys: 0 },
    ]
    const events: SipEvent[] = [
      { id: 1, at: 0, kind: 'drink', pid: 'b', n: 9, reason: 'avant' },
      { id: 2, at: 1, kind: 'drink', pid: 'b', n: 3, reason: 'BJ' },
      { id: 3, at: 2, kind: 'win', pid: 'a', n: 3, reason: 'BJ' },
      { id: 4, at: 3, kind: 'give', pid: 'a', to: 'b', n: 1 },
    ]
    const rows = boardRows(players, events, 1)
    expect(rows[0]).toMatchObject({ id: 'b', toDrink: 4, toGive: 0 })
    expect(rows[1]).toMatchObject({ id: 'a', toDrink: 0, toGive: 2 })
  })

  it('la réserve baisse quand on perd, se recharge à 10 quand elle est vide', () => {
    let out = applyResults([p('a', { stock: 4 }), p('b')], [
      { pid: 'a', drink: 6, win: 0, reason: 'x' },
      { pid: 'b', drink: 0, win: 3, reason: 'x' },
    ])
    expect(out[0]).toMatchObject({ stock: 0, drunk: 6 })
    expect(out[1].stock).toBe(10)
    expect(betCap(out[0], 5)).toBe(0)
    expect(betCap(out[1], 5)).toBe(5)
    expect(rebuy(out, 'b')).toBeNull()
    out = rebuy(out, 'a')!
    expect(out[0]).toMatchObject({ stock: 10, rebuys: 1 })
  })
})
