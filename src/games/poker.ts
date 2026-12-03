/**
 * GAG - Gambling Alcool Games
 * Moteur de Texas Hold'em simplifié pour soirée (2 à 8 joueurs) — sans UI, sans argent réel.
 *
 * Flux d'une main :
 *   createPokerTable() -> startHand() -> playerAction() x N (les rues s'enchaînent
 *   automatiquement : préflop -> flop -> turn -> river -> showdown) -> settleHand()
 *
 * Toutes les fonctions sont "pure-ish" : elles ne mutent jamais leurs arguments
 * et retournent un nouvel état. Le hasard est injectable (paramètre `rng`).
 *
 * Simplifications assumées (jeu de soirée) :
 *  - Pas de limite de relance (no-limit) mais relance minimum = taille de la dernière relance.
 *  - Un all-in court (inférieur à la relance minimum) rouvre quand même l'action.
 *  - Pas de "burn" visible, pas de muck, pas de timer.
 *  - Les pots annexes (side pots) sont gérés correctement au règlement.
 */

// ---------------------------------------------------------------------------
// Cartes (inline — compatibles avec un futur cards.ts : mêmes noms Suit/Rank/Card)
// ---------------------------------------------------------------------------

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';

export interface Card {
  readonly suit: Suit;
  readonly rank: Rank;
}

export const SUITS: readonly Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS: readonly Rank[] = [
  '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A',
];

/** Générateur aléatoire injectable : doit retourner un nombre dans [0, 1[ (comme Math.random). */
export type Rng = () => number;

/** Valeur numérique d'un rang (As = 14, mais peut valoir 1 dans la quinte A-2-3-4-5). */
const RANK_VALUE: Readonly<Record<Rank, number>> = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
  '10': 10, J: 11, Q: 12, K: 13, A: 14,
};

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ suit, rank });
  }
  return deck;
}

