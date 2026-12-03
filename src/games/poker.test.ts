import { describe, expect, it } from 'vitest'
import {
  createPokerTable,
  evaluateHand,
  getAvailableActions,
  playerAction,
  settleHand,
  startHand,
} from './poker'

describe('poker evaluateHand', () => {
  it('détecte une paire', () => {
    const ev = evaluateHand([
      { suit: '♠', rank: 'A' },
      { suit: '♥', rank: 'A' },
      { suit: '♦', rank: '2' },
      { suit: '♣', rank: '5' },
      { suit: '♠', rank: '9' },
      { suit: '♥', rank: '3' },
      { suit: '♦', rank: '7' },
    ])
    expect(ev.label.toLowerCase()).toContain('paire')
  })
})

describe('poker flow', () => {
  it('démarre une main et permet fold', () => {
    const rng = () => 0.42
    let table = createPokerTable({
      players: [
        { id: 'a', name: 'A', chips: 500 },
        { id: 'b', name: 'B', chips: 500 },
      ],
    })
    table = startHand(table, rng)
    expect(['preflop', 'flop', 'turn', 'river', 'showdown']).toContain(table.phase)
    const actor = table.players[table.currentPlayerIndex]
    expect(actor).toBeTruthy()
    const actions = getAvailableActions(table, actor.id)
    expect(actions.canFold).toBe(true)
    table = playerAction(table, actor.id, { type: 'fold' })
    if (table.phase === 'showdown') {
      const settled = settleHand(table)
      expect(settled.result.players.length).toBe(2)
    }
  })
})
