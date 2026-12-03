import { describe, expect, it } from 'vitest'
import { buildPartyReport } from './partyReport'

describe('buildPartyReport', () => {
  it('inclut joueurs et disclaimer', () => {
    const text = buildPartyReport(
      [
        {
          id: '1',
          name: 'Léa',
          chips: 400,
          totalSips: 2,
          color: '#c9a227',
          coins: 120,
          sipBank: 0,
          ownedSkins: ['felt-classic'],
          activeSkin: 'felt-classic',
          chipSkin: 'classic',
          ownedChipSkins: ['classic'],
          lastDailyReset: '2026-12-03',
        },
      ],
      [{ id: 'e1', at: Date.now(), playerId: '1', sips: 2, reason: 'Blackjack' }],
    )
    expect(text).toContain('Léa')
    expect(text).toContain('18+')
    expect(text).toContain('Aucun argent réel')
    expect(text).toContain('Blackjack')
  })
})
