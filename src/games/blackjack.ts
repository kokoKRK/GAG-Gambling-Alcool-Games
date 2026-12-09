/**
 * Blackjack en gorgées (moteur pur, sans UI).
 *
 * Règles maison : sabot de 6 jeux, donne européenne (le croupier ne reçoit qu'une carte
 * visible ; sa 2e carte n'est tirée qu'après le tour du dernier joueur, comme sur les
 * blackjacks de casino en ligne), le croupier tire jusqu'à 17 (reste sur 17 souple),
 * doubler sur 2 cartes, split jusqu'à 4 mains (As splittés : une carte chacun).
 * Perdre = boire sa mise ; gagner = distribuer sa mise ; blackjack = distribuer 1,5× (arrondi au-dessus).
 */
import { createDeck, shuffle, type Card, type RandomFn } from './cards'

export const SHOE_DECKS = 6
export const RESHUFFLE_BELOW = 60
export const MAX_HANDS = 4

export type BjPhase = 'betting' | 'playing' | 'dealer' | 'settled'
export type BjAction = 'hit' | 'stand' | 'double' | 'split'
export type BjOutcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust'

export interface BjHand {
  cards: Card[]
  bet: number
  doubled: boolean
  done: boolean
  fromSplit: boolean
}

export interface BjSeat {
  pid: string
  hands: BjHand[]
  active: number
}

export interface BjResult {
  pid: string
  hand: number
  bet: number
  outcome: BjOutcome
  drink: number
  win: number
}

export interface BjState {
  phase: BjPhase
  shoe: Card[]
  dealer: Card[]
  seats: BjSeat[]
  /** Index du siège qui joue (phase `playing`). */
  turn: number
  results: BjResult[]
  reshuffled: boolean
}

export function handValue(cards: readonly Card[]): { total: number; soft: boolean } {
  let total = 0
  let aces = 0
  for (const c of cards) {
    if (c.rank === 'A') {
      aces++
      total += 11
    } else if (c.rank === 'K' || c.rank === 'Q' || c.rank === 'J') total += 10
    else total += Number(c.rank)
  }
  while (total > 21 && aces > 0) {
    total -= 10
    aces--
  }
  return { total, soft: aces > 0 }
}

export function isBlackjack(hand: Pick<BjHand, 'cards' | 'fromSplit'>): boolean {
  return !hand.fromSplit && hand.cards.length === 2 && handValue(hand.cards).total === 21
}

const cardValue = (c: Card) => (c.rank === 'A' ? 11 : ['K', 'Q', 'J'].includes(c.rank) ? 10 : Number(c.rank))

export function newShoe(random: RandomFn = Math.random): Card[] {
  return shuffle(createDeck(SHOE_DECKS), random)
}

export function createBlackjack(random: RandomFn = Math.random): BjState {
  return { phase: 'betting', shoe: newShoe(random), dealer: [], seats: [], turn: -1, results: [], reshuffled: false }
}

function drawFrom(state: BjState, random: RandomFn): Card {
  if (state.shoe.length === 0) {
    state.shoe = newShoe(random)
    state.reshuffled = true
  }
  return state.shoe.shift()!
}

function clone(state: BjState): BjState {
  return {
    ...state,
    shoe: [...state.shoe],
    dealer: [...state.dealer],
    seats: state.seats.map((s) => ({ ...s, hands: s.hands.map((h) => ({ ...h, cards: [...h.cards] })) })),
    results: [...state.results],
  }
}

/** Une main est finie dès 21 ou plus (ou après un double / des As splittés). */
function closeIfDone(hand: BjHand): void {
  if (handValue(hand.cards).total >= 21) hand.done = true
}

