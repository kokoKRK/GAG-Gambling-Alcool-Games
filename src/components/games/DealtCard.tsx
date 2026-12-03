import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { Card } from '../../games/cards'
import type { SkinId } from '../../shop/types'
import { CardView } from '../CardView'
import styles from './BlackjackTable.module.css'

interface Props {
  card: Card
  hidden?: boolean
  small?: boolean
  skin?: SkinId
  /** Rang de distribution (décale l'animation de chaque carte). */
  dealIndex?: number
  /** Élément « sabot » d'où la carte part. */
  shoeRef: RefObject<HTMLElement | null>
}

/**
 * Carte (CardView) qui glisse depuis le sabot vers sa position finale.
 * Le décalage sabot → destination est mesuré une fois au montage et passé en variables CSS.
 */
export function DealtCard({ card, hidden, small, skin, dealIndex = 0, shoeRef }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null)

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
    // Mesure unique au montage : la carte est identifiée par sa clé React.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const style = offset
    ? ({
        '--from-x': `${Math.round(offset.x)}px`,
        '--from-y': `${Math.round(offset.y)}px`,
        animationDelay: `${dealIndex * 110}ms`,
      } as CSSProperties)
    : undefined

  return (
    <div ref={ref} className={offset ? styles.dealt : styles.dealtPending} style={style}>
      <CardView card={card} hidden={hidden} small={small} skin={skin} dealIndex={dealIndex} />
    </div>
  )
}
