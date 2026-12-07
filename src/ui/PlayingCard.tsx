import type { CSSProperties } from 'react'
import styles from './PlayingCard.module.css'

export interface CardLike {
  rank: string
  suit: string
}

interface Props {
  card?: CardLike | null
  /** Carte retournée (dos visible). Passer de true à false la retourne en 3D. */
  hidden?: boolean
  /** Rang dans la donne : décale l'animation d'arrivée. */
  index?: number
  size?: 'sm' | 'md' | 'lg'
  dim?: boolean
}

const RED = new Set(['♥', '♦'])

export function PlayingCard({ card, hidden, index = 0, size = 'md', dim }: Props) {
  const style = { '--i': index } as CSSProperties
  const red = card ? RED.has(card.suit) : false
  return (
    <div className={`${styles.card} ${styles[size]} ${dim ? styles.dim : ''}`} style={style}>
      <div className={`${styles.inner} ${hidden || !card ? styles.flipped : ''}`}>
        <div className={`${styles.face} ${red ? styles.red : ''}`} aria-label={card && !hidden ? `${card.rank}${card.suit}` : undefined}>
          {card && !hidden && (
            <>
              <span className={styles.corner}>
                {card.rank}
                <br />
                {card.suit}
              </span>
              <span className={styles.pip}>{card.suit}</span>
              <span className={`${styles.corner} ${styles.cornerBottom}`}>
                {card.rank}
                <br />
                {card.suit}
              </span>
            </>
          )}
        </div>
        <div className={styles.back} aria-label="Carte cachée">
          <span>GAG</span>
        </div>
      </div>
    </div>
  )
}

export function CardRow({
  cards,
  hiddenFrom,
  size,
  dimmed,
  fan,
}: {
  cards: CardLike[]
  hiddenFrom?: number
  size?: Props['size']
  dimmed?: boolean
  /** Cartes qui se chevauchent (mains longues). */
  fan?: boolean
}) {
  return (
    <div className={`${styles.row} ${fan || cards.length > 4 ? styles.fan : ''}`}>
      {cards.map((c, i) => (
        <PlayingCard key={i} card={c} hidden={hiddenFrom !== undefined && i >= hiddenFrom} index={i} size={size} dim={dimmed} />
      ))}
    </div>
  )
}
