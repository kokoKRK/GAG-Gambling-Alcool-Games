import { describe, expect, it } from 'vitest'
import { betKey, colorOf, parseBetKey, settleRoulette, WHEEL_ORDER, WIN_CAP, wins } from './roulette'

describe('roulette', () => {
  it('a 37 cases et les bonnes couleurs', () => {
    expect(new Set(WHEEL_ORDER).size).toBe(37)
    expect(colorOf(0)).toBe('green')
    expect(colorOf(1)).toBe('red')
    expect(colorOf(2)).toBe('black')
  })

  it('le zéro fait perdre les chances simples', () => {
    expect(wins({ kind: 'even' }, 0)).toBe(false)
    expect(wins({ kind: 'dozen', d: 1 }, 0)).toBe(false)
    expect(wins({ kind: 'number', n: 0 }, 0)).toBe(true)
  })

  it('douzaines', () => {
    expect(wins({ kind: 'dozen', d: 1 }, 12)).toBe(true)
    expect(wins({ kind: 'dozen', d: 2 }, 13)).toBe(true)
    expect(wins({ kind: 'dozen', d: 3 }, 36)).toBe(true)
  })

  it('règle en gorgées, gains plafonnés', () => {
    const out = settleRoulette(
      [
        { pid: 'a', bet: { kind: 'red' }, stake: 2 },
        { pid: 'a', bet: { kind: 'black' }, stake: 1 },
        { pid: 'b', bet: { kind: 'number', n: 7 }, stake: 5 },
      ],
      7,
    )
    expect(out.find((o) => o.pid === 'a')).toMatchObject({ win: 2, drink: 1 })
    expect(out.find((o) => o.pid === 'b')).toMatchObject({ win: WIN_CAP, drink: 0 })
  })

  it('clés de mise aller-retour', () => {
    for (const k of ['red', 'odd', 'dozen-3', 'number-0', 'number-36']) expect(betKey(parseBetKey(k)!)).toBe(k)
    expect(parseBetKey('number-37')).toBeNull()
    expect(parseBetKey('hack')).toBeNull()
  })
})
