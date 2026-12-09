/**
 * Un joueur par téléphone. Quand un téléphone arrive avec un pseudo déjà assis :
 * - si l'autre téléphone est encore connecté, on refuse (pas de « Korto 2 ») ;
 * - sinon c'est le même joueur qui revient (onglet fermé, navigateur vidé…) :
 *   il reprend sa place, ses gorgées et ses jetons.
 */
export type SeatDecision =
  | { kind: 'known' }
  | { kind: 'new' }
  | { kind: 'takeover'; from: string }
  | { kind: 'refuse'; reason: string }

const norm = (s: string) => s.trim().toLocaleLowerCase('fr')

export function decideSeat(
  players: { id: string; name: string }[],
  isOnline: (id: string) => boolean,
  pid: string,
  name: string,
): SeatDecision {
  if (players.some((p) => p.id === pid)) return { kind: 'known' }
  const same = players.find((p) => norm(p.name) === norm(name))
  if (!same) return { kind: 'new' }
  if (isOnline(same.id)) return { kind: 'refuse', reason: `« ${same.name} » est déjà à la table sur un autre téléphone. Choisis un autre pseudo.` }
  return { kind: 'takeover', from: same.id }
}