/** Mélange de Fisher-Yates (retourne une copie, n'altère pas l'entrée). */
export function shuffleDeck(deck: readonly Card[], rng: Rng = Math.random): Card[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    const a = copy[i] as Card;
    const b = copy[j] as Card;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

// ---------------------------------------------------------------------------
// Évaluation des mains
// ---------------------------------------------------------------------------

export const HAND_CATEGORY = {
  HIGH_CARD: 0,
  PAIR: 1,
  TWO_PAIR: 2,
  THREE_OF_A_KIND: 3,
  STRAIGHT: 4,
  FLUSH: 5,
  FULL_HOUSE: 6,
  FOUR_OF_A_KIND: 7,
  STRAIGHT_FLUSH: 8,
  ROYAL_FLUSH: 9,
} as const;

export type HandCategory = (typeof HAND_CATEGORY)[keyof typeof HAND_CATEGORY];

export const HAND_LABELS_FR: Readonly<Record<HandCategory, string>> = {
  0: 'Carte haute',
  1: 'Paire',
  2: 'Double paire',
  3: 'Brelan',
  4: 'Quinte',
  5: 'Couleur',
  6: 'Full',
  7: 'Carré',
  8: 'Quinte flush',
  9: 'Quinte flush royale',
};

export interface HandEvaluation {
  readonly category: HandCategory;
  readonly label: string;
  /** Valeurs de départage, de la plus significative à la moins significative. */
  readonly tiebreakers: readonly number[];
  /** Score numérique comparable : plus grand = meilleure main. */
  readonly score: number;
  /** Les 5 meilleures cartes retenues. */
  readonly best: readonly Card[];
}

/** Base 15 : les valeurs de cartes vont de 2 à 14, donc chaque "chiffre" tient dans une base 15. */
const SCORE_BASE = 15;

function evaluateFive(cards: readonly Card[]): HandEvaluation {
  const counts = new Map<number, number>();
  for (const c of cards) {
    const v = RANK_VALUE[c.rank];
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  // Groupes triés : d'abord par multiplicité (carré > brelan > paire), puis par valeur.
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  const firstSuit = cards[0]?.suit;
  const isFlush = cards.every((c) => c.suit === firstSuit);

  const values = [...counts.keys()].sort((a, b) => b - a);
  let straightHigh = 0;
  if (groups.length === 5) {
    const top = values[0] ?? 0;
    const low = values[4] ?? 0;
    if (top - low === 4) {
      straightHigh = top;
    } else if (top === 14 && values[1] === 5 && low === 2) {
      // Quinte "roue" : A-2-3-4-5, l'as vaut 1, la quinte est de hauteur 5.
      straightHigh = 5;
    }
  }
  const isStraight = straightHigh > 0;

  const g0 = groups[0]?.[1] ?? 0;
  const g1 = groups[1]?.[1] ?? 0;

  let category: HandCategory;
  if (isStraight && isFlush) {
    category = straightHigh === 14 ? HAND_CATEGORY.ROYAL_FLUSH : HAND_CATEGORY.STRAIGHT_FLUSH;
  } else if (g0 === 4) {
    category = HAND_CATEGORY.FOUR_OF_A_KIND;
  } else if (g0 === 3 && g1 === 2) {
    category = HAND_CATEGORY.FULL_HOUSE;
  } else if (isFlush) {
    category = HAND_CATEGORY.FLUSH;
  } else if (isStraight) {
    category = HAND_CATEGORY.STRAIGHT;
  } else if (g0 === 3) {
    category = HAND_CATEGORY.THREE_OF_A_KIND;
  } else if (g0 === 2 && g1 === 2) {
    category = HAND_CATEGORY.TWO_PAIR;
  } else if (g0 === 2) {
    category = HAND_CATEGORY.PAIR;
  } else {
    category = HAND_CATEGORY.HIGH_CARD;
  }

  const tiebreakers = isStraight ? [straightHigh] : groups.map((g) => g[0]);

  const score =
    category * SCORE_BASE ** 5 +
    tiebreakers.reduce((acc, v, i) => acc + v * SCORE_BASE ** (4 - i), 0);

  // Ordre d'affichage : groupes d'abord (ex. brelan puis paire), puis valeur décroissante.
  const best = [...cards].sort((a, b) => {
    const ca = counts.get(RANK_VALUE[a.rank]) ?? 0;
    const cb = counts.get(RANK_VALUE[b.rank]) ?? 0;
    return cb - ca || RANK_VALUE[b.rank] - RANK_VALUE[a.rank];
  });
  if (straightHigh === 5) {
    // Roue : l'as est placé en fin de quinte.
    const ace = best.findIndex((c) => c.rank === 'A');
    if (ace >= 0) best.push(...best.splice(ace, 1));
  }

  return { category, label: HAND_LABELS_FR[category], tiebreakers, score, best };
}

/** Toutes les combinaisons de k éléments. */
function combinations<T>(items: readonly T[], k: number): T[][] {
  const out: T[][] = [];
  const walk = (start: number, acc: T[]): void => {
    if (acc.length === k) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < items.length; i++) {
      acc.push(items[i] as T);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return out;
}

/**
 * Évalue la meilleure main de 5 cartes parmi 5 à 7 cartes (2 cartes en main + board).
 * Du plus faible au plus fort : carte haute, paire, double paire, brelan, quinte,
 * couleur, full, carré, quinte flush, quinte flush royale.
 */
export function evaluateHand(cards: readonly Card[]): HandEvaluation {
  if (cards.length < 5 || cards.length > 7) {
    throw new PokerError(`evaluateHand attend 5 à 7 cartes (reçu ${cards.length}).`);
  }
  let best: HandEvaluation | null = null;
  for (const combo of combinations(cards, 5)) {
    const ev = evaluateFive(combo);
    if (best === null || ev.score > best.score) best = ev;
  }
  // Toujours défini : au moins une combinaison existe.
  return best as HandEvaluation;
}

/** Compare deux évaluations : > 0 si a gagne, < 0 si b gagne, 0 si égalité parfaite. */
export function compareHands(a: HandEvaluation, b: HandEvaluation): number {
  return a.score - b.score;
}

// ---------------------------------------------------------------------------
// Types de la table
// ---------------------------------------------------------------------------

export type PokerPhase =
  | 'waiting' // avant la première main
  | 'preflop'
  | 'flop'
  | 'turn'
  | 'river'
  | 'showdown' // enchères terminées, en attente de settleHand()
  | 'settled'; // main réglée

export type BettingStreet = 'preflop' | 'flop' | 'turn' | 'river';

export interface PokerPlayer {
  readonly id: string;
  readonly name: string;
  chips: number;
  hand: Card[];
  /** Mise engagée sur la rue en cours. */
  bet: number;
  /** Mise totale engagée sur la main (sert au calcul des pots). */
  totalBet: number;
  folded: boolean;
  allIn: boolean;
  /** A-t-il agi depuis la dernière relance ? */
  hasActed: boolean;
  /** Distribué dans la main courante (les joueurs sans jetons sont écartés). */
  inHand: boolean;
}

export interface PokerConfig {
  readonly smallBlind: number;
  readonly bigBlind: number;
  /** Jetons perdus pour 1 gorgée (défaut : 25). */
  readonly chipsPerSip: number;
}

export interface PotAward {
  readonly amount: number;
  /** Joueurs éligibles à ce pot (non couchés et ayant misé au moins ce niveau). */
  readonly eligiblePlayerIds: readonly string[];
  readonly winnerIds: readonly string[];
}

export interface PlayerHandResult {
  readonly playerId: string;
  readonly totalBet: number;
  /** Jetons récupérés à la fin de la main. */
  readonly payout: number;
  /** payout - totalBet. */
  readonly net: number;
  /** Gorgées à boire (si net < 0 : floor(perte / chipsPerSip)). */
  readonly sips: number;
  readonly folded: boolean;
  /** Main évaluée (null si couché ou si tout le monde s'est couché). */
  readonly evaluation: HandEvaluation | null;
}

export interface HandResult {
  readonly handNumber: number;
  readonly community: readonly Card[];
  /** Vrai si la main s'est terminée sans abattage (tout le monde s'est couché). */
  readonly wonByFold: boolean;
  readonly pots: readonly PotAward[];
  readonly players: readonly PlayerHandResult[];
  readonly totalSips: number;
}

export interface PokerTable {
  players: PokerPlayer[];
  readonly config: PokerConfig;
  phase: PokerPhase;
  /** Cartes restantes du paquet. */
  deck: Card[];
  community: Card[];
  /** Index du bouton (-1 avant la première main). */
  dealerIndex: number;
  smallBlindIndex: number;
  bigBlindIndex: number;
  /** Index du joueur dont c'est le tour (-1 si aucun). */
  currentPlayerIndex: number;
  /** Mise la plus haute de la rue en cours. */
  currentBet: number;
  /** Taille minimale d'une relance (relance = écart avec currentBet). */
  minRaise: number;
  handNumber: number;
  lastResult: HandResult | null;
}

export type PokerAction =
  | { readonly type: 'fold' }
  | { readonly type: 'check' }
  | { readonly type: 'call' }
  /** `to` = montant TOTAL de la mise sur la rue après relance ("relancer à"). */
  | { readonly type: 'raise'; readonly to: number }
  /** Raccourci : tapis (équivaut à call ou raise selon la situation). */
  | { readonly type: 'allin' };

export interface AvailableActions {
  readonly canFold: boolean;
  readonly canCheck: boolean;
  readonly canCall: boolean;
  /** Montant à ajouter pour suivre (plafonné par les jetons du joueur). */
  readonly callAmount: number;
  readonly canRaise: boolean;
  readonly minRaiseTo: number;
  readonly maxRaiseTo: number;
}

export interface PokerTableOptions {
  readonly players: readonly { readonly id: string; readonly name?: string; readonly chips?: number }[];
  readonly startingChips?: number;
  readonly smallBlind?: number;
  readonly bigBlind?: number;
  readonly chipsPerSip?: number;
}

export class PokerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PokerError';
  }
}

// ---------------------------------------------------------------------------
// Utilitaires internes
// ---------------------------------------------------------------------------

const BETTING_PHASES: readonly PokerPhase[] = ['preflop', 'flop', 'turn', 'river'];

/** Copie profonde suffisante : on ne mute jamais l'état d'entrée. */
function cloneTable(t: PokerTable): PokerTable {
  return {
    ...t,
    players: t.players.map((p) => ({ ...p, hand: [...p.hand] })),
    deck: [...t.deck],
    community: [...t.community],
  };
}

/** Peut encore agir (ni couché, ni à tapis, dans la main). */
const canAct = (p: PokerPlayer): boolean => p.inHand && !p.folded && !p.allIn;
/** Encore en lice pour le pot. */
const isContender = (p: PokerPlayer): boolean => p.inHand && !p.folded;

/** Prochain index (sens horaire) après `from` vérifiant le prédicat, ou -1. */
function nextIndex(players: readonly PokerPlayer[], from: number, pred: (p: PokerPlayer) => boolean): number {
  const n = players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (((from + i) % n) + n) % n;
    const p = players[idx];
    if (p !== undefined && pred(p)) return idx;
  }
  return -1;
}

