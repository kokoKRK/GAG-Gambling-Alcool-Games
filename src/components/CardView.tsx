import type { Card } from '../games/cards'
import { isRed } from '../games/cards'
import styles from './CardView.module.css'

interface Props {
  card?: Card
  hidden?: boolean
  small?: boolean
}

export function CardView({ card, hidden, small }: Props) {
  if (hidden || !card) {
    return <div className={`${styles.card} ${styles.back} ${small ? styles.small : ''}`} aria-label="Carte cachée" />
  }
  const red = isRed(card)
  return (
    <div
      className={`${styles.card} ${red ? styles.red : styles.black} ${small ? styles.small : ''}`}
      aria-label={`${card.rank} ${card.suit}`}
    >
      <span className={styles.rank}>{card.rank}</span>
      <span className={styles.suit}>{card.suit}</span>
    </div>
  )
}
