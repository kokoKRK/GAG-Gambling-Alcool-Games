/** Conversion jetons perdus → gorgées (règle maison GAG). */
export const DEFAULT_CHIPS_PER_SIP = 25

export function chipsToSips(chipsLost: number, chipsPerSip = DEFAULT_CHIPS_PER_SIP): number {
  if (chipsLost <= 0) return 0
  return Math.max(1, Math.ceil(chipsLost / chipsPerSip))
}
