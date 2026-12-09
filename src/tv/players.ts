import { useMemo } from 'react'
import { usePartyStore } from '../core/party'
import type { Player } from '../core/sips'
import { useRemoteHost } from '../remote/hostStore'

export interface SeatedPlayer extends Player {
  online: boolean
}

/** Joueurs de la soirée + téléphone connecté ou non. */
export function useSeated(): SeatedPlayer[] {
  const players = usePartyStore((s) => s.players)
  const phones = useRemoteHost((s) => s.phones)
  return useMemo(
    () => players.map((p) => ({ ...p, online: phones.some((ph) => ph.pid === p.id && ph.online) })),
    [players, phones],
  )
}

/** Le « chef de table » : premier joueur connecté. Son téléphone peut lancer les jeux. */
export function hostId(players: SeatedPlayer[]): string | null {
  return (players.find((p) => p.online) ?? players[0])?.id ?? null
}

export function nameOf(players: Player[], id: string): string {
  return players.find((p) => p.id === id)?.name ?? '?'
}
