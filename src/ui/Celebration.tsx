import type { CSSProperties } from 'react'
import styles from './Celebration.module.css'

/** Grand panneau néon : « BLACKJACK ! ». `short` : version éclair (double, split). Le parent le retire ensuite. */
export function Celebration({ title, subtitle, short }: { title: string; subtitle?: string; short?: boolean }) {
  return (
    <div className={`${styles.overlay} ${short ? styles.short : ''}`} role="status" aria-live="assertive">
      <div className={styles.rays} />
      {Array.from({ length: 18 }, (_, i) => (
        <span
          key={i}
          className={styles.chip}
          style={{ '--x': `${(i * 53) % 100}%`, '--d': `${(i % 6) * 0.18}s`, '--r': `${(i * 37) % 360}deg` } as CSSProperties}
        />
      ))}
      <div className={styles.sign}>
        <p className={styles.title}>{title}</p>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
    </div>
  )
}
