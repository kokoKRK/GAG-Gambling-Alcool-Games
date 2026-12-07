import type { CSSProperties } from 'react'
import styles from './PlayingCard.module.css'

export interface CardLike {
  rank: string
  suit: string
}

interface Props {
  card?: CardLike | null
  /** Carte retournée (dos visible). */
  hidden?: boolean
  /** Rang dans la donne : décale l'animation d'arrivée. */
  index?: number
  size?: 'sm' | 'md' | 'lg'
  dim?: boolean
}

const RED = new Set(['♥', '♦'])

export function PlayingCard({ card, hidden, index = 0, size = 'md', dim }: Props) {
  const style = { '--i': index } as CSSProperties
  if (hidden || !card) {
    return <div className={`${styles.card} ${styles[size]} ${styles.back}`} style={style} aria-label="Carte cachée" />
  }
  const red = RED.has(card.suit)
  return (
    <div
      className={`${styles.card} ${styles[size]} ${red ? styles.red : ''} ${dim ? styles.dim : ''}`}
      style={style}
      aria-label={`${card.rank}${card.suit}`}
    >
      <span className={styles.corner}>
        {card.rank}
        <br />
        {card.suit}
      </span>
      <span className={styles.pip}>{card.suit}</span>
    </div>
  )
}

export function CardRow({ cards, hiddenFrom, size, dimmed }: { cards: CardLike[]; hiddenFrom?: number; size?: Props['size']; dimmed?: boolean }) {
  return (
    <div className={styles.row}>
      {cards.map((c, i) => (
        <PlayingCard key={`${i}-${c.rank}${c.suit}`} card={c} hidden={hiddenFrom !== undefined && i >= hiddenFrom} index={i} size={size} dim={dimmed} />
      ))}
    </div>
  )
}
