/** Économie GAG$ — virtuelle uniquement. Reset quotidien à minuit local. */

export const DAILY_COINS = 2026

export function todayLocalISO(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function needsDailyReset(lastDailyReset: string | null | undefined, now = new Date()): boolean {
  const today = todayLocalISO(now)
  return !lastDailyReset || lastDailyReset < today
}

export function applyDailyReset<T extends { coins: number; lastDailyReset?: string | null }>(
  entity: T,
  now = new Date(),
): T {
  if (!needsDailyReset(entity.lastDailyReset, now)) return entity
  return {
    ...entity,
    coins: DAILY_COINS,
    lastDailyReset: todayLocalISO(now),
  }
}

/** Sous-ensemble du profil Supabase utilisé pour le reset quotidien (snake_case, comme la table `profiles`). */
export interface DailyResettableProfile {
  coins: number
  last_daily_reset: string | null
}

/**
 * Helper pur : si le dernier reset est antérieur à aujourd'hui (minuit local),
 * renvoie `{ coins: 2026, last_daily_reset: today }` ; sinon renvoie `null` (rien à changer).
 * Ne mute jamais le profil passé en entrée.
 */
export function ensureDailyReset(
  profile: DailyResettableProfile,
  now: Date = new Date(),
): { coins: number; last_daily_reset: string } | null {
  if (!needsDailyReset(profile.last_daily_reset, now)) return null
  return { coins: DAILY_COINS, last_daily_reset: todayLocalISO(now) }
}