function drawCard(t: PokerTable): Card {
  const c = t.deck.pop();
  if (c === undefined) throw new PokerError('Paquet épuisé.');
  return c;
}

function getPlayer(t: PokerTable, idx: number): PokerPlayer {
  const p = t.players[idx];
  if (p === undefined) throw new PokerError(`Joueur introuvable (index ${idx}).`);
  return p;
}

/** Pot total en jeu (somme des mises de tous les joueurs). */
export function getPot(table: PokerTable): number {
  return table.players.reduce((sum, p) => sum + p.totalBet, 0);
}

/** Mise un montant (plafonné aux jetons restants) ; passe à tapis si plus de jetons. */
function commitChips(p: PokerPlayer, amount: number): number {
  const paid = Math.min(Math.max(0, amount), p.chips);
  p.chips -= paid;
  p.bet += paid;
  p.totalBet += paid;
  if (p.chips === 0) p.allIn = true;
  return paid;
}

// ---------------------------------------------------------------------------
// Création de la table
// ---------------------------------------------------------------------------

export function createPokerTable(options: PokerTableOptions): PokerTable {
  const { players: seats } = options;
  if (seats.length < 2 || seats.length > 8) throw new PokerError('Une table accueille de 2 à 8 joueurs.');
  const ids = new Set(seats.map((s) => s.id));
  if (ids.size !== seats.length) throw new PokerError('Les identifiants de joueurs doivent être uniques.');

  const startingChips = options.startingChips ?? 1000;
  const smallBlind = options.smallBlind ?? 10;
  const bigBlind = options.bigBlind ?? smallBlind * 2;
  const chipsPerSip = options.chipsPerSip ?? 25;
  if (!(smallBlind > 0) || bigBlind < smallBlind) throw new PokerError('Blindes invalides (0 < petite <= grosse).');
  if (!(chipsPerSip > 0)) throw new PokerError('chipsPerSip doit être > 0.');

  const players: PokerPlayer[] = seats.map((s) => ({
    id: s.id,
    name: s.name ?? s.id,
    chips: s.chips ?? startingChips,
    hand: [],
    bet: 0,
    totalBet: 0,
    folded: false,
    allIn: false,
    hasActed: false,
    inHand: false,
  }));

  return {
    players,
    config: { smallBlind, bigBlind, chipsPerSip },
    phase: 'waiting',
    deck: [],
    community: [],
    dealerIndex: -1,
    smallBlindIndex: -1,
    bigBlindIndex: -1,
    currentPlayerIndex: -1,
    currentBet: 0,
    minRaise: bigBlind,
    handNumber: 0,
    lastResult: null,
  };
}

