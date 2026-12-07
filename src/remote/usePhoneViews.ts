import { useEffect, useMemo, useRef } from 'react'
import { useRemoteHost } from './hostStore'
import type { PhoneView } from './protocol'

/**
 * Branche une table sur les téléphones : `views` = vue de chaque joueur,
 * `onAction` = bouton pressé sur un téléphone (toujours la dernière version).
 */
export function usePhoneViews(
  game: string,
  views: Record<string, PhoneView>,
  onAction: (playerId: string, actionId: string) => void,
) {
  const handlerRef = useRef(onAction)
  handlerRef.current = onAction
  const setTableViews = useRemoteHost((s) => s.setTableViews)
  const json = JSON.stringify(views)

  useEffect(() => {
    setTableViews(game, JSON.parse(json) as Record<string, PhoneView>, (pid, a) => handlerRef.current(pid, a))
  }, [game, json, setTableViews])

  useEffect(() => () => setTableViews(null, null, null), [setTableViews])
}

/** Ids des joueurs qui jouent depuis un téléphone. */
export function usePhonePlayerIds(): Set<string> {
  const phones = useRemoteHost((s) => s.phones)
  return useMemo(() => new Set(phones.map((p) => p.pid)), [phones])
}
