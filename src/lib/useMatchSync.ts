import { useEffect } from 'react'
import { useAuthStore } from '../store/authStore'
import { useMatchStore, type MatchGame } from '../store/matchStore'
import { useRoomStore } from '../store/roomStore'
import { applyWallets, parseWallets, withWallets } from './walletSync'

/**
 * Accès à la partie partagée du salon pour un jeu donné (même schéma que RouletteTable).
 * `online` = salon actif ET table partagée de ce jeu ; sinon le jeu reste 100 % local.
 * Applique aussi `state.wallets` pour la banque live des co-joueurs.
 */
export function useMatchSync(game: MatchGame) {
  const room = useRoomStore((s) => s.room)
  const user = useAuthStore((s) => s.user)
  const matchGame = useMatchStore((s) => s.game)
  const matchState = useMatchStore((s) => s.state)
  const connect = useMatchStore((s) => s.connect)
  const disconnect = useMatchStore((s) => s.disconnect)
  const patchRaw = useMatchStore((s) => s.patch)

  const myId = user?.id ?? null
  const isHost = Boolean(room && user && room.host_id === user.id)
  const online = Boolean(room && matchGame === game)

  useEffect(() => {
    if (!room) {
      disconnect()
      return
    }
    void connect(room.id, room.host_id === user?.id, game)
    return () => disconnect()
  }, [room, user?.id, game, connect, disconnect])

  // Banque live : chaque patch de table peut porter `wallets`
  useEffect(() => {
    if (!online) return
    const wallets = parseWallets(matchState?.wallets)
    if (wallets) applyWallets(wallets)
  }, [online, matchState])

  const patch: typeof patchRaw = (phase, state) => patchRaw(phase, withWallets(state))

  return { online, isHost, myId, matchState, patch }
}
