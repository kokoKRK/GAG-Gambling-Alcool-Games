/**
 * GAG - Gambling Alcool Games (18+, AUCUN argent réel)
 *
 * Logique du Blackjack (sans UI) : joueurs contre le croupier, tour par tour.
 *
 * Principes :
 *  - Fonctions PURES : chaque fonction renvoie un nouvel état, l'ancien n'est jamais muté.
 *  - Hasard injectable : `rng` (fonction () => [0,1[) ou `seed`. Avec une graine, créez UNE
 *    instance via `createSeededRng(seed)` et repassez-la aux fonctions qui piochent
 *    (dealInitial, playerHit, playerDouble, resolveDealer) pour une partie rejouable.
 *  - Les jetons perdus sur une manche sont convertis en gorgées (1 gorgée / 25 jetons par défaut).
 *
 * Déroulement d'une manche :
 *   createTable -> placeBet (x joueurs) -> dealInitial -> playerHit / playerStand / playerDouble
 *   (chacun son tour) -> resolveDealer -> settleRound -> startNextRound -> ...
 *
 * Règles implémentées (version « casino standard », simplifiée) :
 *  - 52 cartes (configurable en plusieurs jeux), remélange quand le sabot est bas.
 *  - Valeurs : 2-10 = valeur faciale, J/Q/K = 10, As = 1 ou 11 (main « souple » si un As vaut 11).
 *  - Blackjack naturel (As + figure/10 sur les 2 premières cartes) paye 3:2.
 *  - Le croupier tire jusqu'à 17 et s'arrête sur 17 (option : tire sur 17 souple).
 *  - Le croupier regarde sa carte cachée dès la distribution : s'il a un blackjack, la manche
 *    se règle immédiatement (les joueurs perdent, sauf blackjack = égalité).
 *  - Doubler : uniquement sur les 2 premières cartes, mise doublée, exactement 1 carte, puis on reste.
 *  - Pas de split ni d'assurance (volontairement, pour garder un jeu de soirée rapide).
 */

import {
  RANK_ORDER,
  cardKey,
  createDeck,
  createShuffledDeck,
  drawCards,
  resolveRng,
  shuffle,
} from './cards'
import type { Card, RandomFn, Rank, RngOptions, Suit } from './cards'

// Ré-exports demandés : types et fonctions de base du paquet.
export { createDeck, shuffle }
export type { Card, Rank, Suit }

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Actions possibles pour un joueur pendant son tour. */
export type BlackjackAction = 'hit' | 'stand' | 'double'

/**
 * Phase de la manche :
 *  - betting     : les joueurs misent
 *  - playerTurns : les joueurs jouent l'un après l'autre
 *  - dealerTurn  : le croupier doit jouer (voir `resolveDealer`)
 *  - settlement  : le croupier a fini, la manche attend `settleRound`
 *  - roundOver   : manche réglée (voir `startNextRound`)
 */
export type BlackjackPhase = 'betting' | 'playerTurns' | 'dealerTurn' | 'settlement' | 'roundOver'

/**
 * Statut d'un joueur dans la manche :
 *  - idle     : pas de mise (ne joue pas cette manche)
 *  - ready    : mise placée, en attente de la distribution
 *  - waiting  : cartes distribuées, attend son tour
 *  - playing  : c'est son tour
 *  - stood    : a pris « stand » (ou 21 / double terminé)
 *  - busted   : a dépassé 21
 *  - blackjack: blackjack naturel
 */
export type BlackjackPlayerStatus =
  | 'idle'
  | 'ready'
  | 'waiting'
  | 'playing'
  | 'stood'
  | 'busted'
  | 'blackjack'

/** Résultat d'un joueur contre le croupier. */
export type BlackjackOutcome = 'blackjack' | 'win' | 'push' | 'lose'

/** Mode d'arrondi pour la conversion jetons -> gorgées. */
export type SipRounding = 'floor' | 'ceil' | 'round'

