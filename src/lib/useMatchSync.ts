import { useEffect } from 'react'
import { useAuthStore } from '../store/authStore'
import { useMatchStore, type MatchGame } from '../store/matchStore'
import { useRoomStore } from '../store/roomStore'

/**
 * Accès à la partie partagée du salon pour un jeu donné (même schéma que RouletteTable).
 * `online` = salon actif ET table partagée de ce jeu ; sinon le jeu reste 100 % local.
 */
export function useMatchSync(game: MatchGame) {
  const room = useRoomStore((s) => s.room)
  const user = useAuthStore((s) => s.user)
  const matchGame = useMatchStore((s) => s.game)
  const matchState = useMatchStore((s) => s.state)
  const connect = useMatchStore((s) => s.connect)
  const disconnect = useMatchStore((s) => s.disconnect)
  const patch = useMatchStore((s) => s.patch)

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

  return { online, isHost, myId, matchState, patch }
}
