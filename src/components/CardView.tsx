import { useEffect, useRef, useState } from 'react'
import type { Card } from '../games/cards'
import { isRed } from '../games/cards'
import type { SkinId } from '../shop/types'
import styles from './CardView.module.css'

interface Props {
  card?: Card
  hidden?: boolean
  small?: boolean
  skin?: SkinId
  dealIndex?: number
  /** Désactive l’anim d’entrée (quand DealtCard gère le vol depuis le sabot). */
  skipDealAnim?: boolean
}

const THEME: Record<SkinId, string> = {
  'felt-classic': styles.felt,
  'oxblood-noir': styles.oxblood,
  'brass-luxe': styles.brass,
  'smoke-neon': styles.teal,
  'smoke-teal': styles.teal,
  'ivory-vintage': styles.ivory,
  'croupier-ink': styles.ink,
  'emerald-velvet': styles.emerald,
  'midnight-gold': styles.midnight,
}

export function CardView({
  card,
  hidden,
  small,
  skin = 'felt-classic',
  dealIndex = 0,
  skipDealAnim = false,
}: Props) {
  const [ready, setReady] = useState(skipDealAnim)
  const [lifting, setLifting] = useState(false)
  const prevHidden = useRef(hidden)
  const showBack = hidden || !card

  useEffect(() => {
    if (skipDealAnim) {
      setReady(true)
      return
    }
    setReady(false)
    const t = window.setTimeout(() => setReady(true), Math.max(40, dealIndex * 70))
    return () => window.clearTimeout(t)
  }, [card?.rank, card?.suit, hidden, dealIndex, skipDealAnim])

  // Vrai retournement 3D quand on passe dos → face
  useEffect(() => {
    const wasBack = prevHidden.current || !card
    prevHidden.current = hidden
    if (wasBack && !showBack) {
      setLifting(true)
      const t = window.setTimeout(() => setLifting(false), 900)
      return () => window.clearTimeout(t)
    }
  }, [showBack, hidden, card])

  const theme = THEME[skin] ?? styles.felt
  const red = card ? isRed(card) : false
  const faceDown = showBack || !ready

  return (
    <div
      className={styles.scene}
      style={skipDealAnim ? undefined : { animationDelay: `${dealIndex * 70}ms` }}
    >
      <div
        className={[
          styles.card,
          small ? styles.small : '',
          faceDown ? styles.flipped : '',
          lifting ? styles.lifting : '',
          skipDealAnim ? styles.noDealIn : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className={styles.inner}>
          <div className={`${styles.face} ${red ? styles.red : styles.black}`} aria-hidden={faceDown}>
            {card && (
              <>
                <span className={styles.corner}>
                  <span>{card.rank}</span>
                  <span>{card.suit}</span>
                </span>
                <span className={styles.pip}>{card.suit}</span>
                <span className={`${styles.corner} ${styles.cornerBottom}`}>
                  <span>{card.rank}</span>
                  <span>{card.suit}</span>
                </span>
              </>
            )}
          </div>
          <div
            className={`${styles.backFace} ${theme}`}
            aria-label={faceDown ? 'Carte cachée' : undefined}
          >
            <span className={styles.monogram}>GAG</span>
          </div>
        </div>
      </div>
    </div>
  )
}
