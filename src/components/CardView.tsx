import { useEffect, useState } from 'react'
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
}: Props) {
  const [ready, setReady] = useState(false)
  const showBack = hidden || !card

  useEffect(() => {
    setReady(false)
    const t = window.setTimeout(() => setReady(true), Math.max(40, dealIndex * 70))
    return () => window.clearTimeout(t)
  }, [card?.rank, card?.suit, hidden, dealIndex])

  const theme = THEME[skin] ?? styles.felt
  const red = card ? isRed(card) : false

  return (
    <div
      className={styles.scene}
      style={{ animationDelay: `${dealIndex * 70}ms` }}
    >
      <div
        className={`${styles.card} ${small ? styles.small : ''} ${showBack || !ready ? styles.flipped : ''}`}
      >
        <div className={styles.inner}>
          <div className={`${styles.face} ${red ? styles.red : styles.black}`} aria-hidden={showBack}>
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
            aria-label={showBack ? 'Carte cachée' : undefined}
          >
            <span className={styles.monogram}>GAG</span>
          </div>
        </div>
      </div>
    </div>
  )
}
