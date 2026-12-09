import { beforeEach, describe, expect, it } from 'vitest'
import { usePartyStore } from './party'

describe('rachat de jetons validé par le chef', () => {
  beforeEach(() => {
    usePartyStore.setState({ players: [], events: [], requests: [], board: null })
    const s = usePartyStore.getState()
    s.addPlayer('a', 'Léa')
    s.addPlayer('b', 'Tom')
  })

  it('demande, puis validation : jetons crédités, gorgées et shots comptés', () => {
    const s = usePartyStore.getState()
    s.applyRound([{ pid: 'a', drink: 5, win: 0, reason: 'x' }])
    expect(usePartyStore.getState().players[0].stock).toBe(5)
    expect(s.requestRebuy('a', 1, 2)).toBe(false) // 7 jetons > 5 de place
    expect(usePartyStore.getState().requests).toHaveLength(0)
    expect(s.requestRebuy('a', 2, 1)).toBe(true)
    expect(usePartyStore.getState().requests).toEqual([{ pid: 'a', sips: 2, shots: 1 }])
    expect(s.approveRebuy('a')).toBe(true)
    const st = usePartyStore.getState()
    expect(st.requests).toHaveLength(0)
    expect(st.players[0]).toMatchObject({ stock: 10, drunk: 7, shots: 1, rebuys: 1 })
    expect(st.events.at(-1)).toMatchObject({ kind: 'rebuy', pid: 'a', sips: 2, shots: 1, n: 5 })
  })

  it('refus ou annulation : rien ne change', () => {
    const s = usePartyStore.getState()
    s.applyRound([{ pid: 'a', drink: 3, win: 0, reason: 'x' }])
    s.requestRebuy('a', 3, 0)
    s.denyRebuy('a')
    s.requestRebuy('a', 0, 1)
    s.cancelRebuy('a')
    const st = usePartyStore.getState()
    expect(st.requests).toHaveLength(0)
    expect(st.players[0]).toMatchObject({ stock: 7, drunk: 3, rebuys: 0 })
  })
})
