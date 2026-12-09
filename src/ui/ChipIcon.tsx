import type { CSSProperties } from 'react'

/** Petit jeton de casino (SVG) : remplace l'icône de dé pour les jetons. */
export function ChipIcon({ size = '1em', color = 'var(--pink, #ff8fb1)', title }: { size?: string; color?: string; title?: string }) {
  const style: CSSProperties = { width: size, height: size, verticalAlign: '-0.14em', flex: 'none' }
  return (
    <svg viewBox="0 0 32 32" style={style} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <circle cx="16" cy="16" r="15" fill={color} />
      <circle cx="16" cy="16" r="15" fill="none" stroke="#fff4ec" strokeWidth="4.2" strokeDasharray="5.9 5.9" />
      <circle cx="16" cy="16" r="9.6" fill="none" stroke="rgba(42,22,64,0.45)" strokeWidth="1.2" />
      <circle cx="16" cy="16" r="8.4" fill={color} />
      <circle cx="16" cy="16" r="4.2" fill="none" stroke="#fff4ec" strokeWidth="1.6" strokeDasharray="2.2 2.2" />
    </svg>
  )
}
