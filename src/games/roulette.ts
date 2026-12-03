/**
 * GAG - Gambling Alcool Games
 * Moteur de Roulette européenne (0-36) — logique pure, sans UI, sans argent réel.
 *
 * Flux d'une manche :
 *   createRouletteRound() -> placeBet() x N -> spin() -> settle()
 *
 * Toutes les fonctions sont "pure-ish" : elles ne mutent jamais leurs arguments
 * et retournent un nouvel état. Le hasard est injectable (paramètre `rng`).
 *
 * Une couche de compatibilité (en bas de fichier : BetKind, RouletteBet, settleBets, betId)
 * est conservée pour `RouletteTable.tsx`, qui utilise une API "à plat" sans état de manche.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Générateur aléatoire injectable : doit retourner un nombre dans [0, 1[ (comme Math.random). */
export type Rng = () => number;

export type RouletteColor = 'red' | 'black' | 'green';

/** Les 3 colonnes (1 = 1,4,7…34 ; 2 = 2,5,8…35 ; 3 = 3,6,9…36). */
export type RouletteColumn = 1 | 2 | 3;
/** Les 3 douzaines (1 = 1-12 ; 2 = 13-24 ; 3 = 25-36). */
export type RouletteDozen = 1 | 2 | 3;

/** Sélection d'un pari (union discriminée sur `kind`). */
export type RouletteSelection =
  | { readonly kind: 'straight'; readonly number: number } // plein (0-36)
  | { readonly kind: 'color'; readonly color: 'red' | 'black' } // rouge / noir
  | { readonly kind: 'parity'; readonly parity: 'odd' | 'even' } // impair / pair
  | { readonly kind: 'range'; readonly range: 'low' | 'high' } // manque (1-18) / passe (19-36)
  | { readonly kind: 'dozen'; readonly dozen: RouletteDozen } // douzaine
  | { readonly kind: 'column'; readonly column: RouletteColumn }; // colonne

export type RouletteBetKind = RouletteSelection['kind'];

/** Pari placé dans une manche. */
export interface PlacedBet {
  readonly id: string;
  readonly playerId: string;
  readonly selection: RouletteSelection;
  /** Mise en jetons (entier > 0). */
  readonly amount: number;
}

export interface SpinResult {
  readonly number: number;
  readonly color: RouletteColor;
}

export type RoulettePhase = 'betting' | 'spun' | 'settled';

/** Arrondi de la conversion jetons perdus -> gorgées. */
export type SipRounding = 'floor' | 'round' | 'ceil';

export interface RouletteConfig {
  /** Nombre de jetons perdus pour 1 gorgée (défaut : 25). */
  readonly chipsPerSip: number;
  /**
   * Arrondi de la conversion (défaut : 'ceil', règle maison GAG de `lib/sip` :
   * toute perte coûte au moins 1 gorgée, puis 1 gorgée par tranche entamée de 25 jetons).
   */
  readonly sipRounding: SipRounding;
  /** Mise minimum par pari (défaut : 1). */
  readonly minBet: number;
  /** Mise maximum par pari (défaut : illimitée). */
  readonly maxBet: number;
}

export interface RouletteRound {
  readonly phase: RoulettePhase;
  readonly config: RouletteConfig;
  readonly bets: readonly PlacedBet[];
  readonly result: SpinResult | null;
  readonly nextBetId: number;
}

export interface BetOutcome {
  readonly bet: PlacedBet;
  readonly won: boolean;
  /** Multiplicateur de gain (35 pour un plein, 2 douzaine/colonne, 1 chances simples). */
  readonly multiplier: number;
  /** Jetons rendus au joueur (mise + gain si gagné, 0 si perdu). */
  readonly payout: number;
  /** Résultat net du pari : +gain si gagné, -mise si perdu. */
  readonly net: number;
}

export interface PlayerSettlement {
  readonly playerId: string;
  readonly totalStaked: number;
  readonly totalReturned: number;
  /** Résultat net du joueur sur la manche. */
  readonly net: number;
  /** Jetons perdus (net négatif ramené en positif, sinon 0). */
  readonly chipsLost: number;
  /** Gorgées à boire. */
  readonly sips: number;
}

