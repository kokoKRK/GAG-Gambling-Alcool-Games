import { type Card, createDeck, shuffle, type RandomFn } from './cards'
import { chipsToSips, DEFAULT_CHIPS_PER_SIP } from '../lib/sip'

export type BlackjackPhase = 'betting' | 'playing' | 'dealer' | 'settled'

/** Nombre de jeux de 52 cartes dans le sabot. */
export const SHOE_DECKS = 6
/** Sabot remélangé au début d'une manche s'il reste moins de cartes que ce seuil (carte coupe). */
export const SHOE_RESHUFFLE_AT = 75
/** Nombre maximum de mains par joueur (split compris). */
export const MAX_HANDS = 4

/** Une main d'un joueur (un joueur peut en avoir jusqu'à 4 après split). */
export interface BlackjackHand {
  cards: Card[]
  bet: number
  done: boolean
  busted: boolean
  doubled: boolean
  stood: boolean
  /** Main issue d'un split (un 21 n'est alors pas un blackjack naturel). */
  fromSplit: boolean
  /** Main issue d'un split d'As : une seule carte, puis la main est terminée. */
  splitAces: boolean
}

export interface BlackjackSeat {
  playerId: string
  /** Mise de départ du joueur (chaque main splittée reprend une mise égale). */
  bet: number
  hands: BlackjackHand[]
  /** Index de la main en cours de jeu pour ce joueur. */
  activeHand: number
}

export interface BlackjackTable {
  /** Sabot : index 0 = dessus. */
  deck: Card[]
  /** Nombre de jeux à la création du sabot (6). */
  shoeDecks: number
  /** Le sabot a été remélangé au début de cette manche (ou en cours de manche, sabot vide). */
  reshuffled: boolean
  seats: BlackjackSeat[]
  dealer: Card[]
  activeSeat: number
  phase: BlackjackPhase
  message: string
  results: BlackjackResult[]
}

/** Résultat d'UNE main (un joueur splitté a plusieurs entrées, distinguées par `handIndex`). */
export interface BlackjackResult {
  playerId: string
  handIndex: number
  delta: number
  outcome: 'win' | 'lose' | 'push' | 'blackjack'
  sips: number
}

export type BlackjackAction = 'hit' | 'stand' | 'double' | 'split'

// ---------------------------------------------------------------------------
// Cartes & sabot
// ---------------------------------------------------------------------------

export function handValue(hand: Card[]): { total: number; soft: boolean } {
  let total = 0
  let aces = 0
  for (const card of hand) {
    if (card.rank === 'A') {
      aces += 1
      total += 11
    } else if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J') {
      total += 10
    } else {
      total += Number(card.rank)
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10
    aces -= 1
  }
  return { total, soft: aces > 0 && total <= 21 }
}

/** Valeur d'une carte pour le split (As = 11, figures et 10 = 10). */
function pointValue(card: Card): number {
  if (card.rank === 'A') return 11
  if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J') return 10
  return Number(card.rank)
}

/** Sabot mélangé de `decks` jeux (6 par défaut = 312 cartes). */
export function createShoe(decks = SHOE_DECKS, random: RandomFn = Math.random): Card[] {
  return shuffle(createDeck(decks), random)
}

/** Nombre de cartes restantes dans le sabot (pour l'affichage). */
export function shoeCount(table: Pick<BlackjackTable, 'deck'>): number {
  return table.deck.length
}

/** Pioche une carte ; si le sabot est vide (cas extrême), un nouveau sabot est mélangé. */
function drawOne(
  deck: Card[],
  shoeDecks: number,
  random: RandomFn,
): { card: Card; deck: Card[]; reshuffled: boolean } {
  let source = deck
  let reshuffled = false
  if (source.length === 0) {
    source = createShoe(shoeDecks, random)
    reshuffled = true
  }
  return { card: source[0], deck: source.slice(1), reshuffled }
}

// ---------------------------------------------------------------------------
// Création / mises / distribution
// ---------------------------------------------------------------------------