/** Recave un joueur entre deux mains (utile en soirée quand quelqu'un est ruiné). */
export function rebuyPlayer(table: PokerTable, playerId: string, chips: number): PokerTable {
  if (table.phase !== 'waiting' && table.phase !== 'settled') {
    throw new PokerError('Recave possible uniquement entre deux mains.');
  }
  if (!(chips > 0)) throw new PokerError('Montant de recave invalide.');
  const t = cloneTable(table);
  const p = t.players.find((x) => x.id === playerId);
  if (p === undefined) throw new PokerError(`Joueur inconnu : ${playerId}.`);
  p.chips += chips;
  return t;
}

// ---------------------------------------------------------------------------
// Déroulement d'une main
// ---------------------------------------------------------------------------

/**
 * Démarre une nouvelle main : bouton, blindes, distribution.
 * - Le bouton avance au prochain joueur ayant des jetons.
 * - À 2 joueurs (heads-up) : le bouton est petite blinde et parle en premier au préflop.
 * - Sinon : petite blinde = après le bouton, grosse blinde = après la petite, UTG parle en premier.
 */
export function startHand(table: PokerTable, rng: Rng = Math.random): PokerTable {
  if (table.phase !== 'waiting' && table.phase !== 'settled') {
    throw new PokerError('Une main est déjà en cours.');
  }
  const t = cloneTable(table);

  for (const p of t.players) {
    p.hand = [];
    p.bet = 0;
    p.totalBet = 0;
    p.folded = false;
    p.allIn = false;
    p.hasActed = false;
    p.inHand = p.chips > 0;
  }
  const seated = t.players.filter((p) => p.inHand).length;
  if (seated < 2) throw new PokerError('Il faut au moins 2 joueurs avec des jetons.');

  t.dealerIndex = nextIndex(t.players, t.dealerIndex, (p) => p.inHand);
  if (seated === 2) {
    t.smallBlindIndex = t.dealerIndex; // Heads-up : le bouton poste la petite blinde.
  } else {
    t.smallBlindIndex = nextIndex(t.players, t.dealerIndex, (p) => p.inHand);
  }
  t.bigBlindIndex = nextIndex(t.players, t.smallBlindIndex, (p) => p.inHand);

  t.deck = shuffleDeck(createDeck(), rng);
  t.community = [];

  // Distribution : 2 cartes chacun, en partant de la petite blinde.
  for (let round = 0; round < 2; round++) {
    let idx = t.smallBlindIndex;
    for (let k = 0; k < seated; k++) {
      getPlayer(t, idx).hand.push(drawCard(t));
      idx = nextIndex(t.players, idx, (p) => p.inHand);
    }
  }

  // Blindes (un joueur trop court la poste partiellement et est à tapis).
  commitChips(getPlayer(t, t.smallBlindIndex), t.config.smallBlind);
  commitChips(getPlayer(t, t.bigBlindIndex), t.config.bigBlind);
  t.currentBet = Math.max(...t.players.map((p) => p.bet));
  t.minRaise = t.config.bigBlind;

  t.handNumber += 1;
  t.phase = 'preflop';
  t.lastResult = null;

  // Premier à parler : après la grosse blinde.
  progress(t, t.bigBlindIndex);
  return t;
}

