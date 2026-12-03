/**
 * GAG - Gambling Alcool Games (18+, AUCUN argent réel)
 *
 * Types et utilitaires de cartes partagés entre les jeux (Blackjack, Poker...).
 * Module sans dépendance, sans UI, fonctions pures (le hasard est injectable).
 *
 * NB : les exports historiques (Suit/Rank/Card, SUITS, RANKS, RandomFn, createDeck, shuffle,
 * draw, cardLabel, isRed, rankValue) sont conservés tels quels pour ne pas casser
 * `poker.ts` et `CardView.tsx`. Les ajouts sont rétro-compatibles.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Couleur d'une carte (symbole Unicode). */
export type Suit = '♠' | '♥' | '♦' | '♣'

/** Valeur faciale d'une carte (As = 'A', Valet = 'J', Dame = 'Q', Roi = 'K'). */
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K'

export interface Card {
  suit: Suit
  rank: Rank
}

/**
 * Fonction aléatoire injectable : doit renvoyer un nombre dans [0, 1[
 * (même contrat que `Math.random`).
 */
export type RandomFn = () => number

/** Options pour choisir la source de hasard : fonction explicite ou graine. */
export interface RngOptions {
  /** Fonction aléatoire personnalisée (prioritaire sur `seed`). */
  readonly rng?: RandomFn
  /** Graine pour un hasard déterministe (utile pour les tests / replays). */
  readonly seed?: number | string
}

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

export const SUITS: Suit[] = ['♠', '♥', '♦', '♣']
export const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

/** Noms français des couleurs. */
export const SUIT_NAMES_FR: Readonly<Record<Suit, string>> = {
  '♠': 'pique',
  '♥': 'cœur',
  '♦': 'carreau',
  '♣': 'trèfle',
}

/** Force d'un rang (2 → 2 ... K → 13, As haut = 14). Pratique pour le poker. */
export const RANK_ORDER: Readonly<Record<Rank, number>> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
}

/** Nombre de cartes dans un jeu standard. */
export const STANDARD_DECK_SIZE = 52

// ---------------------------------------------------------------------------
// Hasard
// ---------------------------------------------------------------------------

/** Hache une graine (nombre ou texte) en entier 32 bits non signé. */
function hashSeed(seed: number | string): number {
  const str = String(seed)
  let h = 1779033703 ^ str.length
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Crée un générateur pseudo-aléatoire déterministe (mulberry32).
 * Même graine => même suite de nombres. Le générateur est *avec état* :
 * réutilisez la même instance pour continuer la séquence.
 */
export function createSeededRng(seed: number | string): RandomFn {
  let a = hashSeed(seed)
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Détermine la fonction aléatoire à utiliser : `rng` > `seed` > `Math.random`. */
export function resolveRng(options?: RngOptions): RandomFn {
  if (options?.rng) return options.rng
  if (options?.seed !== undefined) return createSeededRng(options.seed)
  return Math.random
}

/** Entier aléatoire dans [0, maxExclusive[, robuste si `rng()` renvoie 1 par erreur. */
export function randomInt(maxExclusive: number, rng: RandomFn = Math.random): number {
  const value = Math.floor(rng() * maxExclusive)
  return Math.min(Math.max(value, 0), maxExclusive - 1)
}

// ---------------------------------------------------------------------------
// Paquet
// ---------------------------------------------------------------------------

/**
 * Crée un paquet ordonné (non mélangé) de `deckCount` jeux de 52 cartes (défaut : 1).
 */
export function createDeck(deckCount = 1): Card[] {
  if (!Number.isInteger(deckCount) || deckCount < 1) {
    throw new RangeError(`deckCount doit être un entier >= 1 (reçu : ${deckCount})`)
  }
  const deck: Card[] = []
  for (let d = 0; d < deckCount; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push({ suit, rank })
      }
    }
  }
  return deck
}

/**
 * Mélange Fisher-Yates avec RNG injectable.
 * Pure : renvoie une NOUVELLE liste, l'entrée n'est pas modifiée.
 */
export function shuffle<T = Card>(items: readonly T[], random: RandomFn = Math.random): T[] {
  const next = items.slice()
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, random)
    const tmp = next[i] as T
    next[i] = next[j] as T
    next[j] = tmp
  }
  return next
}

/** Crée un paquet déjà mélangé. */
export function createShuffledDeck(deckCount = 1, rng: RandomFn = Math.random): Card[] {
  return shuffle(createDeck(deckCount), rng)
}

/** Retire `n` cartes du dessus du paquet (index 0 = dessus). Pure, ne lève pas d'erreur. */
export function draw(deck: readonly Card[], n = 1): { cards: Card[]; deck: Card[] } {
  return { cards: deck.slice(0, n), deck: deck.slice(n) }
}

/**
 * Comme `draw`, mais lève une erreur si le paquet est insuffisant.
 */
export function drawCards(
  deck: readonly Card[],
  count = 1,
): { readonly drawn: Card[]; readonly rest: Card[] } {
  if (count < 0 || deck.length < count) {
    throw new RangeError(
      `Paquet insuffisant : ${count} carte(s) demandée(s), ${deck.length} restante(s)`,
    )
  }
  return { drawn: deck.slice(0, count), rest: deck.slice(count) }
}

// ---------------------------------------------------------------------------
// Utilitaires de carte
// ---------------------------------------------------------------------------

/** Affichage court, ex. "A♠", "10♥". */
export function cardLabel(card: Card): string {
  return `${card.rank}${card.suit}`
}

/** Affichage d'une main, ex. "A♠ 10♥". */
export function handLabel(cards: readonly Card[]): string {
  return cards.map(cardLabel).join(' ')
}

/** Identifiant texte stable d'une carte, ex. "A♠". */
export function cardKey(card: Card): string {
  return `${card.rank}${card.suit}`
}

/** Égalité de deux cartes (même rang et même couleur). */
export function cardsEqual(a: Card, b: Card): boolean {
  return a.rank === b.rank && a.suit === b.suit
}

export function isRed(card: Card): boolean {
  return card.suit === '♥' || card.suit === '♦'
}

/** Valeur numérique du rang pour comparer (As haut = 14). */
export function rankValue(rank: Rank): number {
  return RANK_ORDER[rank]
}

/** Compare deux rangs (négatif si a < b). As haut. Utile pour le poker. */
export function compareRank(a: Rank, b: Rank): number {
  return RANK_ORDER[a] - RANK_ORDER[b]
}

/** Rang figure (J, Q, K) ? */
export function isFaceRank(rank: Rank): boolean {
  return rank === 'J' || rank === 'Q' || rank === 'K'
}
