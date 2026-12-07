/** Économie salon TV : on mise des gorgées, pas de GAG$. */
export const TV_START_GORGES = 15
export const GORGE_CHIPS = [1, 2, 5] as const
export const GORGE_UNIT = 'gorgées'
export const GORGE_UNIT_ONE = 'gorgée'

export function gorgeLabel(n: number): string {
  return `${n} ${n === 1 ? GORGE_UNIT_ONE : GORGE_UNIT}`
}