/** Le tour d'enchères est-il terminé ? */
function isRoundComplete(t: PokerTable): boolean {
  const actors = t.players.filter(canAct);
  if (actors.length === 0) return true; // Tout le monde est à tapis ou couché.
  const only = actors[0];
  // Un seul joueur peut encore miser et personne ne le relance : plus d'enchères possibles.
  if (actors.length === 1 && only !== undefined && only.bet >= t.currentBet) return true;
  // Normal : tous ont parlé depuis la dernière relance et ont égalisé la mise.
  return actors.every((p) => p.hasActed && p.bet === t.currentBet);
}

/** Passe à la rue suivante (flop/turn/river) : remise à zéro des mises de rue. */
function dealNextStreet(t: PokerTable): void {
  drawCard(t); // Brûle une carte, comme à la vraie table.
  if (t.phase === 'preflop') {
    t.community.push(drawCard(t), drawCard(t), drawCard(t));
    t.phase = 'flop';
  } else if (t.phase === 'flop') {
    t.community.push(drawCard(t));
    t.phase = 'turn';
  } else if (t.phase === 'turn') {
    t.community.push(drawCard(t));
    t.phase = 'river';
  }
  for (const p of t.players) {
    p.bet = 0;
    p.hasActed = false;
  }
  t.currentBet = 0;
  t.minRaise = t.config.bigBlind;
}

/**
 * Fait avancer la main tant que possible :
 *  - un seul joueur restant => abattage (il gagne sans montrer),
 *  - tour d'enchères terminé => rue suivante (ou abattage après la river),
 *  - si plus personne ne peut miser (tapis), le board est distribué jusqu'au bout,
 *  - sinon désigne le prochain joueur à parler.
 */
function progress(t: PokerTable, fromIndex: number): void {
  let from = fromIndex;
  for (;;) {
    if (t.players.filter(isContender).length <= 1) {
      t.phase = 'showdown';
      t.currentPlayerIndex = -1;
      return;
    }
    if (!isRoundComplete(t)) break;
    if (t.phase === 'river') {
      t.phase = 'showdown';
      t.currentPlayerIndex = -1;
      return;
    }
    dealNextStreet(t);
    // Après le flop : le premier joueur actif à gauche du bouton parle.
    from = t.dealerIndex;
  }
  t.currentPlayerIndex = nextIndex(t.players, from, (p) => canAct(p) && (!p.hasActed || p.bet < t.currentBet));
}

/**
 * Force l'enchaînement des rues si le tour est terminé.
 * `playerAction` le fait déjà automatiquement ; cette fonction est exposée pour
 * les moteurs/UI qui veulent piloter explicitement (idempotente si rien à avancer).
 */