function newHand(bet: number, cards: Card[] = [], extra: Partial<BlackjackHand> = {}): BlackjackHand {
  return {
    cards,
    bet,
    done: false,
    busted: false,
    doubled: false,
    stood: false,
    fromSplit: false,
    splitAces: false,
    ...extra,
  }
}

/**
 * Crée une table. `shoe` permet de conserver le sabot d'une manche à l'autre
 * (sinon un nouveau sabot de 6 jeux est mélangé).
 */
export function createTable(
  playerIds: string[],
  random: RandomFn = Math.random,
  shoe?: Card[],
): BlackjackTable {
  return {
    deck: shoe ? [...shoe] : createShoe(SHOE_DECKS, random),
    shoeDecks: SHOE_DECKS,
    reshuffled: false,
    seats: playerIds.map((playerId) => ({ playerId, bet: 0, hands: [], activeHand: 0 })),
    dealer: [],
    activeSeat: 0,
    phase: 'betting',
    message: 'Placez vos mises',
    results: [],
  }
}

export function placeBets(table: BlackjackTable, bets: Record<string, number>): BlackjackTable {
  const seats = table.seats.map((seat): BlackjackSeat => {
    const bet = Math.max(0, Math.floor(bets[seat.playerId] ?? 0))
    return { playerId: seat.playerId, bet, hands: bet > 0 ? [newHand(bet)] : [], activeHand: 0 }
  })
  return { ...table, seats, results: [], message: 'Mises placées' }
}

/** Termine automatiquement une main qui ne peut plus (ou n'a plus intérêt à) jouer. */
function finalizeHand(hand: BlackjackHand): void {
  if (hand.cards.length === 0) return
  const { total } = handValue(hand.cards)
  if (total > 21) {
    hand.busted = true
    hand.done = true
  } else if (total === 21 || hand.doubled || hand.splitAces) {
    hand.done = true
  }
}

/** Distribue 2 cartes à une main encore vide (donne séquentielle joueur par joueur). */
function dealTwoToHand(
  hand: BlackjackHand,
  deck: Card[],
  shoeDecks: number,
  random: RandomFn,
): { deck: Card[]; reshuffled: boolean } {
  let source = deck
  let reshuffled = false
  while (hand.cards.length < 2) {
    const d = drawOne(source, shoeDecks, random)
    source = d.deck
    if (d.reshuffled) reshuffled = true
    hand.cards.push(d.card)
  }
  finalizeHand(hand)
  return { deck: source, reshuffled }
}

/**
 * Trouve la prochaine main à jouer à partir du joueur actif (inclus), sinon passe au croupier.
 * Les cartes d'un joueur ne sont tirées que lorsqu'arrive son tour.
 */
function advance(
  table: BlackjackTable,
  message: string,
  random: RandomFn = Math.random,
): BlackjackTable {
  for (let s = table.activeSeat; s < table.seats.length; s += 1) {
    const seat = table.seats[s]
    if (seat.bet <= 0) continue
    const h = seat.hands.findIndex((x) => !x.done)
    if (h === -1) continue
    const changedSeat = s !== table.activeSeat

    const seats = table.seats.map((x, i) =>
      i === s
        ? {
            ...x,
            activeHand: h,
            hands: x.hands.map((hand) => ({ ...hand, cards: [...hand.cards] })),
          }
        : x,
    )

    let deck = table.deck
    let reshuffled = table.reshuffled
    const hand = seats[s].hands[h]
    const justDealt = hand.cards.length === 0
    if (justDealt) {
      const dealt = dealTwoToHand(hand, [...deck], table.shoeDecks, random)
      deck = dealt.deck
      reshuffled = reshuffled || dealt.reshuffled
    }

    const next: BlackjackTable = {
      ...table,
      deck,
      reshuffled,
      seats,
      activeSeat: s,
      phase: 'playing',
      message: justDealt && changedSeat ? 'Prochain joueur — cartes distribuées' : message,
    }

    // 21 naturel / auto-done : enchaîner sans action
    if (hand.done) {
      return advance({ ...next, activeSeat: s }, hand.busted ? 'Bust !' : '21 !', random)
    }
    return next
  }
  return { ...table, phase: 'dealer', message: 'Le croupier joue' }
}

