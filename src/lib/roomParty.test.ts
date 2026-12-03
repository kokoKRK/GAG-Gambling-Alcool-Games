import { describe, expect, it } from 'vitest'
import { roomMembersToPlayers } from './roomParty'

describe('roomMembersToPlayers', () => {
  const members = [
    { user_id: 'u1', display_name: 'Alice', coins: 120, chips: 300 },
    { user_id: 'u2', display_name: 'Bob', coins: null, chips: 0, owned_skins: ['felt-classic', 'x'], active_skin: 'x', sip_bank: 3 },
  ]

  it('mappe user_id → id, jetons, couleurs distinctes', () => {
    const out = roomMembersToPlayers(members, { myId: 'u1', myCoins: 999, fallbackChips: 500 })
    expect(out.map((p) => p.id)).toEqual(['u1', 'u2'])
    expect(out[0].coins).toBe(999) // profil connecté prioritaire
    expect(out[0].chips).toBe(999) // jetons = GAG$
    expect(out[1].chips).toBe(500) // GAG$ inconnus → valeur de repli
    expect(out[1].coins).toBe(500)
    expect(out[1].activeSkin).toBe('x')
    expect(out[1].sipBank).toBe(3)
    expect(out[0].color).not.toBe(out[1].color)
  })

  it('limite à 8 joueurs', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      user_id: `u${i}`,
      display_name: `P${i}`,
      coins: 1,
      chips: 10,
    }))
    expect(roomMembersToPlayers(many, { myId: null, myCoins: null, fallbackChips: 500 })).toHaveLength(8)
  })
})
