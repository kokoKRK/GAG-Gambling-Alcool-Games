import { describe, expect, it } from 'vitest'
import { applyResults, giveSips, partyAwards, pickColor, uniqueName, type Player } from './sips'

const p = (id: string, extra: Partial<Player> = {}): Player => ({
  id, name: id, color: '#fff', drunk: 0, given: 0, toGive: 0, ...extra,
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
    const players = [p('1', { name: 'Léa', color: '#e0c56a' })]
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
