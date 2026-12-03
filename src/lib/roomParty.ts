import { PLAYER_COLORS } from './playerColors'

/** Sous-ensemble de RoomMember dont on a besoin (évite d'importer le store). */
export interface MemberLike {
  user_id: string
  display_name: string
  coins: number | null
  chips: number
  active_skin?: string | null
  owned_skins?: string[]
  sip_bank?: number
}

/** Joueur « brut » — passé ensuite à migratePlayer côté partyStore (validation / clamps). */
export interface RoomPlayerInput {
  id: string
  name: string
  chips: number
  coins?: number
  color: string
  sipBank: number
  ownedSkins: string[]
  activeSkin: string
}

export interface RoomPartyOptions {
  myId: string | null
  /** GAG$ du profil connecté (plus frais que la ligne membre). */
  myCoins: number | null
  fallbackChips: number
}

/** Les membres → joueurs de table. L'ordre (joined_at) donne la couleur, l'id = user_id. */
export function roomMembersToPlayers(
  members: readonly MemberLike[],
  opts: RoomPartyOptions,
): RoomPlayerInput[] {
  return members.slice(0, PLAYER_COLORS.length).map((m, i) => {
    const isMe = m.user_id === opts.myId
    const coins =
      (isMe && opts.myCoins !== null ? opts.myCoins : m.coins) ?? opts.fallbackChips
    const owned = m.owned_skins && m.owned_skins.length ? m.owned_skins : ['felt-classic']
    return {
      id: m.user_id,
      name: m.display_name || 'Joueur',
      // `chips` reste l'alias attendu par les moteurs, toujours calé sur les GAG$.
      chips: coins,
      coins,
      color: PLAYER_COLORS[i % PLAYER_COLORS.length],
      sipBank: m.sip_bank ?? 0,
      ownedSkins: owned,
      activeSkin: m.active_skin ?? owned[0],
    }
  })
}
