/** Défis de soirée GAG — purement festifs, 18+. */
export const CHALLENGES: string[] = [
  'Tout le monde trinque — 1 gorgée collective.',
  'Le joueur avec le plus de jetons offre 1 gorgée au plus pauvre.',
  'Celui qui a le moins de gorgées… boit quand même 1 gorgée.',
  'Mime un croupier pendant 10 secondes ou bois.',
  'Raconte ton pire bluff. Si personne ne rit : 2 gorgées.',
  'Choisis quelqu’un qui boit avec toi (1 gorgée chacun).',
  'Pile ou face mental : si tu te trompes, 1 gorgée.',
  'Invente une règle de table pour 3 tours.',
  'Le prochain perdant à la roulette boit double.',
  'Change de place autour de l’écran ou bois.',
]

export function drawChallenge(random = Math.random): string {
  return CHALLENGES[Math.floor(random() * CHALLENGES.length)] ?? CHALLENGES[0]
}
