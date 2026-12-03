import type { Player, SipEvent } from '../store/partyStore'

export function buildPartyReport(players: Player[], history: SipEvent[]): string {
  const lines = [
    'GAG — Rapport de soirée (18+)',
    `Généré le ${new Date().toLocaleString('fr-FR')}`,
    '',
    '— Joueurs —',
      ...players.map(
      (p) =>
        `${p.name}: ${p.chips} jetons | ${p.coins ?? 0} GAG$ | ${p.totalSips} gorgées | stock ${p.sipBank ?? 0}`,
    ),
    '',
    '— Historique gorgées —',
    ...(history.length
      ? history.map((e) => {
          const name = players.find((p) => p.id === e.playerId)?.name ?? e.playerId
          const t = new Date(e.at).toLocaleTimeString('fr-FR')
          return `${t} · ${name} · ${e.sips} · ${e.reason}`
        })
      : ['(vide)']),
    '',
    'Aucun argent réel. Buvez responsablement.',
  ]
  return lines.join('\n')
}