/** Distribue une nouvelle manche. `bets` : mise par joueur (0 = ne joue pas). */
export function deal(prev: BjState, bets: Record<string, number>, random: RandomFn = Math.random): BjState {
  const state = clone(prev)
  state.reshuffled = false
  if (state.shoe.length < RESHUFFLE_BELOW) {
    state.shoe = newShoe(random)
    state.reshuffled = true
  }
  state.seats = Object.entries(bets)
    .filter(([, b]) => b > 0)
    .map(([pid, bet]) => ({
      pid,
      active: 0,
      hands: [{ cards: [], bet: Math.floor(bet), doubled: false, done: false, fromSplit: false }],
    }))
  state.dealer = []
  state.results = []
  if (state.seats.length === 0) return { ...state, phase: 'betting' }
  // Donne européenne : une carte à chacun, une au croupier, puis une 2e à chacun.
  // Pas de carte cachée : le croupier tire sa 2e carte après le dernier joueur.
  for (const seat of state.seats) seat.hands[0].cards.push(drawFrom(state, random))
  state.dealer.push(drawFrom(state, random))
  for (const seat of state.seats) seat.hands[0].cards.push(drawFrom(state, random))
  for (const seat of state.seats) closeIfDone(seat.hands[0])
  state.phase = 'playing'
  state.turn = 0
  return advance(state, random)
}

/**
 * Avance jusqu'à la prochaine main à jouer, sinon passe au croupier.
 * Après un split, chaque main reçoit sa 2e carte seulement quand vient son tour
 * (on joue les mains une par une, comme au casino).
 */
function advance(state: BjState, random: RandomFn = Math.random): BjState {
  for (let s = Math.max(0, state.turn); s < state.seats.length; s++) {
    const seat = state.seats[s]
    for (let h = 0; h < seat.hands.length; h++) {
      const hand = seat.hands[h]
      if (hand.done) continue
      if (hand.cards.length === 1) {
        hand.cards.push(drawFrom(state, random))
        // As splittés : une seule carte chacun
        if (hand.fromSplit && hand.cards[0].rank === 'A') hand.done = true
        else closeIfDone(hand)
        if (hand.done) continue
      }
      seat.active = h
      state.turn = s
      state.phase = 'playing'
      return state
    }
  }
  state.turn = -1
  state.phase = 'dealer'
  return state
}

export function currentSeat(state: BjState): BjSeat | undefined {
  return state.phase === 'playing' ? state.seats[state.turn] : undefined
}

export function currentHand(state: BjState): BjHand | undefined {
  const seat = currentSeat(state)
  return seat?.hands[seat.active]
}

export function canDouble(state: BjState): boolean {
  const hand = currentHand(state)
  return Boolean(hand && hand.cards.length === 2 && !hand.done)
}

export function canSplit(state: BjState): boolean {
  const seat = currentSeat(state)
  const hand = currentHand(state)
  return Boolean(
    seat &&
      hand &&
      hand.cards.length === 2 &&
      seat.hands.length < MAX_HANDS &&
      cardValue(hand.cards[0]) === cardValue(hand.cards[1]),
  )
}

export function legalActions(state: BjState, pid: string): BjAction[] {
  const seat = currentSeat(state)
  if (!seat || seat.pid !== pid) return []
  const out: BjAction[] = ['hit', 'stand']
  if (canDouble(state)) out.push('double')
  if (canSplit(state)) out.push('split')
  return out
}

/** Action du joueur dont c'est le tour. Une action illégale ne change rien. */
export function act(prev: BjState, pid: string, action: BjAction, random: RandomFn = Math.random): BjState {
  if (!legalActions(prev, pid).includes(action)) return prev
  const state = clone(prev)
  const seat = state.seats[state.turn]
  const hand = seat.hands[seat.active]
  switch (action) {
    case 'hit':
      hand.cards.push(drawFrom(state, random))
      closeIfDone(hand)
      break
    case 'stand':
      hand.done = true
      break
    case 'double':
      hand.bet *= 2
      hand.doubled = true
      hand.cards.push(drawFrom(state, random))
      hand.done = true
      break
    case 'split': {
      // La main jouée reçoit sa 2e carte tout de suite (via advance) ; l'autre attend son tour
      const second: BjHand = { cards: [hand.cards[1]], bet: hand.bet, doubled: false, done: false, fromSplit: true }
      hand.cards = [hand.cards[0]]
      hand.fromSplit = true
      seat.hands.splice(seat.active + 1, 0, second)
      break
    }
  }
  return advance(state, random)
}

