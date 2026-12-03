import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { Card } from '../../games/cards'
import type { SkinId } from '../../shop/types'
import { CardView } from '../CardView'
import styles from './BlackjackTable.module.css'

interface Props {
  card: Card
  /** Reste face cachée (ex. carte trouée du croupier). */
  hidden?: boolean
  small?: boolean
  skin?: SkinId
  dealIndex?: number
  shoeRef: RefObject<HTMLElement | null>
}

/**
 * Carte qui part du sabot face cachée, puis se retourne (suspense à la online).
 */
export function DealtCard({ card, hidden, small, skin, dealIndex = 0, shoeRef }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null)
  const [faceUp, setFaceUp] = useState(false)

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
    // Arrive cachée, puis flip (délai = trajet + suspense)
    const t = window.setTimeout(() => setFaceUp(true), dealIndex * 160 + 520)
    return () => window.clearTimeout(t)
  }, [card.rank, card.suit, hidden, dealIndex])

  const style = offset
    ? ({
        '--from-x': `${Math.round(offset.x)}px`,
        '--from-y': `${Math.round(offset.y)}px`,
        animationDelay: `${dealIndex * 160}ms`,
      } as CSSProperties)
    : undefined

  const showBack = hidden || !faceUp

  return (
    <div ref={ref} className={offset ? styles.dealt : styles.dealtPending} style={style}>
      <CardView card={card} hidden={showBack} small={small} skin={skin} dealIndex={0} />
    </div>
  )
}
