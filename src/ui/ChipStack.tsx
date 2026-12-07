import type { CSSProperties } from 'react'
import styles from './ChipStack.module.css'

/**
 * Une mise affichée comme un tas de jetons (1 jeton = 1 gorgée).
 * Piles de 5 (comme au casino) posées côte à côte, pour compter d'un coup d'œil.
 */
export function ChipStack({
  n,
  color = 'var(--amber)',
  size = 'md',
  perColumn = 5,
  label,
}: {
  n: number
  color?: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  perColumn?: number
  label?: string
}) {
  if (n <= 0) return null
  const columns: number[] = []
  for (let left = Math.min(n, perColumn * 6); left > 0; left -= perColumn) columns.push(Math.min(perColumn, left))
  return (
    <span
      className={`${styles.stacks} ${styles[size]}`}
      style={{ '--chip': color } as CSSProperties}
      role="img"
      aria-label={label ?? `${n} jeton${n > 1 ? 's' : ''}`}
      title={label ?? `${n}`}
    >
      {columns.map((count, c) => (
        <span key={c} className={styles.column}>
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={styles.chip} style={{ '--k': i } as CSSProperties} />
          ))}
        </span>
      ))}
    </span>
  )
}