/** Le joueur absent ou trop lent : on reste sur toutes ses mains. */
export function standAll(prev: BjState, random: RandomFn = Math.random): BjState {
  const seat = currentSeat(prev)
  if (!seat) return prev
  const state = clone(prev)
  for (const h of state.seats[state.turn].hands) {
    // Une main splittée pas encore servie reçoit quand même sa 2e carte
    if (h.cards.length === 1) h.cards.push(drawFrom(state, random))
    h.done = true
  }
  return advance(state, random)
}

export function dealerMustDraw(state: BjState): boolean {
  if (state.phase !== 'dealer') return false
  // La 2e carte du croupier sort toujours (elle peut faire un blackjack).
  if (state.dealer.length < 2) return true
  const live = state.seats.some((s) => s.hands.some((h) => handValue(h.cards).total <= 21 && !isBlackjack(h)))
  return live && handValue(state.dealer).total < 17
}

/** Une carte pour le croupier (la TV l'appelle avec une pause pour le suspense). */
export function dealerDraw(prev: BjState, random: RandomFn = Math.random): BjState {
  if (!dealerMustDraw(prev)) return prev
  const state = clone(prev)
  state.dealer.push(drawFrom(state, random))
  return state
}

/** Règle la manche (phase `dealer` terminée). */
export function settle(prev: BjState): BjState {
  const state = clone(prev)
  const dealer = handValue(state.dealer).total
  const dealerBj = state.dealer.length === 2 && dealer === 21
  const results: BjResult[] = []
  for (const seat of state.seats) {
    seat.hands.forEach((hand, i) => {
      const total = handValue(hand.cards).total
      let outcome: BjOutcome
      if (total > 21) outcome = 'bust'
      else if (isBlackjack(hand)) outcome = dealerBj ? 'push' : 'blackjack'
      else if (dealerBj) outcome = 'lose'
      else if (dealer > 21 || total > dealer) outcome = 'win'
      else if (total === dealer) outcome = 'push'
      else outcome = 'lose'
      const drink = outcome === 'lose' || outcome === 'bust' ? hand.bet : 0
      const win = outcome === 'win' ? hand.bet : outcome === 'blackjack' ? Math.ceil(hand.bet * 1.5) : 0
      results.push({ pid: seat.pid, hand: i, bet: hand.bet, outcome, drink, win })
    })
  }
  return { ...state, phase: 'settled', turn: -1, results }
}

export const OUTCOME_LABEL: Record<BjOutcome, string> = {
  blackjack: 'Blackjack !',
  win: 'Gagné',
  push: 'Égalité',
  lose: 'Perdu',
  bust: 'Sauté',
}

/** Annonce de victoire d'un joueur (combos : double, split…). `rank` : la plus forte passe en titre sur la télé. */
export interface WinCombo {
  title: string
  rank: number
  /** Gorgées à distribuer au total. */
  win: number
}

export function winCombo(seat: BjSeat, results: BjResult[]): WinCombo | null {
  const mine = results.filter((r) => r.pid === seat.pid)
  const wins = mine.filter((r) => r.outcome === 'win' || r.outcome === 'blackjack')
  if (wins.length === 0) return null
  const win = wins.reduce((s, r) => s + r.win, 0)
  const n = seat.hands.length
  const split = n > 1
  const doubledWin = wins.some((r) => seat.hands[r.hand]?.doubled)
  if (wins.some((r) => r.outcome === 'blackjack')) return { title: 'BLACKJACK !', rank: 5, win }
  if (split && doubledWin) return { title: 'COMBO SPLIT + DOUBLE !', rank: 4, win }
  if (split && wins.length === n) return { title: `SPLIT GAGNANT ×${n} !`, rank: 3, win }
  if (doubledWin) return { title: 'DOUBLE GAGNANT !', rank: 3, win }
  if (split) return { title: `${wins.length}/${n} MAINS GAGNÉES !`, rank: 2, win }
  return { title: 'GAGNÉ !', rank: 1, win }
}

/** Détail du calcul d'une main, carte par carte : « 4 + 10 + 7 ». */
export function sumLine(cards: Card[]): string {
  return cards.map((c) => (c.rank === 'A' ? 'A' : ['K', 'Q', 'J'].includes(c.rank) ? '10' : c.rank)).join(' + ')
}
