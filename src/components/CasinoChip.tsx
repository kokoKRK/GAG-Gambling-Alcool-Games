import type { CSSProperties } from 'react'
import type { ChipSkinId } from '../shop/types'
import styles from './CasinoChip.module.css'

export type { ChipSkinId }

/** Couleurs casino riches par dénomination. */
export const CHIP_VALUE_COLORS: Record<number, { face: string; rim: string; ink: string; spot: string }> =
  {
    1: { face: '#f7f1e4', rim: '#d4af37', ink: '#1a1208', spot: '#2a5f9e' },
    2: { face: '#f3d4ea', rim: '#b76e9a', ink: '#2a1020', spot: '#7a3a62' },
    5: { face: '#c62828', rim: '#f5ebe0', ink: '#fff8f0', spot: '#f5ebe0' },
    10: { face: '#1e6b4a', rim: '#f5ebe0', ink: '#fff8f0', spot: '#f5ebe0' },
    25: { face: '#1f4f9c', rim: '#f5ebe0', ink: '#fff8f0', spot: '#f5ebe0' },
    50: { face: '#f0a020', rim: '#2a1a08', ink: '#1a1208', spot: '#2a1a08' },
    100: { face: '#141416', rim: '#d4af37', ink: '#f7e7a1', spot: '#d4af37' },
    500: { face: '#5b2d91', rim: '#e0b93c', ink: '#fff8f0', spot: '#e0b93c' },
  }

export const CHIP_DENOMS = [500, 100, 50, 25, 10, 5, 2, 1] as const

/** Décompose un montant en pile de jetons (gros d’abord). */
export function breakIntoChips(amount: number, maxPieces = 8): { value: number; count: number }[] {
  let left = Math.max(0, Math.floor(amount))
  const out: { value: number; count: number }[] = []
  let pieces = 0
  for (const d of CHIP_DENOMS) {
    if (left < d || pieces >= maxPieces) continue
    const n = Math.min(Math.floor(left / d), maxPieces - pieces)
    if (n <= 0) continue
    out.push({ value: d, count: n })
    left -= n * d
    pieces += n
  }
  if (left > 0 && pieces < maxPieces) out.push({ value: left, count: 1 })
  return out
}

interface CasinoChipProps {
  value: number
  mark?: string
  skin?: ChipSkinId
  size?: 'sm' | 'md' | 'lg'
  title?: string
  style?: CSSProperties
}

export function CasinoChip({
  value,
  mark,
  skin = 'classic',
  size = 'md',
  title,
  style,
}: CasinoChipProps) {
  const nearest =
    CHIP_DENOMS.find((d) => d <= value) ??
    (value > 0 ? CHIP_DENOMS[CHIP_DENOMS.length - 1] : 5)
  const palette = CHIP_VALUE_COLORS[nearest] ?? CHIP_VALUE_COLORS[5]
  const colorVars =
    skin === 'classic' || !skin
      ? ({
          '--chip-face': palette.face,
          '--chip-rim': palette.rim,
          '--chip-ink': palette.ink,
          '--chip-spot': palette.spot,
        } as CSSProperties)
      : undefined
  return (
    <span
      className={`${styles.chip} ${styles[size]} ${styles[skin] ?? ''}`}
      data-skin={skin}
      style={{ ...style, ...colorVars }}
      title={title ?? `${value}`}
      aria-hidden={!title}
    >
      <span className={styles.edge} aria-hidden />
      <span className={styles.inner}>
        {mark ? <b className={styles.mark}>{mark}</b> : <b className={styles.val}>{value}</b>}
      </span>
    </span>
  )
}

interface ChipStackProps {
  amount: number
  playerName: string
  playerInitial: string
  skin?: ChipSkinId
  size?: 'sm' | 'md' | 'lg'
  unit?: string
}

export function ChipStack({
  amount,
  playerName,
  playerInitial,
  skin = 'classic',
  size = 'md',
  unit = 'GAG$',
}: ChipStackProps) {
  const parts = breakIntoChips(amount)
  const flat: number[] = []
  for (const p of parts) {
    for (let i = 0; i < p.count; i++) flat.push(p.value)
  }
  if (flat.length === 0) return null
  return (
    <span className={styles.stack} title={`${playerName} : ${amount} ${unit}`}>
      {flat.map((v, i) => (
        <CasinoChip
          key={`${v}-${i}`}
          value={v}
          mark={i === flat.length - 1 ? playerInitial : undefined}
          skin={skin}
          size={size}
          style={{ zIndex: i + 1, marginLeft: i === 0 ? 0 : -10, marginBottom: i * 2 }}
        />
      ))}
      <i className={styles.badge}>{amount}</i>
    </span>
  )
}