export function advanceStreet(table: PokerTable): PokerTable {
  if (!BETTING_PHASES.includes(table.phase)) {
    throw new PokerError("Impossible d'avancer : pas de tour d'enchères en cours.");
  }
  const t = cloneTable(table);
  const alone = t.players.filter(isContender).length <= 1;
  if (!alone && !isRoundComplete(t)) {
    throw new PokerError("Le tour d'enchères n'est pas terminé.");
  }
  progress(t, t.currentPlayerIndex >= 0 ? t.currentPlayerIndex : t.dealerIndex);
  return t;
}

/** Actions légales pour le joueur dont c'est le tour. */
export function getAvailableActions(table: PokerTable, playerId: string): AvailableActions {
  const none: AvailableActions = {
    canFold: false, canCheck: false, canCall: false, callAmount: 0,
    canRaise: false, minRaiseTo: 0, maxRaiseTo: 0,
  };
  if (!BETTING_PHASES.includes(table.phase)) return none;
  const p = table.players[table.currentPlayerIndex];
  if (p === undefined || p.id !== playerId) return none;

  const toCall = Math.max(0, table.currentBet - p.bet);
  const maxTo = p.bet + p.chips;
  return {
    canFold: true,
    canCheck: toCall === 0,
    canCall: toCall > 0,
    callAmount: Math.min(toCall, p.chips),
    canRaise: maxTo > table.currentBet,
    minRaiseTo: Math.min(table.currentBet + table.minRaise, maxTo),
    maxRaiseTo: maxTo,
  };
}

/**
 * Applique une action du joueur courant (fold / check / call / raise / allin).
 * Règles :
 *  - check : seulement si rien à payer.
 *  - call : paie l'écart avec la mise courante ; si pas assez de jetons => tapis (all-in simplifié,
 *    les pots annexes sont calculés au règlement).
 *  - raise : `to` est le total de la mise de rue ; au moins currentBet + minRaise, sauf tapis.
 */
export function playerAction(table: PokerTable, playerId: string, action: PokerAction): PokerTable {
  if (!BETTING_PHASES.includes(table.phase)) {
    throw new PokerError("Aucun tour d'enchères en cours.");
  }
  const idx = table.currentPlayerIndex;
  const current = table.players[idx];
  if (current === undefined || current.id !== playerId) {
    throw new PokerError("Ce n'est pas le tour de ce joueur.");
  }

  const t = cloneTable(table);
  const p = getPlayer(t, idx);
  const toCall = Math.max(0, t.currentBet - p.bet);

  switch (action.type) {
    case 'fold':
      p.folded = true;
      p.hasActed = true;
      break;

    case 'check':
      if (toCall > 0) throw new PokerError('Impossible de checker : il faut suivre, relancer ou se coucher.');
      p.hasActed = true;
      break;

    case 'call':
      // Suivre sans rien à payer revient à checker.
      commitChips(p, toCall);
      p.hasActed = true;
      break;

    case 'raise':
      applyRaise(t, p, action.to);
      break;

    case 'allin': {
      const to = p.bet + p.chips;
      if (to > t.currentBet) applyRaise(t, p, to);
      else {
        commitChips(p, p.chips);
        p.hasActed = true;
      }
      break;
    }
  }

  progress(t, idx);
  return t;
}

function applyRaise(t: PokerTable, p: PokerPlayer, to: number): void {
  if (!Number.isInteger(to)) throw new PokerError('Montant de relance invalide (entier requis).');
  const maxTo = p.bet + p.chips;
  if (to > maxTo) throw new PokerError('Pas assez de jetons pour cette relance.');
  if (to <= t.currentBet) throw new PokerError('Une relance doit dépasser la mise courante (sinon, suivre).');
  const raiseSize = to - t.currentBet;
  // Relance minimum : taille de la dernière relance (ou grosse blinde), sauf si tapis.
  if (raiseSize < t.minRaise && to !== maxTo) {
    throw new PokerError(`Relance minimum : ${t.currentBet + t.minRaise}.`);
  }

  commitChips(p, to - p.bet);
  if (raiseSize >= t.minRaise) t.minRaise = raiseSize;
  t.currentBet = to;

  // Une relance (même tapis court, simplification) rouvre l'action pour tous les autres.
  for (const other of t.players) {
    if (other !== p && canAct(other)) other.hasActed = false;
  }
  p.hasActed = true;
}

// ---------------------------------------------------------------------------
// Règlement
// ---------------------------------------------------------------------------

