import type { CSSProperties } from 'react'
import styles from './BlackjackFanfare.module.css'

interface Props {
  playerName: string
  bet: number
  /** Mode TV : libellé gorgées / tournée. */
  tv?: boolean
}

/** Overlay célébration blackjack naturel (+ indices bières / tournée). */
export function BlackjackFanfare({ playerName, bet, tv }: Props) {
  const bubbles = Array.from({ length: 12 }, (_, i) => i)
  return (
    <div className={styles.overlay} role="status" aria-live="assertive">
      <div className={styles.burst} aria-hidden>
        {bubbles.map((i) => (
          <span key={i} className={styles.bubble} style={{ '--i': i } as CSSProperties}>
            <span className={styles.pint} />
          </span>
        ))}
      </div>
      <p className={styles.kicker}>{playerName}</p>
      <h2 className={styles.title}>BLACKJACK</h2>
      <p className={styles.sub}>
        {tv
          ? `Tournée générale · ${bet} gorgée${bet > 1 ? 's' : ''} pour les autres`
          : `Naturel · paie 3 pour 2`}
      </p>
      <div className={styles.bar} aria-hidden>
        <span className={styles.bottle} />
        <span className={styles.pintLarge} />
        <span className={styles.bottle} />
      </div>
    </div>
  )
}
