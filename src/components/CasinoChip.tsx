import type { CSSProperties } from 'react'
import type { ChipSkinId } from '../shop/types'
import styles from './CasinoChip.module.css'

export type { ChipSkinId }

/** Couleurs casino classiques par dénomination. */
export const CHIP_VALUE_COLORS: Record<number, { face: string; rim: string; ink: string }> = {
  1: { face: '#f5f0e6', rim: '#c9a227', ink: '#1a1a1a' },
  2: { face: '#e8d5f2', rim: '#8a6a9a', ink: '#1a1a1a' },
  5: { face: '#f2e8d5', rim: '#8a8a8a', ink: '#1a1a1a' },
  10: { face: '#c45c4a', rim: '#f2e8d5', ink: '#fff' },
  25: { face: '#2f6b4f', rim: '#f2e8d5', ink: '#fff' },
  50: { face: '#2a5f9e', rim: '#f2e8d5', ink: '#fff' },
  100: { face: '#1a1a1c', rim: '#c9a227', ink: '#f2e8d5' },
  500: { face: '#5b3a8c', rim: '#e0b93c', ink: '#fff' },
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
  // Les skins brass/neon imposent leur palette via CSS — ne pas écraser en inline.
  const colorVars =
    skin === 'classic' || !skin
      ? ({
          '--chip-face': palette.face,
          '--chip-rim': palette.rim,
          '--chip-ink': palette.ink,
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
}

export function ChipStack({
  amount,
  playerName,
  playerInitial,
  skin = 'classic',
  size = 'md',
}: ChipStackProps) {
  const parts = breakIntoChips(amount)
  const flat: number[] = []
  for (const p of parts) {
    for (let i = 0; i < p.count; i++) flat.push(p.value)
  }
  if (flat.length === 0) return null
  return (
    <span className={styles.stack} title={`${playerName} : ${amount} GAG$`}>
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
