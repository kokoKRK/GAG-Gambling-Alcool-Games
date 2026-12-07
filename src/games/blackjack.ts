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
  /** Mise de la main (utile pour tournée générale). */
  bet: number
  delta: number
  outcome: 'win' | 'lose' | 'push' | 'blackjack'
  sips: number
}

/** Blackjack naturel : 2 cartes, total 21, hors split. */
export function isNaturalBlackjack(hand: BlackjackHand): boolean {
  return !hand.fromSplit && hand.cards.length === 2 && handValue(hand.cards).total === 21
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
  } else if (total === 21 || hand.doubled) {
    hand.done = true
  } else if (hand.splitAces && hand.cards.length >= 2) {
    // As splittés : une seule pioche, puis la main est close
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
 * Prochaine main jouable sur un siège, en avant seulement (jamais revenir en arrière
 * après un split : main 0 terminée → main 1, etc.).
 */
function nextHandIndex(seat: BlackjackSeat, fromInclusive: number): number {
  for (let i = Math.max(0, fromInclusive); i < seat.hands.length; i += 1) {
    if (!seat.hands[i].done) return i
  }
  return -1
}

/**
 * Trouve la prochaine main à jouer à partir du joueur actif (inclus), sinon passe au croupier.
 * Les cartes d'un joueur (siège) ne sont tirées que lorsqu'arrive son tour — pas entre deux
 * mains issues d'un split (déjà servies).
 */
function advance(
  table: BlackjackTable,
  message: string,
  random: RandomFn = Math.random,
): BlackjackTable {
  for (let s = table.activeSeat; s < table.seats.length; s += 1) {
    const seat = table.seats[s]
    if (seat.bet <= 0) continue

    // Même siège : si la main courante est finie, démarrer à la suivante (pas findIndex 0)
    const from =
      s === table.activeSeat && seat.hands[seat.activeHand]?.done
        ? seat.activeHand + 1
        : s === table.activeSeat
          ? seat.activeHand
          : 0
    const h = nextHandIndex(seat, from)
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
    // Première donne du siège uniquement (main vide, pas un split)
    const justDealt = hand.cards.length === 0 && !hand.fromSplit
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
      message:
        justDealt && changedSeat
          ? 'Prochain joueur — cartes distribuées'
          : h > 0 && s === table.activeSeat
            ? `Main ${h + 1} — à toi`
            : message,
    }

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

  // Croupier d'abord (ouverte + trouée), puis le 1er joueur — anim UI suit cet ordre
  const first = seats.findIndex((s) => s.bet > 0)
  const dealer: Card[] = []
  const pull = () => {
    const d = drawOne(deck, table.shoeDecks, random)
    deck = d.deck
    if (d.reshuffled) reshuffled = true
    return d.card
  }
  if (first >= 0) dealer.push(pull(), pull())

  if (first >= 0) {
    const dealt = dealTwoToHand(seats[first].hands[0], deck, table.shoeDecks, random)
    deck = dealt.deck
    if (dealt.reshuffled) reshuffled = true
  }

  const anyBet = seats.some((s) => s.bet > 0)
  const firstHand = first >= 0 ? seats[first].hands[0] : undefined
  const natural = firstHand ? isNaturalBlackjack(firstHand) : false
  const base: BlackjackTable = {
    ...table,
    deck,
    reshuffled,
    seats,
    dealer,
    activeSeat: Math.max(0, first),
    phase: anyBet ? 'playing' : 'settled',
    message: natural
      ? 'BLACKJACK !'
      : reshuffled
        ? 'Sabot remélangé — à vous de jouer'
        : 'À vous de jouer',
    results: [],
  }
  if (!anyBet) return base
  // BJ naturel : l’UI joue l’anim puis advancePlay — ne pas sauter la célébration
  if (firstHand?.done && !natural) {
    return advance({ ...base, activeSeat: first }, '21 !', random)
  }
  return base
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** Index de la prochaine main jouable (cartes présentes), en avant depuis `from`. */
function firstPlayableHandIndex(seat: BlackjackSeat, from = 0): number {
  for (let i = Math.max(0, from); i < seat.hands.length; i += 1) {
    if (!seat.hands[i].done && seat.hands[i].cards.length > 0) return i
  }
  return -1
}

/** Main en cours de jeu (ou undefined si aucune action possible). */
export function activeHandOf(table: BlackjackTable): BlackjackHand | undefined {
  if (table.phase !== 'playing') return undefined
  const seat = table.seats[table.activeSeat]
  if (!seat || seat.bet <= 0) return undefined
  const hand = seat.hands[seat.activeHand]
  if (hand && !hand.done && hand.cards.length > 0) return hand
  const idx = firstPlayableHandIndex(seat, seat.activeHand)
  if (idx >= 0) return seat.hands[idx]
  const any = firstPlayableHandIndex(seat, 0)
  return any >= 0 ? seat.hands[any] : undefined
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

/**
 * Double possible : 2 cartes (classique), ou 1 carte juste après un split
 * (pas d’As splittés — une seule pioche max sur les As).
 */
export function canDouble(table: BlackjackTable): boolean {
  const hand = activeHandOf(table)
  if (!hand || hand.doubled || hand.splitAces) return false
  if (hand.cards.length === 2) return true
  return hand.fromSplit && hand.cards.length === 1
}

/** Remplace la main active par une copie profonde modifiable. */
function cloneSeats(table: BlackjackTable): BlackjackSeat[] {
  return table.seats.map((s) => ({
    ...s,
    hands: s.hands.map((h) => ({ ...h, cards: [...h.cards] })),
  }))
}

/** Aligne activeHand sur une main jouable avant d'agir (ne recule jamais). */
function withPlayableHand(table: BlackjackTable): BlackjackTable {
  const seat = table.seats[table.activeSeat]
  if (!seat) return table
  const cur = seat.hands[seat.activeHand]
  if (cur && !cur.done && cur.cards.length > 0) return table
  let idx = firstPlayableHandIndex(seat, seat.activeHand)
  if (idx < 0) idx = firstPlayableHandIndex(seat, 0)
  if (idx < 0 || idx === seat.activeHand) return table
  return {
    ...table,
    seats: table.seats.map((s, i) => (i === table.activeSeat ? { ...s, activeHand: idx } : s)),
  }
}

export function playerHit(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  table = withPlayableHand(table)
  const current = activeHandOf(table)
  if (!current) return table
  // As splittés : une seule pioche autorisée
  if (current.splitAces && current.cards.length >= 2) return table
  const seats = cloneSeats(table)
  const hand = seats[table.activeSeat].hands[seats[table.activeSeat].activeHand]

  const d = drawOne(table.deck, table.shoeDecks, random)
  hand.cards.push(d.card)
  finalizeHand(hand)
  const { total } = handValue(hand.cards)
  const next = { ...table, deck: d.deck, seats, reshuffled: table.reshuffled || d.reshuffled }
  // Bust / 21 : UI temporise via advancePlay
  if (hand.busted) return { ...next, message: 'Bust !' }
  if (hand.done && hand.splitAces) return advance(next, 'As splitté', random)
  if (hand.done) return { ...next, message: total === 21 ? '21 !' : `Main à ${total}` }
  return { ...next, message: `Main à ${total}` }
}

export function playerStand(table: BlackjackTable): BlackjackTable {
  table = withPlayableHand(table)
  if (!activeHandOf(table)) return table
  const seats = cloneSeats(table)
  const hand = seats[table.activeSeat].hands[seats[table.activeSeat].activeHand]
  hand.stood = true
  hand.done = true
  return advance({ ...table, seats }, 'Reste')
}

export function playerDouble(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  table = withPlayableHand(table)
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
  // Toujours laisser l’UI temporiser (voir la carte) avant advancePlay —
  // sinon la main suivante devient active pendant le flip et se fait « sauter ».
  return {
    ...table,
    deck: d.deck,
    seats,
    reshuffled: table.reshuffled || d.reshuffled,
    message: hand.busted ? 'Double bust' : `Double → ${total}`,
  }
}

/**
 * Split : sépare la paire en deux mains (1 carte chacune), sans piocher.
 * Le joueur peut ensuite tirer / doubler / re-splitter sur chaque main.
 */
export function playerSplit(table: BlackjackTable, _random: RandomFn = Math.random): BlackjackTable {
  table = withPlayableHand(table)
  if (!canSplit(table)) return table
  const seats = cloneSeats(table)
  const seat = seats[table.activeSeat]
  const splitAt = seat.activeHand
  const hand = seat.hands[splitAt]
  const aces = hand.cards[0].rank === 'A'
  const [first, second] = hand.cards

  const flags = { fromSplit: true, splitAces: aces }
  const left = newHand(hand.bet, [first], flags)
  const right = newHand(hand.bet, [second], flags)
  finalizeHand(left)
  finalizeHand(right)
  seat.hands.splice(splitAt, 1, left, right)
  // Rester sur la main gauche du split (ne jamais revenir à une main précédente)
  if (!left.done) {
    seat.activeHand = splitAt
  } else {
    const nxt = firstPlayableHandIndex(seat, splitAt)
    seat.activeHand = nxt >= 0 ? nxt : splitAt
  }

  return {
    ...table,
    seats,
    phase: 'playing',
    message: aces
      ? `Split d’As — ${seat.hands.length} mains (une pioche chacune)`
      : `Split — ${seat.hands.length} mains (pioche quand tu veux)`,
  }
}

/** Passe à la main / joueur suivant (après suspense bust / 21). */
export function advancePlay(
  table: BlackjackTable,
  message = 'Suite',
  random: RandomFn = Math.random,
): BlackjackTable {
  return advance(table, message, random)
}

// ---------------------------------------------------------------------------
// Croupier & règlement
// ---------------------------------------------------------------------------

/** Le croupier doit encore tirer (mains vivantes + total < 17). */
export function dealerShouldHit(table: BlackjackTable): boolean {
  const live = table.seats.some((s) => s.bet > 0 && s.hands.some((h) => !h.busted))
  return live && handValue(table.dealer).total < 17
}

/** Une carte croupier (pour l’anim séquentielle TV). */
export function dealerDrawOne(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  if (!dealerShouldHit(table)) return table
  const d = drawOne(table.deck, table.shoeDecks, random)
  return {
    ...table,
    deck: d.deck,
    reshuffled: table.reshuffled || d.reshuffled,
    dealer: [...table.dealer, d.card],
    phase: 'dealer',
    message: `Croupier → ${handValue([...table.dealer, d.card]).total}`,
  }
}

export function resolveDealer(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  let next: BlackjackTable = { ...table, phase: 'dealer' }
  while (dealerShouldHit(next)) {
    next = dealerDrawOne(next, random)
  }
  return settleRound(next)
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
        bet: hand.bet,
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
