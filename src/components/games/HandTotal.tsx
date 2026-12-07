import { useEffect, useState } from 'react'
import type { Card } from '../../games/cards'
import { handValue } from '../../games/blackjack'
import { dealRevealMs, type DealPace } from './DealtCard'
import bjStyles from './BlackjackTable.module.css'

interface Props {
  cards: Card[]
  busted?: boolean
  /** Index de donne de la dernière carte (pour caler le délai de flip). */
  lastDealIndex?: number
  pace?: DealPace
}

/**
 * Affiche le total seulement après retournement de la dernière carte (anti-spoil).
 */
export function HandTotal({
  cards,
  busted,
  lastDealIndex = 0,
  pace = 'fast',
}: Props) {
  const [revealedN, setRevealedN] = useState(0)
  const sig = cards.map((c) => c.rank + c.suit).join(',')

  useEffect(() => {
    if (cards.length === 0) {
      setRevealedN(0)
      return
    }
    // Ne révéler le nouveau total qu’après le flip de la carte ajoutée
    const delay = dealRevealMs(lastDealIndex, pace) + 80
    const t = window.setTimeout(() => setRevealedN(cards.length), delay)
    return () => window.clearTimeout(t)
  }, [sig, cards.length, lastDealIndex, pace])

  if (revealedN <= 0) {
    return <span className={`${bjStyles.total} ${bjStyles.totalPending}`} aria-hidden>?</span>
  }

  const shown = cards.slice(0, revealedN)
  const { total } = handValue(shown)
  const showBust = Boolean(busted) && revealedN >= cards.length

  return (
    <span className={showBust ? bjStyles.bust : bjStyles.total}>
      {total}
      {showBust ? ' BUST' : ''}
    </span>
  )
}