/** Configuration de la table. */
export interface BlackjackConfig {
  /** Nombre de jeux de 52 cartes dans le sabot (défaut : 1). */
  readonly deckCount: number
  /** Remélange (nouveau sabot complet) avant une manche si moins de N cartes restent (défaut : 20). */
  readonly reshuffleThreshold: number
  /** Mise minimale (défaut : 10). */
  readonly minBet: number
  /** Mise maximale (défaut : 1000). */
  readonly maxBet: number
  /** Jetons de départ par joueur si non précisé (défaut : 500). */
  readonly startingChips: number
  /** Gain du blackjack naturel en multiple de la mise : 1.5 = 3:2 (défaut). */
  readonly blackjackPayout: number
  /** Le croupier tire-t-il sur un 17 souple ? (défaut : false = il reste) */
  readonly dealerHitsSoft17: boolean
  /** Nombre de jetons perdus pour 1 gorgée (défaut : 25). */
  readonly chipsPerSip: number
  /** Arrondi de la conversion en gorgées (défaut : 'floor'). */
  readonly sipRounding: SipRounding
}

/** Valeur d'une main. */
export interface HandValue {
  /** Meilleur total (As comptés 11 tant que ça ne dépasse pas 21). */
  readonly total: number
  /** Main souple : au moins un As compte pour 11. */
  readonly soft: boolean
  /** Dépasse 21. */
  readonly bust: boolean
  /** Blackjack naturel : exactement 2 cartes totalisant 21. */
  readonly blackjack: boolean
}

/** État d'un joueur. */
export interface BlackjackPlayerState {
  readonly id: string
  readonly name: string
  /** Jetons disponibles (la mise en cours est déjà déduite). */
  readonly chips: number
  /** Mise engagée sur la manche (doublée si « double »). */
  readonly bet: number
  readonly hand: readonly Card[]
  readonly status: BlackjackPlayerStatus
  /** A doublé sa mise ce tour-ci. */
  readonly doubled: boolean
  /** Résultat de la manche (null tant que non réglée). */
  readonly outcome: BlackjackOutcome | null
  /** Jetons rendus au joueur au règlement (mise incluse, 0 si perdu). */
  readonly payout: number
}

/** État du croupier. */
export interface BlackjackDealerState {
  readonly hand: readonly Card[]
  /** Vrai tant que la 2e carte du croupier est face cachée (pour l'affichage). */
  readonly holeCardHidden: boolean
}

/** Résultat détaillé d'un joueur sur une manche. */
export interface BlackjackPlayerResult {
  readonly playerId: string
  readonly outcome: BlackjackOutcome
  /** Mise totale engagée (double inclus). */
  readonly bet: number
  /** Jetons rendus au joueur (mise incluse). */
  readonly payout: number
  /** Gain net : payout - bet (négatif si perdu). */
  readonly net: number
  /** Jetons perdus sur la manche (>= 0). */
  readonly chipsLost: number
  /** Gorgées à boire pour ce joueur. */
  readonly sips: number
}

/** Récapitulatif d'une manche. */
export interface BlackjackRoundSummary {
  readonly round: number
  readonly dealerValue: HandValue
  readonly results: readonly BlackjackPlayerResult[]
  readonly totalSips: number
}

/** État complet de la table. */
export interface BlackjackTableState {
  readonly config: BlackjackConfig
  readonly phase: BlackjackPhase
  readonly players: readonly BlackjackPlayerState[]
  readonly dealer: BlackjackDealerState
  /** Sabot : l'index 0 est le dessus. */
  readonly deck: readonly Card[]
  /** Index du joueur dont c'est le tour (null hors de la phase playerTurns). */
  readonly currentPlayerIndex: number | null
  /** Numéro de la manche en cours (commence à 1). */
  readonly round: number
  /** Récapitulatif de la dernière manche réglée. */
  readonly lastRound: BlackjackRoundSummary | null
}

/** Description d'un joueur à la création de la table. */
export interface BlackjackPlayerInit {
  readonly id: string
  readonly name: string
  /** Jetons de départ (défaut : `config.startingChips`). */
  readonly chips?: number
}

/** Options de création de la table : config partielle + source de hasard. */
export type CreateTableOptions = Partial<BlackjackConfig> & RngOptions

/** Résultat de `settleRound`. */
export interface BlackjackSettlement {
  readonly state: BlackjackTableState
  readonly summary: BlackjackRoundSummary
}

