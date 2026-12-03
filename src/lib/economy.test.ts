import { describe, expect, it } from 'vitest'
import { applyDailyReset, DAILY_COINS, needsDailyReset } from './economy'

describe('daily GAG$ reset', () => {
  it('reset si date ancienne', () => {
    expect(needsDailyReset('2020-01-01', new Date('2026-12-03T10:00:00'))).toBe(true)
    const next = applyDailyReset(
      { coins: 10, lastDailyReset: '2020-01-01' },
      new Date('2026-12-03T10:00:00'),
    )
    expect(next.coins).toBe(DAILY_COINS)
    expect(next.lastDailyReset).toBe('2026-12-03')
  })

  it('ne reset pas le même jour', () => {
    const same = applyDailyReset(
      { coins: 500, lastDailyReset: '2026-12-03' },
      new Date('2026-12-03T23:00:00'),
    )
    expect(same.coins).toBe(500)
  })
})
