import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { Card } from '../../games/cards'
import type { SkinId } from '../../shop/types'
import { CardView } from '../CardView'
import styles from './BlackjackTable.module.css'

export type DealPace = 'fast' | 'normal' | 'slow'

interface Props {
  card: Card
  /** Reste face cachée (ex. carte trouée du croupier). */
  hidden?: boolean
  small?: boolean
  skin?: SkinId
  dealIndex?: number
  /** Cadence : joueurs = fast, croupier fin de manche = slow. */
  pace?: DealPace
  shoeRef: RefObject<HTMLElement | null>
}

export const DEAL_PACE = {
  fast: { stagger: 110, flip: 420 },
  normal: { stagger: 180, flip: 700 },
  slow: { stagger: 420, flip: 1100 },
} as const

/** Délai jusqu’au retournement face visible (ms). */
export function dealRevealMs(dealIndex: number, pace: DealPace = 'fast'): number {
  const p = DEAL_PACE[pace]
  return dealIndex * p.stagger + p.flip
}

/**
 * Carte qui part du sabot face cachée, puis se retourne (suspense à la online).
 */
export function DealtCard({
  card,
  hidden,
  small,
  skin,
  dealIndex = 0,
  pace = 'normal',
  shoeRef,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null)
  const [faceUp, setFaceUp] = useState(false)
  const { stagger, flip } = DEAL_PACE[pace]

  useLayoutEffect(() => {
    const el = ref.current
    const shoe = shoeRef.current
    if (!el) return
    if (!shoe) {
      setOffset({ x: 0, y: 0 })
      return
    }
    const a = shoe.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    setOffset({
      x: a.left + a.width / 2 - (b.left + b.width / 2),
      y: a.top + a.height / 2 - (b.top + b.height / 2),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    setFaceUp(false)
    if (hidden) return
    const t = window.setTimeout(() => setFaceUp(true), dealIndex * stagger + flip)
    return () => window.clearTimeout(t)
  }, [card.rank, card.suit, hidden, dealIndex, stagger, flip])

  const style = offset
    ? ({
        '--from-x': `${Math.round(offset.x)}px`,
        '--from-y': `${Math.round(offset.y)}px`,
        animationDelay: `${dealIndex * stagger}ms`,
      } as CSSProperties)
    : undefined

  const showBack = hidden || !faceUp
  const paceClass = pace === 'fast' ? styles.dealtFast : pace === 'slow' ? styles.dealtSlow : ''

  return (
    <div
      ref={ref}
      className={[offset ? styles.dealt : styles.dealtPending, paceClass].filter(Boolean).join(' ')}
      style={style}
    >
      <CardView card={card} hidden={showBack} small={small} skin={skin} skipDealAnim />
    </div>
  )
}