/** Codes d'erreur de règles. */
export type BlackjackErrorCode =
  | 'INVALID_CONFIG'
  | 'INVALID_PHASE'
  | 'UNKNOWN_PLAYER'
  | 'INVALID_BET'
  | 'INSUFFICIENT_CHIPS'
  | 'NO_BETS'
  | 'NOT_PLAYER_TURN'
  | 'ACTION_NOT_ALLOWED'

/** Erreur levée quand une action viole les règles (l'état d'origine reste intact). */
export class BlackjackError extends Error {
  readonly code: BlackjackErrorCode

  constructor(code: BlackjackErrorCode, message: string) {
    super(message)
    this.name = 'BlackjackError'
    this.code = code
  }
}

// ---------------------------------------------------------------------------
// Configuration par défaut
// ---------------------------------------------------------------------------

export const DEFAULT_BLACKJACK_CONFIG: BlackjackConfig = {
  deckCount: 1,
  reshuffleThreshold: 20,
  minBet: 10,
  maxBet: 1000,
  startingChips: 500,
  blackjackPayout: 1.5,
  dealerHitsSoft17: false,
  chipsPerSip: 25,
  sipRounding: 'floor',
}

/** Nombre maximum de joueurs à la table. */
export const MAX_PLAYERS = 7

// ---------------------------------------------------------------------------
// Valeur des mains
// ---------------------------------------------------------------------------

/** Valeur d'une carte sans règle de l'As : figures = 10, As = 11 (réduit ensuite si besoin). */
function baseCardValue(rank: Rank): number {
  if (rank === 'A') return 11
  return Math.min(RANK_ORDER[rank], 10) // 2-10 valeur faciale, J/Q/K (11-13) => 10
}

/**
 * Calcule la valeur d'une main.
 * Règle de l'As : il vaut 11 tant que cela ne fait pas dépasser 21, sinon 1.
 * « Souple » (soft) = un As compte encore pour 11 ; « dure » (hard) sinon.
 */
export function handValue(cards: readonly Card[]): HandValue {
  let total = 0
  let softAces = 0
  for (const card of cards) {
    total += baseCardValue(card.rank)
    if (card.rank === 'A') softAces++
  }
  // Chaque As ramené de 11 à 1 retire 10 points.
  while (total > 21 && softAces > 0) {
    total -= 10
    softAces--
  }
  return {
    total,
    soft: softAces > 0,
    bust: total > 21,
    blackjack: cards.length === 2 && total === 21,
  }
}

/** Le croupier doit-il tirer ? Il tire sous 17 (et sur 17 souple si l'option est active). */
function dealerMustHit(hand: readonly Card[], hitsSoft17: boolean): boolean {
  const v = handValue(hand)
  if (v.total < 17) return true
  return v.total === 17 && v.soft && hitsSoft17
}

// ---------------------------------------------------------------------------
// Conversion jetons -> gorgées
// ---------------------------------------------------------------------------

/**
 * Convertit des jetons perdus en gorgées : 1 gorgée par `chipsPerSip` jetons (25 par défaut).
 * Arrondi configurable (par défaut : inférieur, donc 24 jetons perdus = 0 gorgée, 50 = 2).
 */
export function chipsToSips(
  chipsLost: number,
  chipsPerSip = DEFAULT_BLACKJACK_CONFIG.chipsPerSip,
  rounding: SipRounding = DEFAULT_BLACKJACK_CONFIG.sipRounding,
): number {
  if (!(chipsPerSip > 0)) {
    throw new BlackjackError('INVALID_CONFIG', 'chipsPerSip doit être > 0')
  }
  if (chipsLost <= 0) return 0
  const ratio = chipsLost / chipsPerSip
  switch (rounding) {
    case 'ceil':
      return Math.ceil(ratio)
    case 'round':
      return Math.round(ratio)
    case 'floor':
      return Math.floor(ratio)
  }
}

// ---------------------------------------------------------------------------
// Helpers internes
// ---------------------------------------------------------------------------

