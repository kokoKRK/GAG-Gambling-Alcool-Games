import type { CSSProperties } from 'react'
import styles from './BeerBet.module.css'

/**
 * Une mise affichée comme une chope de bière + le nombre de gorgées.
 * Le sous-bock prend la couleur du joueur.
 */
export function BeerBet({
  n,
  color = 'var(--amber)',
  size = 'md',
  label,
}: {
  n: number
  color?: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  label?: string
}) {
  if (n <= 0) return null
  const text = label ?? `${n} gorgée${n > 1 ? 's' : ''}`
  return (
    <span className={`${styles.bet} ${styles[size]}`} style={{ '--coaster': color } as CSSProperties} role="img" aria-label={text} title={text}>
      <svg className={styles.mug} viewBox="0 0 40 48" aria-hidden>
        <ellipse cx="18" cy="45" rx="17" ry="3" fill="var(--coaster)" opacity="0.85" />
        <path d="M30 17h3.5a5.5 5.5 0 0 1 5.5 5.5v6a5.5 5.5 0 0 1-5.5 5.5H30" fill="none" stroke="#f4ecdc" strokeWidth="3.2" opacity="0.9" />
        <path d="M5 14h26l-1.6 27.5A3 3 0 0 1 26.4 44H9.6a3 3 0 0 1-3-2.5Z" fill="#f0a83a" />
        <path d="M5 14h26l-1.6 27.5A3 3 0 0 1 26.4 44H9.6a3 3 0 0 1-3-2.5Z" fill="url(#beer-shade)" />
        <defs>
          <linearGradient id="beer-shade" x1="0" x2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
            <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#5a2a00" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <circle cx="13" cy="30" r="1.2" fill="#fff" opacity="0.55" />
        <circle cx="21" cy="36" r="0.9" fill="#fff" opacity="0.5" />
        <circle cx="17" cy="24" r="0.8" fill="#fff" opacity="0.5" />
        <path d="M3.5 15.5c-2-4 1-8 5-7.2 1-4 6.5-5.2 9-2 2.8-3 8.6-2 9.4 2.4 3.8-.6 6.6 3 4.6 6.8Z" fill="#fbf4e6" />
      </svg>
      <span className={styles.n}>{n}</span>
    </span>
  )
}
