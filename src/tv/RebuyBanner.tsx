import { useEffect, useState } from 'react'
import { usePartyStore } from '../core/party'
import { REBUY_LABEL } from '../core/sips'
import { Celebration } from '../ui/Celebration'
import { nameOf } from './players'

const SHOW_MS = 4500

/** Toute la table voit qui recharge sa réserve, et à quel prix. */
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
      title={last.how === 'shots' ? '5 SHOTS !' : 'CUL SEC !'}
      subtitle={`${nameOf(players, last.pid)} recharge ${last.n} gorgées contre ${REBUY_LABEL[last.how]}`}
    />
  )
}