/**
 * Règle la main (phase 'showdown') :
 *  - construit le pot principal et les pots annexes selon les mises totales (tapis),
 *  - attribue chaque pot au(x) meilleur(s) joueur(s) éligible(s) (partage en cas d'égalité,
 *    jeton impair au premier gagnant à gauche du bouton),
 *  - les perdants ayant perdu des jetons boivent 1 gorgée par `chipsPerSip` jetons perdus (arrondi inférieur).
 */
export function settleHand(table: PokerTable): { readonly table: PokerTable; readonly result: HandResult } {
  if (table.phase !== 'showdown') {
    throw new PokerError("La main n'est pas prête à être réglée (phase 'showdown' requise).");
  }
  const t = cloneTable(table);
  const contenders = t.players.filter(isContender);
  const wonByFold = contenders.length <= 1;

  // Évaluation (inutile si tout le monde s'est couché).
  const evaluations = new Map<string, HandEvaluation>();
  if (!wonByFold) {
    if (t.community.length < 5) throw new PokerError("Le board n'est pas complet.");
    for (const p of contenders) evaluations.set(p.id, evaluateHand([...p.hand, ...t.community]));
  }

  const payouts = new Map<string, number>(t.players.map((p) => [p.id, 0]));
  const addPayout = (id: string, amount: number): void => {
    payouts.set(id, (payouts.get(id) ?? 0) + amount);
  };

  // Ordre de priorité pour le jeton impair : à partir de la gauche du bouton.
  const n = t.players.length;
  const seatDistance = (id: string): number => {
    const i = t.players.findIndex((p) => p.id === id);
    return (((i - t.dealerIndex - 1) % n) + n) % n;
  };

  // Pots par niveaux de mise : chaque niveau distinct crée un (side) pot.
  const levels = [...new Set(t.players.filter((p) => p.totalBet > 0).map((p) => p.totalBet))].sort((a, b) => a - b);
  const pots: PotAward[] = [];
  let prev = 0;
  for (const level of levels) {
    const contributors = t.players.filter((p) => p.totalBet > prev);
    const amount = contributors.reduce((s, p) => s + (Math.min(p.totalBet, level) - prev), 0);
    const eligible = contributors.filter((p) => isContender(p) && p.totalBet >= level);

    if (eligible.length === 0) {
      // Cas limite (mise excédentaire d'un joueur couché) : remboursée aux contributeurs.
      for (const p of contributors) addPayout(p.id, Math.min(p.totalBet, level) - prev);
      pots.push({ amount, eligiblePlayerIds: [], winnerIds: contributors.map((p) => p.id) });
    } else {
      let winners = eligible;
      if (eligible.length > 1) {
        const top = Math.max(...eligible.map((p) => evaluations.get(p.id)?.score ?? -1));
        winners = eligible.filter((p) => (evaluations.get(p.id)?.score ?? -1) === top);
      }
      const ordered = [...winners].sort((a, b) => seatDistance(a.id) - seatDistance(b.id));
      const share = Math.floor(amount / ordered.length);
      let remainder = amount - share * ordered.length;
      for (const w of ordered) {
        addPayout(w.id, share + (remainder > 0 ? 1 : 0));
        if (remainder > 0) remainder -= 1;
      }
      pots.push({
        amount,
        eligiblePlayerIds: eligible.map((p) => p.id),
        winnerIds: ordered.map((p) => p.id),
      });
    }
    prev = level;
  }

  // Résultats par joueur + gorgées.
  const players: PlayerHandResult[] = t.players
    .filter((p) => p.inHand)
    .map((p) => {
      const payout = payouts.get(p.id) ?? 0;
      const net = payout - p.totalBet;
      const sips = net < 0 ? Math.floor(-net / t.config.chipsPerSip) : 0;
      return {
        playerId: p.id,
        totalBet: p.totalBet,
        payout,
        net,
        sips,
        folded: p.folded,
        evaluation: evaluations.get(p.id) ?? null,
      };
    });

  // Mise à jour des jetons.
  for (const p of t.players) {
    p.chips += payouts.get(p.id) ?? 0;
    p.bet = 0;
  }
  t.phase = 'settled';
  t.currentPlayerIndex = -1;
  t.currentBet = 0;

  const result: HandResult = {
    handNumber: t.handNumber,
    community: [...t.community],
    wonByFold,
    pots,
    players,
    totalSips: players.reduce((s, p) => s + p.sips, 0),
  };
  t.lastResult = result;
  return { table: t, result };
}
