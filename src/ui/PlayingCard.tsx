import { useEffect, useRef, useState, type CSSProperties } from 'react'
import styles from './PlayingCard.module.css'

export interface CardLike {
  rank: string
  suit: string
}

/** Rythme d'une carte : elle glisse face cachée, marque une pause, puis se retourne. */
export const CARD_ARRIVE_MS = 750
export const CARD_PAUSE_MS = 550
export const CARD_FLIP_MS = 700
/** Temps total pour qu'une carte soit posée et lisible. */
export const CARD_READY_MS = CARD_ARRIVE_MS + CARD_PAUSE_MS + CARD_FLIP_MS

interface Props {
  card?: CardLike | null
  /** Carte retournée (dos visible). Passer de true à false la retourne en 3D. */
  hidden?: boolean
  /** Attente (ms) avant que la carte quitte le sabot. */
  delay?: number
  size?: 'sm' | 'md' | 'lg'
  dim?: boolean
}

const RED = new Set(['♥', '♦'])

export function PlayingCard({ card, hidden, delay = 0, size = 'md', dim }: Props) {
  // La carte arrive toujours face cachée ; on la dévoile une fois posée.
  const [landed, setLanded] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setLanded(true), delay + CARD_ARRIVE_MS + CARD_PAUSE_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seul le délai d'arrivée compte
  }, [])
  const style = { '--delay': `${delay}ms`, '--arrive': `${CARD_ARRIVE_MS}ms`, '--flip': `${CARD_FLIP_MS}ms` } as CSSProperties
  const red = card ? RED.has(card.suit) : false
  const faceUp = Boolean(card) && !hidden && landed
  return (
    <div className={`${styles.card} ${styles[size]} ${dim ? styles.dim : ''} ${faceUp ? styles.up : ''}`} style={style}>
      <div className={`${styles.inner} ${faceUp ? '' : styles.flipped}`}>
        <div className={`${styles.face} ${red ? styles.red : ''}`} aria-label={card && !hidden ? `${card.rank}${card.suit}` : undefined}>
          {card && !hidden && (
            <>
              <span className={styles.corner}>
                <b>{card.rank}</b>
                {card.suit}
              </span>
              <span className={`${styles.center} ${card.rank.length > 1 ? styles.wide : ''}`}>
                <b>{card.rank}</b>
                <i>{card.suit}</i>
              </span>
              <span className={`${styles.corner} ${styles.cornerBottom}`}>
                <b>{card.rank}</b>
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

/** Écart entre deux cartes distribuées en même temps dans une même rangée. */
export const DEAL_STAGGER_MS = 650

export function CardRow({
  cards,
  hiddenFrom,
  size,
  dimmed,
  fan,
  baseDelay = 0,
  stagger = DEAL_STAGGER_MS,
}: {
  cards: CardLike[]
  hiddenFrom?: number
  size?: Props['size']
  dimmed?: boolean
  /** Cartes qui se chevauchent (mains longues). */
  fan?: boolean
  /** Attente avant la première carte, seulement quand la rangée était vide. */
  baseDelay?: number
  /** Écart entre les cartes données d'un coup (ex. tour de table complet). */
  stagger?: number
}) {
  // Les cartes déjà posées ne rejouent pas leur arrivée ; les nouvelles partent l'une après l'autre.
  const seen = useRef(0)
  const before = seen.current > cards.length ? 0 : seen.current
  useEffect(() => {
    seen.current = cards.length
  })
  return (
    <div className={`${styles.row} ${fan || cards.length > 4 ? styles.fan : ''}`}>
      {cards.map((c, i) => {
        const n = i - before
        const delay = n < 0 ? 0 : (before === 0 ? baseDelay : 0) + n * stagger
        return (
          <PlayingCard
            key={`${i}-${c.rank}${c.suit}`}
            card={c}
            hidden={hiddenFrom !== undefined && i >= hiddenFrom}
            delay={delay}
            size={size}
            dim={dimmed}
          />
        )
      })}
    </div>
  )
}
