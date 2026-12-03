import { describe, expect, it } from 'vitest'
import {
  PRESENCE_STALE_MS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  generateRoomCode,
  isMemberOnline,
  isRoomCodeValid,
  normalizeRoomCode,
} from './roomPresence'

describe('roomPresence', () => {
  it('génère un code de la bonne longueur avec l’alphabet autorisé', () => {
    const code = generateRoomCode()
    expect(code).toHaveLength(ROOM_CODE_LENGTH)
    for (const ch of code) expect(ROOM_CODE_ALPHABET).toContain(ch)
  })

  it('normalise et valide les codes', () => {
    expect(normalizeRoomCode(' ab-c d12 ')).toBe('ABCD12')
    expect(isRoomCodeValid('ABC')).toBe(false)
    expect(isRoomCodeValid('ABCD')).toBe(true)
  })

  it('détecte les membres inactifs', () => {
    const now = Date.now()
    const fresh = new Date(now - 1000).toISOString()
    const stale = new Date(now - PRESENCE_STALE_MS - 1000).toISOString()
    expect(isMemberOnline({ is_online: true, last_seen: fresh }, now)).toBe(true)
    expect(isMemberOnline({ is_online: true, last_seen: stale }, now)).toBe(false)
    expect(isMemberOnline({ is_online: false, last_seen: fresh }, now)).toBe(false)
    expect(isMemberOnline({ is_online: true, last_seen: null }, now)).toBe(true)
  })
})
