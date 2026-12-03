import { supabase } from './supabase'
import { useAuthStore } from '../store/authStore'
import { useMatchStore } from '../store/matchStore'
import { usePartyStore, type Player } from '../store/partyStore'
import { useRoomStore } from '../store/roomStore'

/** Snapshot des soldes GAG$ par joueur (salon / table partagée). */
export function walletsFromPlayers(players: readonly Player[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of players) out[p.id] = Math.max(0, Math.floor(p.coins))
  return out
}

export function parseWallets(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out: Record<string, number> = {}
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[id] = Math.floor(v)
  }
  return Object.keys(out).length ? out : null
}

/** Applique les soldes reçus (realtime) sans toucher aux autres champs joueur. */
export function applyWallets(wallets: Record<string, number>): void {
  usePartyStore.setState((s) => ({
    players: s.players.map((p) => {
      const coins = wallets[p.id]
      if (coins === undefined || coins === p.coins) return p
      return { ...p, coins, chips: coins }
    }),
  }))
  // Met à jour aussi la liste membres du salon (affichage lobby)
  const members = useRoomStore.getState().members
  if (members.length) {
    useRoomStore.setState({
      members: members.map((m) =>
        wallets[m.user_id] !== undefined ? { ...m, coins: wallets[m.user_id] } : m,
      ),
    })
  }
}

/**
 * Diffuse les soldes dans `room_matches.state.wallets` pour sync instantanée à la table.
 * Ne change pas la phase.
 */
export async function broadcastPartyWallets(): Promise<void> {
  const room = useRoomStore.getState().room
  const match = useMatchStore.getState().match
  if (!room || !match || !supabase) return
  const wallets = walletsFromPlayers(usePartyStore.getState().players)
  const next = { ...match.state, wallets }
  await useMatchStore.getState().patchState(match.phase, next)
}

/** Persiste mon solde GAG$ sur le profil Supabase (lisible par les co-membres). */
export async function syncMyCoinsToCloud(): Promise<void> {
  const uid = useAuthStore.getState().user?.id
  if (!supabase || !uid) return
  const me = usePartyStore.getState().players.find((p) => p.id === uid)
  if (!me) return
  await supabase.from('profiles').update({ coins: me.coins }).eq('id', uid)
}

/** Après un gain/perte local : cloud + broadcast salon. */
export function notifyWalletChange(): void {
  void syncMyCoinsToCloud()
  void broadcastPartyWallets()
}

/** Fusionne `wallets` dans un payload de patch de table. */
export function withWallets<T extends Record<string, unknown>>(state: T): T & { wallets: Record<string, number> } {
  return { ...state, wallets: walletsFromPlayers(usePartyStore.getState().players) }
}