export function dealInitial(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  let deck = table.deck
  let reshuffled = false
  if (deck.length < SHOE_RESHUFFLE_AT) {
    deck = createShoe(table.shoeDecks, random)
    reshuffled = true
  } else {
    deck = [...deck]
  }
  const seats = table.seats.map((s): BlackjackSeat => ({
    ...s,
    activeHand: 0,
    hands: s.bet > 0 ? [newHand(s.bet)] : [],
  }))
  const dealer: Card[] = []

  const pull = () => {
    const d = drawOne(deck, table.shoeDecks, random)
    deck = d.deck
    if (d.reshuffled) reshuffled = true
    return d.card
  }

  // Croupier d'abord (ouverte + trouée), puis le 1er joueur sera servi dans advance
  dealer.push(pull(), pull())

  const anyBet = seats.some((s) => s.bet > 0)
  const base: BlackjackTable = {
    ...table,
    deck,
    reshuffled,
    seats,
    dealer,
    activeSeat: 0,
    phase: anyBet ? 'playing' : 'settled',
    message: reshuffled ? 'Sabot remélangé — à vous de jouer' : 'À vous de jouer',
    results: [],
  }
  return anyBet ? advance(base, base.message, random) : base
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** Main en cours de jeu (ou undefined si aucune action possible). */
export function activeHandOf(table: BlackjackTable): BlackjackHand | undefined {
  if (table.phase !== 'playing') return undefined
  const seat = table.seats[table.activeSeat]
  if (!seat || seat.bet <= 0) return undefined
  const hand = seat.hands[seat.activeHand]
  return hand && !hand.done ? hand : undefined
}

/** Split possible : 2 cartes de même rang (ou deux cartes valant 10), moins de 4 mains. */
export function canSplit(table: BlackjackTable): boolean {
  const hand = activeHandOf(table)
  const seat = table.seats[table.activeSeat]
  if (!hand || !seat) return false
  if (hand.cards.length !== 2 || seat.hands.length >= MAX_HANDS) return false
  const [a, b] = hand.cards
  return a.rank === b.rank || (pointValue(a) === 10 && pointValue(b) === 10)
}

/** Double possible : main active de 2 cartes (aussi après un split, sauf split d'As). */
export function canDouble(table: BlackjackTable): boolean {
  const hand = activeHandOf(table)
  return Boolean(hand && hand.cards.length === 2 && !hand.doubled && !hand.splitAces)
}

/** Remplace la main active par une copie profonde modifiable. */
function cloneSeats(table: BlackjackTable): BlackjackSeat[] {
  return table.seats.map((s) => ({
    ...s,
    hands: s.hands.map((h) => ({ ...h, cards: [...h.cards] })),
  }))
}

export function playerHit(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  const current = activeHandOf(table)
  if (!current || current.splitAces) return table
  const seats = cloneSeats(table)
  const hand = seats[table.activeSeat].hands[seats[table.activeSeat].activeHand]

  const d = drawOne(table.deck, table.shoeDecks, random)
  hand.cards.push(d.card)
  finalizeHand(hand)
  const { total } = handValue(hand.cards)
  const next = { ...table, deck: d.deck, seats, reshuffled: table.reshuffled || d.reshuffled }
  if (hand.busted) return advance(next, 'Bust !')
  if (hand.done) return advance(next, '21 !')
  return { ...next, message: `Main à ${total}` }
}

export function playerStand(table: BlackjackTable): BlackjackTable {
  if (!activeHandOf(table)) return table
  const seats = cloneSeats(table)
  const hand = seats[table.activeSeat].hands[seats[table.activeSeat].activeHand]
  hand.stood = true
  hand.done = true
  return advance({ ...table, seats }, 'Reste')
}

export function playerDouble(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  if (!canDouble(table)) return table
  const seats = cloneSeats(table)
  const hand = seats[table.activeSeat].hands[seats[table.activeSeat].activeHand]
  hand.bet *= 2
  hand.doubled = true
  const d = drawOne(table.deck, table.shoeDecks, random)
  hand.cards.push(d.card)
  hand.done = true
  hand.busted = handValue(hand.cards).total > 21
  const total = handValue(hand.cards).total
  return advance(
    { ...table, deck: d.deck, seats, reshuffled: table.reshuffled || d.reshuffled },
    hand.busted ? 'Double bust' : `Double → ${total}`,
  )
}

/**
 * Split : la main active est coupée en deux mains de mise égale ; une carte est tirée sur
 * chacune. Split d'As : une seule carte par main, puis les deux mains sont terminées.
 */
export function playerSplit(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  if (!canSplit(table)) return table
  const seats = cloneSeats(table)
  const seat = seats[table.activeSeat]
  const hand = seat.hands[seat.activeHand]
  const aces = hand.cards[0].rank === 'A'
  const [first, second] = hand.cards

  let deck = table.deck
  let reshuffled = table.reshuffled
  const pull = () => {
    const d = drawOne(deck, table.shoeDecks, random)
    deck = d.deck
    if (d.reshuffled) reshuffled = true
    return d.card
  }

  const flags = { fromSplit: true, splitAces: aces }
  const left = newHand(hand.bet, [first, pull()], flags)
  const right = newHand(hand.bet, [second, pull()], flags)
  finalizeHand(left)
  finalizeHand(right)
  seat.hands.splice(seat.activeHand, 1, left, right)

  return advance(
    { ...table, deck, reshuffled, seats },
    aces ? 'Split d’As — une carte par main' : `Split — ${seat.hands.length} mains`,
  )
}

// ---------------------------------------------------------------------------
// Croupier & règlement
// ---------------------------------------------------------------------------

export function resolveDealer(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  let deck = [...table.deck]
  let reshuffled = table.reshuffled
  const dealer = [...table.dealer]
  // Inutile de tirer si toutes les mains encore en jeu ont bust.
  const live = table.seats.some((s) => s.bet > 0 && s.hands.some((h) => !h.busted))
  while (live && handValue(dealer).total < 17) {
    const d = drawOne(deck, table.shoeDecks, random)
    deck = d.deck
    if (d.reshuffled) reshuffled = true
    dealer.push(d.card)
  }
  return settleRound({ ...table, deck, dealer, reshuffled, phase: 'dealer' })
}

export function settleRound(
  table: BlackjackTable,
  chipsPerSip = DEFAULT_CHIPS_PER_SIP,
): BlackjackTable {
  const dealerTotal = handValue(table.dealer).total
  const dealerBust = dealerTotal > 21
  const results: BlackjackResult[] = []

  for (const seat of table.seats) {
    if (seat.bet <= 0) continue
    seat.hands.forEach((hand, handIndex) => {
      const playerTotal = handValue(hand.cards).total
      const natural = !hand.fromSplit && hand.cards.length === 2 && playerTotal === 21

      let delta = 0
      let outcome: BlackjackResult['outcome'] = 'lose'

      if (hand.busted) {
        delta = -hand.bet
        outcome = 'lose'
      } else if (natural && !(table.dealer.length === 2 && dealerTotal === 21)) {
        delta = Math.floor(hand.bet * 1.5)
        outcome = 'blackjack'
      } else if (dealerBust || playerTotal > dealerTotal) {
        delta = hand.bet
        outcome = 'win'
      } else if (playerTotal === dealerTotal) {
        delta = 0
        outcome = 'push'
      } else {
        delta = -hand.bet
        outcome = 'lose'
      }

      results.push({
        playerId: seat.playerId,
        handIndex,
        delta,
        outcome,
        sips: delta < 0 ? chipsToSips(-delta, chipsPerSip) : 0,
      })
    })
  }

  return {
    ...table,
    phase: 'settled',
    results,
    message: 'Manche terminée',
  }
}
