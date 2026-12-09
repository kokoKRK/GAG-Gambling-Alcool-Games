import { useEffect, useState } from 'react'
import { usePartyStore } from '../core/party'
import { rebuyLabel, tokenLabel } from '../core/sips'
import { Celebration } from '../ui/Celebration'
import { nameOf } from './players'

const SHOW_MS = 4500

/** Toute la table voit qui rachète des jetons, et ce qu'il a bu (validé par le chef). */
export function RebuyBanner() {
  const events = usePartyStore((s) => s.events)
  const players = usePartyStore((s) => s.players)
  const last = [...events].reverse().find((e) => e.kind === 'rebuy')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!last) return
    const left = last.at + SHOW_MS - Date.now()
    if (left <= 0) return
    setNow(Date.now())
    const t = setTimeout(() => setNow(Date.now()), left + 20)
    return () => clearTimeout(t)
  }, [last?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!last || last.kind !== 'rebuy' || now - last.at > SHOW_MS) return null
  return (
    <Celebration
      key={last.id}
      title={`+${last.n} JETON${last.n > 1 ? 'S' : ''} !`}
      subtitle={`${nameOf(players, last.pid)} a bu ${rebuyLabel(last)} : ${tokenLabel(last.n)} validé${last.n > 1 ? 's' : ''} par le chef`}
    />
  )
}