function validateConfig(config: BlackjackConfig): void {
  const fail = (msg: string): never => {
    throw new BlackjackError('INVALID_CONFIG', msg)
  }
  if (!Number.isInteger(config.deckCount) || config.deckCount < 1) fail('deckCount doit être un entier >= 1')
  if (!Number.isInteger(config.reshuffleThreshold) || config.reshuffleThreshold < 0) {
    fail('reshuffleThreshold doit être un entier >= 0')
  }
  if (!Number.isInteger(config.minBet) || config.minBet < 1) fail('minBet doit être un entier >= 1')
  if (!Number.isInteger(config.maxBet) || config.maxBet < config.minBet) fail('maxBet doit être >= minBet')
  if (!Number.isInteger(config.startingChips) || config.startingChips < 0) {
    fail('startingChips doit être un entier >= 0')
  }
  if (!(config.blackjackPayout >= 0)) fail('blackjackPayout doit être >= 0')
  if (!(config.chipsPerSip > 0)) fail('chipsPerSip doit être > 0')
}

function requirePhase(state: BlackjackTableState, phase: BlackjackPhase, action: string): void {
  if (state.phase !== phase) {
    throw new BlackjackError(
      'INVALID_PHASE',
      `${action} impossible en phase « ${state.phase} » (phase attendue : « ${phase} »)`,
    )
  }
}

function findPlayerIndex(state: BlackjackTableState, playerId: string): number {
  const index = state.players.findIndex((p) => p.id === playerId)
  if (index === -1) throw new BlackjackError('UNKNOWN_PLAYER', `Joueur inconnu : ${playerId}`)
  return index
}

function replacePlayer(
  players: readonly BlackjackPlayerState[],
  index: number,
  next: BlackjackPlayerState,
): BlackjackPlayerState[] {
  return players.map((p, i) => (i === index ? next : p))
}

/** Toutes les cartes actuellement sur la table (mains des joueurs + croupier). */
function cardsInPlay(state: BlackjackTableState): Card[] {
  return [...state.players.flatMap((p) => p.hand), ...state.dealer.hand]
}

/**
 * Pioche une carte. Si le sabot est vide en pleine manche, on reconstitue un sabot mélangé
 * SANS les cartes déjà visibles sur la table (aucun doublon injuste dans une même manche).
 */
function drawOne(
  state: BlackjackTableState,
  deck: readonly Card[],
  rng: RandomFn,
): { readonly card: Card; readonly deck: Card[] } {
  let pile: readonly Card[] = deck
  if (pile.length === 0) {
    const used = new Map<string, number>()
    for (const c of cardsInPlay(state)) used.set(cardKey(c), (used.get(cardKey(c)) ?? 0) + 1)
    const fresh = createDeck(state.config.deckCount).filter((c) => {
      const key = cardKey(c)
      const left = used.get(key) ?? 0
      if (left > 0) {
        used.set(key, left - 1)
        return false
      }
      return true
    })
    pile = shuffle(fresh, rng)
  }
  const { drawn, rest } = drawCards(pile, 1)
  return { card: drawn[0] as Card, deck: rest }
}

/** Passe au joueur suivant en attente, ou au tour du croupier s'il n'y en a plus. */
function advanceTurn(
  state: BlackjackTableState,
  players: readonly BlackjackPlayerState[],
  fromIndex: number,
  deck: readonly Card[],
): BlackjackTableState {
  const next = players.findIndex((p, i) => i > fromIndex && p.status === 'waiting')
  if (next === -1) {
    return { ...state, players, deck, phase: 'dealerTurn', currentPlayerIndex: null }
  }
  const activated = replacePlayer(players, next, {
    ...(players[next] as BlackjackPlayerState),
    status: 'playing',
  })
  return { ...state, players: activated, deck, phase: 'playerTurns', currentPlayerIndex: next }
}

/** Vérifie que c'est bien le tour de `playerId` et renvoie son index. */
function requireCurrentPlayer(state: BlackjackTableState, playerId: string, action: string): number {
  requirePhase(state, 'playerTurns', action)
  const index = findPlayerIndex(state, playerId)
  if (state.currentPlayerIndex !== index || state.players[index]?.status !== 'playing') {
    throw new BlackjackError('NOT_PLAYER_TURN', `Ce n'est pas le tour de ${playerId}`)
  }
  return index
}

