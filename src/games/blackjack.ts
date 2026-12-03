import { type Card, createDeck, draw, shuffle, type RandomFn } from './cards'
import { chipsToSips, DEFAULT_CHIPS_PER_SIP } from '../lib/sip'

export type BlackjackPhase = 'betting' | 'playing' | 'dealer' | 'settled'

export interface BlackjackSeat {
  playerId: string
  hand: Card[]
  bet: number
  done: boolean
  busted: boolean
  doubled: boolean
  stood: boolean
}

export interface BlackjackTable {
  deck: Card[]
  seats: BlackjackSeat[]
  dealer: Card[]
  activeSeat: number
  phase: BlackjackPhase
  message: string
  results: BlackjackResult[]
}

export interface BlackjackResult {
  playerId: string
  delta: number
  outcome: 'win' | 'lose' | 'push' | 'blackjack'
  sips: number
}

export type BlackjackAction = 'hit' | 'stand' | 'double'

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

export function createTable(playerIds: string[], random: RandomFn = Math.random): BlackjackTable {
  return {
    deck: shuffle(createDeck(), random),
    seats: playerIds.map((playerId) => ({
      playerId,
      hand: [],
      bet: 0,
      done: false,
      busted: false,
      doubled: false,
      stood: false,
    })),
    dealer: [],
    activeSeat: 0,
    phase: 'betting',
    message: 'Placez vos mises',
    results: [],
  }
}

export function placeBets(table: BlackjackTable, bets: Record<string, number>): BlackjackTable {
  const seats = table.seats.map((seat) => ({
    ...seat,
    bet: Math.max(0, Math.floor(bets[seat.playerId] ?? 0)),
    hand: [] as Card[],
    done: false,
    busted: false,
    doubled: false,
    stood: false,
  }))
  return { ...table, seats, results: [], message: 'Mises placées' }
}

export function dealInitial(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  let deck = table.deck.length < 15 ? shuffle(createDeck(), random) : [...table.deck]
  const seats = table.seats.map((s) => ({ ...s, hand: [] as Card[] }))
  const dealer: Card[] = []

  for (let round = 0; round < 2; round += 1) {
    for (let i = 0; i < seats.length; i += 1) {
      if (seats[i].bet <= 0) continue
      const drawn = draw(deck, 1)
      deck = drawn.deck
      seats[i].hand.push(drawn.cards[0])
    }
    const drawn = draw(deck, 1)
    deck = drawn.deck
    dealer.push(drawn.cards[0])
  }

  const first = seats.findIndex((s) => s.bet > 0)
  return {
    ...table,
    deck,
    seats,
    dealer,
    activeSeat: first === -1 ? 0 : first,
    phase: first === -1 ? 'settled' : 'playing',
    message: 'À vous de jouer',
    results: [],
  }
}

function advanceSeat(table: BlackjackTable): BlackjackTable {
  let idx = table.activeSeat + 1
  while (idx < table.seats.length) {
    const seat = table.seats[idx]
    if (seat.bet > 0 && !seat.done) {
      return { ...table, activeSeat: idx, message: 'Prochain joueur' }
    }
    idx += 1
  }
  return { ...table, phase: 'dealer', message: 'Le croupier joue' }
}

export function playerHit(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  if (table.phase !== 'playing') return table
  const seats = table.seats.map((s) => ({ ...s, hand: [...s.hand] }))
  const seat = seats[table.activeSeat]
  if (!seat || seat.done || seat.bet <= 0) return table

  let deck = table.deck
  if (deck.length < 2) deck = shuffle(createDeck(), random)
  const drawn = draw(deck, 1)
  seat.hand.push(drawn.cards[0])
  const { total } = handValue(seat.hand)
  if (total > 21) {
    seat.busted = true
    seat.done = true
    return advanceSeat({ ...table, deck: drawn.deck, seats, message: 'Bust !' })
  }
  return { ...table, deck: drawn.deck, seats, message: `Main à ${total}` }
}

export function playerStand(table: BlackjackTable): BlackjackTable {
  if (table.phase !== 'playing') return table
  const seats = table.seats.map((s, i) =>
    i === table.activeSeat ? { ...s, stood: true, done: true } : s,
  )
  return advanceSeat({ ...table, seats, message: 'Reste' })
}

export function playerDouble(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  if (table.phase !== 'playing') return table
  const seats = table.seats.map((s) => ({ ...s, hand: [...s.hand] }))
  const seat = seats[table.activeSeat]
  if (!seat || seat.hand.length !== 2 || seat.doubled) return table
  seat.bet *= 2
  seat.doubled = true
  let deck = table.deck
  if (deck.length < 2) deck = shuffle(createDeck(), random)
  const drawn = draw(deck, 1)
  seat.hand.push(drawn.cards[0])
  const { total } = handValue(seat.hand)
  seat.done = true
  seat.busted = total > 21
  return advanceSeat({
    ...table,
    deck: drawn.deck,
    seats,
    message: seat.busted ? 'Double bust' : `Double → ${total}`,
  })
}

export function resolveDealer(table: BlackjackTable, random: RandomFn = Math.random): BlackjackTable {
  let deck = [...table.deck]
  const dealer = [...table.dealer]
  while (handValue(dealer).total < 17) {
    if (deck.length < 2) deck = shuffle(createDeck(), random)
    const drawn = draw(deck, 1)
    deck = drawn.deck
    dealer.push(drawn.cards[0])
  }
  return settleRound({ ...table, deck, dealer, phase: 'dealer' })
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
    const playerTotal = handValue(seat.hand).total
    const natural = seat.hand.length === 2 && playerTotal === 21 && !seat.doubled

    let delta = 0
    let outcome: BlackjackResult['outcome'] = 'lose'

    if (seat.busted) {
      delta = -seat.bet
      outcome = 'lose'
    } else if (natural && !(table.dealer.length === 2 && dealerTotal === 21)) {
      delta = Math.floor(seat.bet * 1.5)
      outcome = 'blackjack'
    } else if (dealerBust || playerTotal > dealerTotal) {
      delta = seat.bet
      outcome = 'win'
    } else if (playerTotal === dealerTotal) {
      delta = 0
      outcome = 'push'
    } else {
      delta = -seat.bet
      outcome = 'lose'
    }

    results.push({
      playerId: seat.playerId,
      delta,
      outcome,
      sips: delta < 0 ? chipsToSips(-delta, chipsPerSip) : 0,
    })
  }

  return {
    ...table,
    phase: 'settled',
    results,
    message: 'Manche terminée',
  }
}