export interface RoundSettlement {
  readonly result: SpinResult;
  readonly outcomes: readonly BetOutcome[];
  readonly players: readonly PlayerSettlement[];
  readonly totalSips: number;
}

export class RouletteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RouletteError';
  }
}

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

export const DEFAULT_ROULETTE_CONFIG: RouletteConfig = {
  chipsPerSip: 25,
  sipRounding: 'ceil',
  minBet: 1,
  maxBet: Number.POSITIVE_INFINITY,
};

/** Numéros rouges de la roulette européenne. */
export const RED_NUMBERS: ReadonlySet<number> = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

/** Gains standards européens (multiplicateur du gain, la mise est en plus rendue). */
export const PAYOUT_MULTIPLIERS: Readonly<Record<RouletteBetKind, number>> = {
  straight: 35,
  color: 1,
  parity: 1,
  range: 1,
  dozen: 2,
  column: 2,
};

// ---------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------

/** Couleur d'un numéro (0 = vert). */
export function colorOf(n: number): RouletteColor {
  if (n === 0) return 'green';
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

/** Vrai si `n` est un entier valide de la roulette (0-36). */
export function isValidNumber(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= 36;
}

/**
 * Tirage seul (sans manche) : retourne numéro + couleur.
 * Le rng est borné pour tolérer un rng retournant exactement 1.
 */
export function spinWheel(rng: Rng = Math.random): SpinResult {
  const raw = Math.floor(rng() * 37);
  const number = Math.min(36, Math.max(0, raw));
  return { number, color: colorOf(number) };
}

/** Un pari gagne-t-il sur ce numéro ? Le 0 fait perdre tous les paris sauf le plein sur 0. */
export function selectionWins(selection: RouletteSelection, n: number): boolean {
  switch (selection.kind) {
    case 'straight':
      return selection.number === n;
    case 'color':
      // Le zéro n'est ni rouge ni noir : la banque gagne.
      return n !== 0 && colorOf(n) === selection.color;
    case 'parity':
      return n !== 0 && (selection.parity === 'even' ? n % 2 === 0 : n % 2 === 1);
    case 'range':
      return n !== 0 && (selection.range === 'low' ? n <= 18 : n >= 19);
    case 'dozen':
      return n !== 0 && Math.ceil(n / 12) === selection.dozen;
    case 'column': {
      if (n === 0) return false;
      // Colonne 1 : n % 3 === 1, colonne 2 : n % 3 === 2, colonne 3 : n % 3 === 0.
      const col = n % 3 === 0 ? 3 : n % 3;
      return col === selection.column;
    }
  }
}

/** Convertit des jetons perdus en gorgées selon la configuration. */
export function chipsToSips(
  chipsLost: number,
  config: Pick<RouletteConfig, 'chipsPerSip' | 'sipRounding'> = DEFAULT_ROULETTE_CONFIG,
): number {
  if (chipsLost <= 0) return 0;
  const ratio = chipsLost / config.chipsPerSip;
  switch (config.sipRounding) {
    case 'ceil':
      return Math.max(1, Math.ceil(ratio));
    case 'round':
      return Math.round(ratio);
    case 'floor':
      return Math.floor(ratio);
  }
}

function validateSelection(selection: RouletteSelection): void {
  switch (selection.kind) {
    case 'straight':
      if (!isValidNumber(selection.number)) {
        throw new RouletteError(`Numéro invalide : ${selection.number} (attendu 0-36).`);
      }
      return;
    case 'dozen':
      if (![1, 2, 3].includes(selection.dozen)) throw new RouletteError('Douzaine invalide (1, 2 ou 3).');
      return;
    case 'column':
      if (![1, 2, 3].includes(selection.column)) throw new RouletteError('Colonne invalide (1, 2 ou 3).');
      return;
    case 'color':
    case 'parity':
    case 'range':
      return;
  }
}

// ---------------------------------------------------------------------------
// API principale
// ---------------------------------------------------------------------------

/** Crée une nouvelle manche en phase de mises. */
export function createRouletteRound(config: Partial<RouletteConfig> = {}): RouletteRound {
  const merged: RouletteConfig = { ...DEFAULT_ROULETTE_CONFIG, ...config };
  if (!(merged.chipsPerSip > 0)) throw new RouletteError('chipsPerSip doit être > 0.');
  if (!(merged.minBet > 0)) throw new RouletteError('minBet doit être > 0.');
  if (merged.maxBet < merged.minBet) throw new RouletteError('maxBet doit être >= minBet.');
  return { phase: 'betting', config: merged, bets: [], result: null, nextBetId: 1 };
}

/**
 * Place un pari. Un joueur peut placer plusieurs paris (même type inclus).
 * Seulement possible tant que la bille n'a pas été lancée.
 */
export function placeBet(
  round: RouletteRound,
  playerId: string,
  selection: RouletteSelection,
  amount: number,
): RouletteRound {
  if (round.phase !== 'betting') throw new RouletteError('Les mises sont closes : rien ne va plus !');
  if (!playerId) throw new RouletteError('playerId requis.');
  if (!Number.isInteger(amount)) throw new RouletteError('La mise doit être un entier de jetons.');
  if (amount < round.config.minBet) throw new RouletteError(`Mise minimum : ${round.config.minBet}.`);
  if (amount > round.config.maxBet) throw new RouletteError(`Mise maximum : ${round.config.maxBet}.`);
  validateSelection(selection);

  const bet: PlacedBet = {
    id: `bet-${round.nextBetId}`,
    playerId,
    selection,
    amount,
  };
  return { ...round, bets: [...round.bets, bet], nextBetId: round.nextBetId + 1 };
}

/**
 * Lance la bille.
 *  - `spin(rng?)` : tirage seul, retourne `{ number, color }`.
 *  - `spin(round, rng?)` : applique le tirage à la manche et retourne `{ round, result }`
 *    (au moins un pari est nécessaire).
 */
export function spin(rng?: Rng): SpinResult;
export function spin(
  round: RouletteRound,
  rng?: Rng,
): { readonly round: RouletteRound; readonly result: SpinResult };
export function spin(
  roundOrRng?: RouletteRound | Rng,
  rng: Rng = Math.random,
): SpinResult | { readonly round: RouletteRound; readonly result: SpinResult } {
  if (roundOrRng === undefined || typeof roundOrRng === 'function') {
    return spinWheel(roundOrRng ?? Math.random);
  }
  const round = roundOrRng;
  if (round.phase !== 'betting') throw new RouletteError('La bille a déjà été lancée.');
  if (round.bets.length === 0) throw new RouletteError('Aucun pari placé.');
  const result = spinWheel(rng);
  return { round: { ...round, phase: 'spun', result }, result };
}

/**
 * Règle les paris selon les gains standards européens :
 *  - plein 35:1, douzaine/colonne 2:1, chances simples (rouge/noir, pair/impair, manque/passe) 1:1.
 *  - Le 0 fait perdre toutes les chances simples/douzaines/colonnes (pas de "la partage").
 *
 * Gorgées : calculées par joueur sur son résultat NET de la manche.
 * Un joueur gagnant globalement ne boit pas ; sinon il boit environ
 * `chipsLost / chipsPerSip` gorgées (arrondi selon `sipRounding`, 'ceil' par défaut).
 */
export function settle(round: RouletteRound): {
  readonly round: RouletteRound;
  readonly settlement: RoundSettlement;
} {
  if (round.phase !== 'spun' || round.result === null) {
    throw new RouletteError("Impossible de régler : la bille n'a pas été lancée.");
  }
  const result = round.result;

  const outcomes: BetOutcome[] = round.bets.map((bet) => {
    const multiplier = PAYOUT_MULTIPLIERS[bet.selection.kind];
    const won = selectionWins(bet.selection, result.number);
    return {
      bet,
      won,
      multiplier,
      payout: won ? bet.amount * (multiplier + 1) : 0,
      net: won ? bet.amount * multiplier : -bet.amount,
    };
  });

  // Agrégation par joueur (ordre d'apparition conservé).
  const byPlayer = new Map<string, { staked: number; returned: number }>();
  for (const o of outcomes) {
    const acc = byPlayer.get(o.bet.playerId) ?? { staked: 0, returned: 0 };
    acc.staked += o.bet.amount;
    acc.returned += o.payout;
    byPlayer.set(o.bet.playerId, acc);
  }

  const players: PlayerSettlement[] = [];
  for (const [playerId, acc] of byPlayer) {
    const net = acc.returned - acc.staked;
    const chipsLost = net < 0 ? -net : 0;
    players.push({
      playerId,
      totalStaked: acc.staked,
      totalReturned: acc.returned,
      net,
      chipsLost,
      sips: chipsToSips(chipsLost, round.config),
    });
  }

  const settlement: RoundSettlement = {
    result,
    outcomes,
    players,
    totalSips: players.reduce((sum, p) => sum + p.sips, 0),
  };
  return { round: { ...round, phase: 'settled' }, settlement };
}

// ---------------------------------------------------------------------------
// Couche de compatibilité (API "à plat" utilisée par RouletteTable.tsx)
// ---------------------------------------------------------------------------

export type BetKind =
  | 'straight'
  | 'red'
  | 'black'
  | 'odd'
  | 'even'
  | 'low'
  | 'high'
  | 'dozen'
  | 'column';

/** Pari "à plat" (sans état de manche). */
export interface RouletteBet {
  id: string;
  playerId: string;
  kind: BetKind;
  amount: number;
  /** Pour straight : 0-36 ; dozen/column : 1|2|3. */
  value?: number;
}

/** Résultat par joueur de `settleBets`. */
export interface RouletteSettlement {
  playerId: string;
  /** Gain/perte net en jetons. */
  delta: number;
  sips: number;
}

/** Convertit un pari "à plat" en sélection typée du moteur. */
export function toSelection(bet: Pick<RouletteBet, 'kind' | 'value'>): RouletteSelection {
  const v = bet.value ?? 1;
  switch (bet.kind) {
    case 'straight':
      return { kind: 'straight', number: bet.value ?? 0 };
    case 'red':
      return { kind: 'color', color: 'red' };
    case 'black':
      return { kind: 'color', color: 'black' };
    case 'odd':
      return { kind: 'parity', parity: 'odd' };
    case 'even':
      return { kind: 'parity', parity: 'even' };
    case 'low':
      return { kind: 'range', range: 'low' };
    case 'high':
      return { kind: 'range', range: 'high' };
    case 'dozen':
      return { kind: 'dozen', dozen: v as RouletteDozen };
    case 'column':
      return { kind: 'column', column: v as RouletteColumn };
  }
}

/** Règle une liste de paris à plat contre un résultat (mêmes gains que `settle`). */
export function settleBets(
  bets: readonly RouletteBet[],
  result: SpinResult,
  chipsPerSip: number = DEFAULT_ROULETTE_CONFIG.chipsPerSip,
): RouletteSettlement[] {
  const byPlayer = new Map<string, number>();
  for (const bet of bets) {
    const selection = toSelection(bet);
    const mult = PAYOUT_MULTIPLIERS[selection.kind];
    const delta = selectionWins(selection, result.number) ? bet.amount * mult : -bet.amount;
    byPlayer.set(bet.playerId, (byPlayer.get(bet.playerId) ?? 0) + delta);
  }
  return [...byPlayer.entries()].map(([playerId, delta]) => ({
    playerId,
    delta,
    sips: delta < 0 ? chipsToSips(-delta, { chipsPerSip, sipRounding: 'ceil' }) : 0,
  }));
}

/** Identifiant court aléatoire pour un pari à plat. */
export function betId(): string {
  return Math.random().toString(36).slice(2, 9);
}