/** Détermine le résultat d'un joueur face au croupier (règles de comparaison). */
function computeOutcome(player: BlackjackPlayerState, dealerHand: readonly Card[]): BlackjackOutcome {
  const p = handValue(player.hand)
  const d = handValue(dealerHand)

  if (p.bust) return 'lose' // le joueur a dépassé 21 : perdu, même si le croupier dépasse aussi
  if (p.blackjack) return d.blackjack ? 'push' : 'blackjack'
  if (d.blackjack) return 'lose' // blackjack du croupier bat un 21 normal
  if (d.bust) return 'win'
  if (p.total > d.total) return 'win'
  if (p.total < d.total) return 'lose'
  return 'push'
}

// ---------------------------------------------------------------------------
// API publique
// ---------------------------------------------------------------------------

/**
 * Crée une table : 1 à 7 joueurs, sabot mélangé, phase de mises.
 */
export function createTable(
  players: readonly BlackjackPlayerInit[],
  options: CreateTableOptions = {},
): BlackjackTableState {
  const { rng: _rng, seed: _seed, ...configOverrides } = options
  const config: BlackjackConfig = { ...DEFAULT_BLACKJACK_CONFIG, ...configOverrides }
  validateConfig(config)

  if (players.length < 1 || players.length > MAX_PLAYERS) {
    throw new BlackjackError('INVALID_CONFIG', `La table accepte 1 à ${MAX_PLAYERS} joueurs`)
  }
  const ids = new Set(players.map((p) => p.id))
  if (ids.size !== players.length) {
    throw new BlackjackError('INVALID_CONFIG', 'Les identifiants de joueurs doivent être uniques')
  }

  const rng = resolveRng(options)
  return {
    config,
    phase: 'betting',
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      chips: p.chips ?? config.startingChips,
      bet: 0,
      hand: [],
      status: 'idle',
      doubled: false,
      outcome: null,
      payout: 0,
    })),
    dealer: { hand: [], holeCardHidden: true },
    deck: createShuffledDeck(config.deckCount, rng),
    currentPlayerIndex: null,
    round: 1,
    lastRound: null,
  }
}

/**
 * Place (ou remplace) la mise d'un joueur. Les jetons sont déduits immédiatement.
 * Phase requise : betting.
 */
export function placeBet(
  state: BlackjackTableState,
  playerId: string,
  amount: number,
): BlackjackTableState {
  requirePhase(state, 'betting', 'Miser')
  const index = findPlayerIndex(state, playerId)
  const player = state.players[index] as BlackjackPlayerState
  const { minBet, maxBet } = state.config

  if (!Number.isInteger(amount) || amount < minBet || amount > maxBet) {
    throw new BlackjackError('INVALID_BET', `La mise doit être un entier entre ${minBet} et ${maxBet}`)
  }
  // Si le joueur re-mise, on lui rend d'abord sa mise précédente.
  const available = player.chips + player.bet
  if (amount > available) {
    throw new BlackjackError('INSUFFICIENT_CHIPS', `${player.name} n'a pas assez de jetons (${available})`)
  }

  const next: BlackjackPlayerState = {
    ...player,
    chips: available - amount,
    bet: amount,
    status: 'ready',
  }
  return { ...state, players: replacePlayer(state.players, index, next) }
}

/**
 * Distribue les cartes initiales aux joueurs ayant misé (2 cartes) et au croupier (2 cartes,
 * dont une cachée). Remélange un sabot complet si le sabot est bas.
 * Gère les blackjacks naturels et le blackjack du croupier. Phase requise : betting.
 */
