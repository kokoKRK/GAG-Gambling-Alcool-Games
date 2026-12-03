/** Helpers purs pour les salons en ligne (testables sans Supabase). */

/** Alphabet sans caractères ambigus (0/O, 1/I/L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_LENGTH = 6
/** Au-delà de ce délai sans battement, un membre est considéré hors ligne. */
export const PRESENCE_STALE_MS = 75_000
export const HEARTBEAT_MS = 25_000

export function generateRoomCode(
  random: (n: number) => Uint32Array = (n) => crypto.getRandomValues(new Uint32Array(n)),
): string {
  const values = random(ROOM_CODE_LENGTH)
  let out = ''
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    out += ROOM_CODE_ALPHABET[values[i]! % ROOM_CODE_ALPHABET.length]
  }
  return out
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
}

export function isRoomCodeValid(code: string): boolean {
  return code.length >= 4 && code.length <= 8
}

export function isMemberOnline(
  member: { is_online: boolean; last_seen: string | null },
  now: number = Date.now(),
): boolean {
  if (!member.is_online) return false
  if (!member.last_seen) return true
  const seen = Date.parse(member.last_seen)
  if (Number.isNaN(seen)) return true
  return now - seen <= PRESENCE_STALE_MS
}
