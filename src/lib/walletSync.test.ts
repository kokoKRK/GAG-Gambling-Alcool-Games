import { describe, expect, it } from 'vitest'
import { parseWallets, walletsFromPlayers } from './walletSync'
import type { Player } from '../store/partyStore'

function fakePlayer(partial: Partial<Player> & { id: string; name: string }): Player {
  return {
    chips: partial.coins ?? 100,
    totalSips: 0,
    color: '#c9a227',
    coins: 100,
    sipBank: 0,
    ownedSkins: ['felt-classic'],
    activeSkin: 'felt-classic',
    chipSkin: 'classic',
    ownedChipSkins: ['classic'],
    lastDailyReset: '2026-12-03',
    ...partial,
  }
}

describe('walletSync', () => {
  it('walletsFromPlayers mappe les soldes', () => {
    const w = walletsFromPlayers([
      fakePlayer({ id: 'a', name: 'A', coins: 120 }),
      fakePlayer({ id: 'b', name: 'B', coins: 40 }),
    ])
    expect(w).toEqual({ a: 120, b: 40 })
  })

  it('parseWallets ignore les valeurs invalides', () => {
    expect(parseWallets({ a: 10, b: -1, c: 'x' })).toEqual({ a: 10 })
    expect(parseWallets(null)).toBeNull()
  })
})