export function dealInitial(
  state: BlackjackTableState,
  rng: RandomFn = Math.random,
): BlackjackTableState {
  requirePhase(state, 'betting', 'Distribuer')
  const seatedCount = state.players.filter((p) => p.status === 'ready').length
  if (seatedCount === 0) throw new BlackjackError('NO_BETS', "Aucun joueur n'a misé")

  // Remélange (sabot complet) si trop peu de cartes pour jouer sereinement une manche.
  const needed = Math.max(state.config.reshuffleThreshold, seatedCount * 2 + 2)
  let deck: readonly Card[] =
    state.deck.length < needed ? createShuffledDeck(state.config.deckCount, rng) : state.deck

  // Ordre classique : une carte à chaque joueur, une au croupier, puis une 2e tournée.
  const hands = new Map<string, Card[]>(state.players.map((p) => [p.id, []]))
  const dealerHand: Card[] = []
  for (let pass = 0; pass < 2; pass++) {
    for (const p of state.players) {
      if (p.status !== 'ready') continue
      const { drawn, rest } = drawCards(deck, 1)
      ;(hands.get(p.id) as Card[]).push(drawn[0] as Card)
      deck = rest
    }
    const { drawn, rest } = drawCards(deck, 1)
    dealerHand.push(drawn[0] as Card)
    deck = rest
  }

  const dealerHasBlackjack = handValue(dealerHand).blackjack

  const players: BlackjackPlayerState[] = state.players.map((p) => {
    if (p.status !== 'ready') return { ...p, hand: [], outcome: null, payout: 0, doubled: false }
    const hand = hands.get(p.id) as Card[]
    const natural = handValue(hand).blackjack
    // Blackjack du croupier : plus personne ne joue, tout le monde « reste ».
    const status: BlackjackPlayerStatus = natural ? 'blackjack' : dealerHasBlackjack ? 'stood' : 'waiting'
    return { ...p, hand, status, doubled: false, outcome: null, payout: 0 }
  })

  const dealt: BlackjackTableState = {
    ...state,
    players,
    deck,
    dealer: { hand: dealerHand, holeCardHidden: !dealerHasBlackjack },
    currentPlayerIndex: null,
    phase: 'playerTurns',
  }
  return advanceTurn(dealt, players, -1, deck)
}

/**
 * Le joueur courant tire une carte. S'il dépasse 21 il est éliminé (busted),
 * s'il fait 21 il reste automatiquement. Phase requise : playerTurns.
 */
export function playerHit(
  state: BlackjackTableState,
  playerId: string,
  rng: RandomFn = Math.random,
): BlackjackTableState {
  const index = requireCurrentPlayer(state, playerId, 'Tirer')
  const player = state.players[index] as BlackjackPlayerState

  const { card, deck } = drawOne(state, state.deck, rng)
  const hand = [...player.hand, card]
  const value = handValue(hand)
  const status: BlackjackPlayerStatus = value.bust ? 'busted' : value.total === 21 ? 'stood' : 'playing'

  const players = replacePlayer(state.players, index, { ...player, hand, status })
  if (status === 'playing') return { ...state, players, deck }
  return advanceTurn(state, players, index, deck)
}

/** Le joueur courant s'arrête et passe la main. Phase requise : playerTurns. */
export function playerStand(state: BlackjackTableState, playerId: string): BlackjackTableState {
  const index = requireCurrentPlayer(state, playerId, 'Rester')
  const player = state.players[index] as BlackjackPlayerState
  const players = replacePlayer(state.players, index, { ...player, status: 'stood' })
  return advanceTurn(state, players, index, state.deck)
}

/**
 * Doubler : uniquement sur les 2 premières cartes. La mise est doublée (jetons déduits),
 * le joueur reçoit EXACTEMENT une carte puis son tour se termine.
 */
export function playerDouble(
  state: BlackjackTableState,
  playerId: string,
  rng: RandomFn = Math.random,
): BlackjackTableState {
  const index = requireCurrentPlayer(state, playerId, 'Doubler')
  const player = state.players[index] as BlackjackPlayerState

  if (player.hand.length !== 2 || player.doubled) {
    throw new BlackjackError('ACTION_NOT_ALLOWED', 'On ne peut doubler que sur ses 2 premières cartes')
  }
  if (player.chips < player.bet) {
    throw new BlackjackError('INSUFFICIENT_CHIPS', `${player.name} n'a pas assez de jetons pour doubler`)
  }

  const { card, deck } = drawOne(state, state.deck, rng)
  const hand = [...player.hand, card]
  const status: BlackjackPlayerStatus = handValue(hand).bust ? 'busted' : 'stood'

  const players = replacePlayer(state.players, index, {
    ...player,
    chips: player.chips - player.bet,
    bet: player.bet * 2,
    doubled: true,
    hand,
    status,
  })
  return advanceTurn(state, players, index, deck)
}

/** Actions autorisées pour le joueur dont c'est le tour (liste vide sinon). Pratique pour l'UI. */
export function getAvailableActions(state: BlackjackTableState): BlackjackAction[] {
  if (state.phase !== 'playerTurns' || state.currentPlayerIndex === null) return []
  const player = state.players[state.currentPlayerIndex]
  if (!player || player.status !== 'playing') return []
  const actions: BlackjackAction[] = ['hit', 'stand']
  if (player.hand.length === 2 && !player.doubled && player.chips >= player.bet) actions.push('double')
  return actions
}

/** Joueur dont c'est le tour, ou null. */
export function getCurrentPlayer(state: BlackjackTableState): BlackjackPlayerState | null {
  if (state.currentPlayerIndex === null) return null
  return state.players[state.currentPlayerIndex] ?? null
}

/**
 * Tour du croupier : révèle la carte cachée puis tire selon la règle (17 = il s'arrête).
 * Il ne tire pas si plus aucun joueur n'est « en jeu » (tous dépassés ou blackjacks).
 * Phase requise : dealerTurn -> passe en settlement.
 */
export function resolveDealer(
  state: BlackjackTableState,
  rng: RandomFn = Math.random,
): BlackjackTableState {
  requirePhase(state, 'dealerTurn', 'Jouer le croupier')

  const someoneStillInGame = state.players.some((p) => p.status === 'stood')
  let hand: readonly Card[] = state.dealer.hand
  let deck: readonly Card[] = state.deck

  if (someoneStillInGame) {
    while (dealerMustHit(hand, state.config.dealerHitsSoft17)) {
      const drawn = drawOne({ ...state, dealer: { ...state.dealer, hand } }, deck, rng)
      hand = [...hand, drawn.card]
      deck = drawn.deck
    }
  }

  return {
    ...state,
    deck,
    dealer: { hand, holeCardHidden: false },
    phase: 'settlement',
    currentPlayerIndex: null,
  }
}

/**
 * Règle la manche : calcule les gains, met à jour les jetons et convertit les pertes en gorgées.
 *  - Blackjack : mise + mise × blackjackPayout (3:2, arrondi inférieur)
 *  - Victoire  : mise × 2 rendue (gain = mise)
 *  - Égalité   : mise rendue
 *  - Défaite   : mise perdue -> gorgées = perte / chipsPerSip
 * Phase requise : settlement -> passe en roundOver.
 */
export function settleRound(state: BlackjackTableState): BlackjackSettlement {
  requirePhase(state, 'settlement', 'Régler la manche')
  const { blackjackPayout, chipsPerSip, sipRounding } = state.config

  const results: BlackjackPlayerResult[] = []
  const players = state.players.map((p): BlackjackPlayerState => {
    if (p.bet <= 0 || p.status === 'idle') return p

    const outcome = computeOutcome(p, state.dealer.hand)
    let payout: number
    switch (outcome) {
      case 'blackjack':
        payout = p.bet + Math.floor(p.bet * blackjackPayout)
        break
      case 'win':
        payout = p.bet * 2
        break
      case 'push':
        payout = p.bet
        break
      case 'lose':
        payout = 0
        break
    }

    const net = payout - p.bet
    const chipsLost = Math.max(0, -net)
    results.push({
      playerId: p.id,
      outcome,
      bet: p.bet,
      payout,
      net,
      chipsLost,
      sips: chipsToSips(chipsLost, chipsPerSip, sipRounding),
    })
    return { ...p, chips: p.chips + payout, outcome, payout }
  })

  const summary: BlackjackRoundSummary = {
    round: state.round,
    dealerValue: handValue(state.dealer.hand),
    results,
    totalSips: results.reduce((sum, r) => sum + r.sips, 0),
  }

  return {
    state: { ...state, players, phase: 'roundOver', lastRound: summary },
    summary,
  }
}

/**
 * Prépare la manche suivante : vide les mains et les mises, repasse en phase de mises.
 * Le sabot est conservé (il sera remélangé automatiquement par `dealInitial` s'il est bas).
 * Phase requise : roundOver.
 */
export function startNextRound(state: BlackjackTableState): BlackjackTableState {
  requirePhase(state, 'roundOver', 'Nouvelle manche')
  return {
    ...state,
    phase: 'betting',
    round: state.round + 1,
    currentPlayerIndex: null,
    dealer: { hand: [], holeCardHidden: true },
    players: state.players.map((p) => ({
      ...p,
      bet: 0,
      hand: [],
      status: 'idle',
      doubled: false,
      outcome: null,
      payout: 0,
    })),
  }
}
