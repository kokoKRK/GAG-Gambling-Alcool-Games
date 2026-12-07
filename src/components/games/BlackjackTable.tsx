import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  activeHandOf,
  advancePlay,
  canDouble,
  canSplit,
  createTable,
  dealInitial,
  dealerDrawOne,
  dealerShouldHit,
  isNaturalBlackjack,
  MAX_HANDS,
  placeBets,
  playerDouble,
  playerHit,
  playerSplit,
  playerStand,
  settleRound,
  SHOE_DECKS,
  SHOE_RESHUFFLE_AT,
  shoeCount,
  type BlackjackResult,
  type BlackjackTable as BJ,
} from '../../games/blackjack'
import { GORGE_CHIPS, gorgeLabel } from '../../lib/tvEconomy'
import { isTvMode } from '../../lib/tvMode'
import { usePartyStore } from '../../store/partyStore'
import { PlayerRail } from '../PlayerRail'
import { SipGiftBar } from '../SipGiftBar'
import { TurnBanner } from '../TurnBanner'
import { CasinoChip, ChipStack } from '../CasinoChip'
import { playDeal, playWin } from '../../lib/sound'
import { useMatchSync } from '../../lib/useMatchSync'
import { blackjackMatchPhase, parseBlackjackSync } from '../../lib/matchSync'
import { usePhoneViews } from '../../remote/usePhoneViews'
import type { PhoneButton, PhoneView } from '../../remote/protocol'
import { handValue } from '../../games/blackjack'
import { DealtCard } from './DealtCard'
import { HandTotal } from './HandTotal'
import { BlackjackFanfare } from './BlackjackFanfare'
import styles from './TableShared.module.css'
import bjStyles from './BlackjackTable.module.css'

const CHIP_PICK_DEFAULT = [5, 10, 25, 50, 100] as const
const SUSPENSE_MS = 2000
/** Pause après le dernier joueur avant le croupier (voir la dernière carte). */
const AFTER_LAST_PLAYER_MS = 2000
const DEALER_HOLE_FLIP_MS = 1200
const DEALER_HIT_GAP_MS = 1100
/** Pause une fois le croupier terminé, pour bien voir le résultat. */
const AFTER_DEALER_DONE_MS = 2000
const BJ_FANFARE_MS = 3200

type DrinkRecapLine = { playerId: string; name: string; sips: number }

const OUTCOME_FR: Record<BlackjackResult['outcome'], string> = {
  win: 'gagné',
  lose: 'perdu',
  push: 'égalité',
  blackjack: 'blackjack',
}

export function BlackjackTable() {
  const players = usePartyStore((s) => s.players)
  const applyChipDelta = usePartyStore((s) => s.applyChipDelta)
  const grantSipBank = usePartyStore((s) => s.grantSipBank)
  const setScreen = usePartyStore((s) => s.setScreen)
  const setTurnPlayer = usePartyStore((s) => s.setTurnPlayer)
  const resolveSideBets = usePartyStore((s) => s.resolveSideBets)

  const [table, setTable] = useState<BJ>(() => createTable(players.map((p) => p.id)))
  const [betDraft, setBetDraft] = useState<Record<string, number>>(() =>
    Object.fromEntries(players.map((p) => [p.id, 0])),
  )
  /** -1 = résultats / attente ; 0…n-1 = joueur qui mise ; n = toutes validées. */
  const [betStep, setBetStep] = useState(0)
  const [leaveConfirm, setLeaveConfirm] = useState(false)
  const [bjFanfare, setBjFanfare] = useState<{ playerName: string; bet: number } | null>(null)
  const [holeRevealed, setHoleRevealed] = useState(false)
  const [drinkRecap, setDrinkRecap] = useState<DrinkRecapLine[] | null>(null)
  const settledKey = useRef<string | null>(null)
  const bjCelebrated = useRef<string | null>(null)
  const dealerGen = useRef(0)
  const shoeRef = useRef<HTMLDivElement>(null)

  // Sync en ligne : l'hôte distribue (RNG), l'état complet est partagé après chaque coup.
  const { online, isHost, myId, matchState, patch } = useMatchSync('blackjack')
  const tableRef = useRef(table)
  const revRef = useRef(0)
  const syncedRef = useRef(false)

  function publish(next: BJ, bets: Record<string, number>, bump: boolean) {
    if (bump) revRef.current += 1
    if (!online || !myId) return
    syncedRef.current = true
    void patch(blackjackMatchPhase(next.phase), {
      rev: revRef.current,
      by: myId,
      table: next,
      bets,
    })
  }

  useEffect(() => {
    if (!online) return
    const remote = parseBlackjackSync(matchState)
    if (!remote) return
    if (remote.by === myId && syncedRef.current) return // écho de notre propre coup
    if (remote.rev < revRef.current) return // instantané périmé
    const first = !syncedRef.current
    const newer = remote.rev > revRef.current
    syncedRef.current = true
    revRef.current = remote.rev
    setBetDraft((d) => ({ ...d, ...remote.bets }))
    if (first || newer) {
      if (remote.table.phase !== 'settled') settledKey.current = null
      if (remote.table.phase === 'playing' && tableRef.current.phase !== 'playing') playDeal()
      tableRef.current = remote.table
      setTable(remote.table)
    }
  }, [online, matchState, myId])

  const canAct = (seatPlayerId?: string) => !online || isHost || seatPlayerId === myId

  const activeSeat = table.seats[table.activeSeat]
  const activePlayer = players.find((p) => p.id === activeSeat?.playerId)
  const activeHand = activeHandOf(table)
  const tableSkin = activePlayer?.activeSkin ?? players[0]?.activeSkin ?? 'felt-classic'
  const remaining = shoeCount(table)

  // Mise déjà engagée par le joueur actif (toutes mains) : split / double exigent assez de GAG$.
  const committed = activeSeat ? activeSeat.hands.reduce((sum, h) => sum + h.bet, 0) : 0
  const canAfford = (activePlayer?.coins ?? 0) >= committed + (activeHand?.bet ?? 0)
  const splitOk = canSplit(table) && canAfford
  const doubleOk = canDouble(table) && canAfford

  let splitHint = ''
  if (activeHand && activeSeat) {
    if (activeSeat.hands.length >= MAX_HANDS) splitHint = `Split indisponible : maximum ${MAX_HANDS} mains.`
    else if (activeHand.cards.length === 2 && canSplit(table) && !canAfford)
      splitHint = 'Split / double : pas assez de GAG$ pour une mise supplémentaire.'
    else if (activeHand.splitAces) splitHint = 'Split d’As : une seule carte par main.'
  }

  const bettingOpen = table.phase === 'betting' || table.phase === 'settled'
  const bettor =
    bettingOpen && betStep >= 0 && betStep < players.length ? players[betStep] : undefined
  const allBetsLocked = bettingOpen && betStep >= players.length
  const awaitNewRound = table.phase === 'settled' && betStep < 0
  const bettorBet = bettor ? (betDraft[bettor.id] ?? 0) : 0

  useEffect(() => {
    if (table.phase === 'playing' && activePlayer) setTurnPlayer(activePlayer.id)
    else if (bettingOpen && bettor) setTurnPlayer(bettor.id)
    else setTurnPlayer(null)
    return () => setTurnPlayer(null)
  }, [table.phase, activePlayer?.id, bettingOpen, bettor?.id, setTurnPlayer])

  function startRound() {
    if (online && !isHost) return
    if (!allBetsLocked) return
    if (!Object.values(betDraft).some((v) => v > 0)) return
    settledKey.current = null
    bjCelebrated.current = null
    dealerGen.current += 1
    setBjFanfare(null)
    setHoleRevealed(false)
    setDrinkRecap(null)
    // Le sabot (6 jeux) est conservé d'une manche à l'autre ; remélangé sous le seuil de coupe.
    let next = createTable(
      players.map((p) => p.id),
      Math.random,
      tableRef.current.deck,
    )
    next = placeBets(next, betDraft)
    next = dealInitial(next)
    playDeal()
    tableRef.current = next
    setTable(next)
    publish(next, betDraft, true)
  }

  function addChip(value: number) {
    if (!bettor || !canAct(bettor.id)) return
    const max = bettor.coins
    const nextVal = Math.min(max, (betDraft[bettor.id] ?? 0) + value)
    changeBet(bettor.id, nextVal)
  }

  function clearBet() {
    if (!bettor || !canAct(bettor.id)) return
    changeBet(bettor.id, 0)
  }

  function confirmBet() {
    if (!bettor || !canAct(bettor.id)) return
    setBetStep((s) => Math.min(players.length, s + 1))
  }

  function backBet() {
    if (betStep <= 0) return
    setBetStep((s) => s - 1)
  }

  function restartBetting() {
    setBetDraft(Object.fromEntries(players.map((p) => [p.id, 0])))
    setBetStep(0)
    setDrinkRecap(null)
    if (table.phase === 'settled') {
      const next = {
        ...createTable(
          players.map((p) => p.id),
          Math.random,
          tableRef.current.deck,
        ),
        message: 'Placez vos mises — un joueur à la fois',
      }
      tableRef.current = next
      setTable(next)
      publish(next, Object.fromEntries(players.map((p) => [p.id, 0])), true)
    }
  }

  const suspenseTimer = useRef<number | null>(null)

  function commitTable(next: BJ) {
    tableRef.current = next
    setTable(next)
    publish(next, betDraft, true)
  }

  /** Séquence croupier : pause → flip trouée → tires → 2 s pour voir → règlement. */
  function beginDealerSequence(pauseMs = AFTER_LAST_PLAYER_MS) {
    const gen = ++dealerGen.current
    setHoleRevealed(false)
    window.setTimeout(() => {
      if (gen !== dealerGen.current) return
      setHoleRevealed(true)
      window.setTimeout(() => {
        if (gen !== dealerGen.current) return
        const hitNext = () => {
          if (gen !== dealerGen.current) return
          const cur = tableRef.current
          if (cur.phase !== 'dealer') return
          if (dealerShouldHit(cur)) {
            const drawn = dealerDrawOne(cur)
            commitTable(drawn)
            window.setTimeout(hitNext, DEALER_HIT_GAP_MS)
            return
          }
          // Croupier fini : laisser voir le jeu avant le récap
          window.setTimeout(() => {
            if (gen !== dealerGen.current) return
            commitTable(settleRound(tableRef.current))
          }, AFTER_DEALER_DONE_MS)
        }
        hitNext()
      }, DEALER_HOLE_FLIP_MS)
    }, pauseMs)
  }

  function applyAction(action: (t: BJ) => BJ) {
    const current = tableRef.current
    if (current.phase !== 'playing') return
    if (!canAct(current.seats[current.activeSeat]?.playerId)) return
    let next = action(current)
    if (next === current) return

    const handDone =
      next.phase === 'playing' &&
      Boolean(next.seats[next.activeSeat]?.hands[next.seats[next.activeSeat].activeHand]?.done)
    const needsSuspense =
      next.message === 'Bust !' ||
      next.message === 'Double bust' ||
      next.message === '21 !' ||
      next.message.startsWith('Double') ||
      (handDone && next.message !== 'BLACKJACK !')

    if (needsSuspense && next.phase === 'playing') {
      commitTable(next)
      if (suspenseTimer.current) window.clearTimeout(suspenseTimer.current)
      suspenseTimer.current = window.setTimeout(() => {
        suspenseTimer.current = null
        const adv = advancePlay(
          tableRef.current,
          next.message === 'Bust !' || next.message === 'Double bust'
            ? 'Bust !'
            : next.message.startsWith('Double')
              ? 'Double'
              : '21 !',
        )
        commitTable(adv)
        if (adv.phase === 'dealer') beginDealerSequence(400)
      }, SUSPENSE_MS)
      return
    }

    commitTable(next)
    if (next.phase === 'dealer') beginDealerSequence()
  }

  useEffect(
    () => () => {
      if (suspenseTimer.current) window.clearTimeout(suspenseTimer.current)
      dealerGen.current += 1
    },
    [],
  )

  // Split / double : vérifient aussi les GAG$ disponibles (le moteur ignore les soldes).
  function applyWithFunds(action: (t: BJ) => BJ) {
    const t = tableRef.current
    const seat = t.seats[t.activeSeat]
    const hand = activeHandOf(t)
    const coins = players.find((p) => p.id === seat?.playerId)?.coins ?? 0
    const spent = seat ? seat.hands.reduce((sum, h) => sum + h.bet, 0) : 0
    if (!hand || coins < spent + hand.bet) return
    applyAction(action)
  }

  function changeBet(playerId: string, value: number) {
    const next = { ...betDraft, [playerId]: value }
    setBetDraft(next)
    if (online) publish(tableRef.current, next, false)
  }

  // Le raccourci clavier doit toujours voir l'état courant (en ligne comme hors ligne)
  const actionRef = useRef(applyAction)
  actionRef.current = applyAction
  const fundsRef = useRef(applyWithFunds)
  fundsRef.current = applyWithFunds

  useEffect(() => {
    if (table.phase === 'settled') setBetStep(-1)
    if (table.phase === 'betting') setBetStep(0)
  }, [table.phase])

  // Célébration BJ naturel après révélation des cartes, puis advance
  useEffect(() => {
    if (table.phase !== 'playing') return
    const seat = table.seats[table.activeSeat]
    const hand = seat?.hands[seat.activeHand]
    if (!seat || !hand || !isNaturalBlackjack(hand)) return
    const key = `${table.activeSeat}:${seat.activeHand}:${hand.cards.map((c) => c.rank + c.suit).join('')}`
    if (bjCelebrated.current === key) return
    bjCelebrated.current = key
    const name = players.find((p) => p.id === seat.playerId)?.name ?? 'Joueur'
    const bet = hand.bet
    // Laisse le vol + flip se terminer avant l’overlay
    const revealDelay = 1100
    const showT = window.setTimeout(() => {
      setBjFanfare({ playerName: name, bet })
      playWin()
    }, revealDelay)
    const advT = window.setTimeout(() => {
      setBjFanfare(null)
      const adv = advancePlay(tableRef.current, 'BLACKJACK !')
      tableRef.current = adv
      setTable(adv)
      publish(adv, betDraft, true)
      if (adv.phase === 'dealer') beginDealerSequence()
    }, revealDelay + BJ_FANFARE_MS)
    return () => {
      window.clearTimeout(showT)
      window.clearTimeout(advT)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table.phase, table.activeSeat, table.seats, table.message, players])

  useEffect(() => {
    if (table.phase !== 'settled' || table.results.length === 0) return
    const key = table.results.map((r) => `${r.playerId}:${r.handIndex}:${r.delta}:${r.outcome}`).join('|')
    if (settledKey.current === key) return
    settledKey.current = key
    let natural = false
    const tv = isTvMode()
    const bjWins = table.results.filter((r) => r.outcome === 'blackjack')
    const bjIds = new Set(bjWins.map((r) => r.playerId))
    const totals = new Map<string, { delta: number; skipSipBank: boolean }>()
    const drinks = new Map<string, number>()

    for (const r of table.results) {
      if (r.outcome === 'blackjack') {
        natural = true
        if (!tv) grantSipBank(r.playerId, 2, 'Blackjack naturel — gorgées à offrir')
      }
      const t = totals.get(r.playerId) ?? { delta: 0, skipSipBank: false }
      t.delta += r.delta
      if (r.outcome === 'blackjack' && tv) t.skipSipBank = true
      totals.set(r.playerId, t)
      if (r.delta > 0) playWin()
    }

    // TV : tournée générale — chaque non-BJ boit la mise de chaque BJ
    if (tv && bjWins.length > 0) {
      for (const bj of bjWins) {
        const mise = bj.bet > 0 ? bj.bet : Math.max(1, Math.round(bj.delta / 1.5))
        const winnerName = players.find((p) => p.id === bj.playerId)?.name ?? 'Joueur'
        for (const p of players) {
          if (bjIds.has(p.id)) continue
          drinks.set(p.id, (drinks.get(p.id) ?? 0) + mise)
          applyChipDelta(
            p.id,
            -mise,
            `Tournée générale — BJ de ${winnerName} (${gorgeLabel(mise)})`,
            true,
            true,
          )
        }
      }
    }

    for (const [playerId, t] of totals) {
      if (t.delta === 0) continue
      if (tv) {
        if (t.delta < 0) {
          drinks.set(playerId, (drinks.get(playerId) ?? 0) + Math.abs(t.delta))
          applyChipDelta(
            playerId,
            t.delta,
            `Perdu — bois ${gorgeLabel(Math.abs(t.delta))} !`,
            true,
            true,
          )
        } else {
          applyChipDelta(playerId, t.delta, 'Gain blackjack', false, true)
          if (!t.skipSipBank) grantSipBank(playerId, t.delta, 'Gains à distribuer en pénalité')
        }
      } else {
        applyChipDelta(playerId, t.delta, t.delta < 0 ? 'Blackjack perdu' : 'Blackjack gagné')
      }
    }

    if (tv) {
      const lines = players.map((p) => ({
        playerId: p.id,
        name: p.name,
        sips: drinks.get(p.id) ?? 0,
      }))
      setDrinkRecap(lines)
    } else {
      setDrinkRecap(null)
    }
    resolveSideBets((b) => b.offerId === 'bet-blackjack', natural)
  }, [table, applyChipDelta, grantSipBank, resolveSideBets, players])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const key = e.key.toLowerCase()
      if (key === 'h') actionRef.current(playerHit)
      if (key === 'r') actionRef.current(playerStand)
      if (key === 'd') fundsRef.current(playerDouble)
      if (key === 's') {
        const t = tableRef.current
        if (canSplit(t)) fundsRef.current(playerSplit)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const shoeLow = remaining < SHOE_RESHUFFLE_AT
  const tv = isTvMode()
  const chipPick = tv ? GORGE_CHIPS : CHIP_PICK_DEFAULT
  const unit = tv ? 'gorgées' : 'GAG$'

  const seatCount = table.seats.length
  const phaseLabel =
    table.phase === 'betting' || (table.phase === 'settled' && betStep >= 0)
      ? bettor
        ? `Mise · ${bettor.name}`
        : allBetsLocked
          ? 'Prêt à distribuer'
          : 'Mises'
      : table.phase === 'playing'
        ? activePlayer
          ? `Tour · ${activePlayer.name}`
          : 'Les cartes sont tombées'
        : table.phase === 'dealer'
          ? 'Le croupier joue'
          : 'Manche terminée'

  // ---------------- Téléphones (manettes) ----------------
  const phoneViews: Record<string, PhoneView> = {}
  const dealerUp = table.dealer[0]
  for (const p of players) {
    const seat = table.seats.find((s) => s.playerId === p.id)
    const cards = seat?.hands.flatMap((h) => h.cards) ?? []
    const totals = seat?.hands.filter((h) => h.cards.length).map((h) => handValue(h.cards).total) ?? []
    const info: string[] = []
    if (dealerUp && table.phase !== 'betting') {
      info.push(
        table.phase === 'dealer' || table.phase === 'settled'
          ? `Croupier : ${table.dealer.map((c) => c.rank + c.suit).join(' ')} (${handValue(table.dealer).total})`
          : `Croupier : ${dealerUp.rank}${dealerUp.suit} + ?`,
      )
    }
    const base = {
      cards: cards.length ? cards : undefined,
      cardsLabel: totals.length ? `Ta main : ${totals.join(' / ')}` : undefined,
    }
    let view: PhoneView
    if (bettingOpen && betStep >= 0) {
      const mine = betDraft[p.id] ?? 0
      if (bettor?.id === p.id) {
        const chips: PhoneButton[] = chipPick.map((v) => ({
          id: `chip:${v}`,
          label: `+${v}`,
          tone: 'chip',
          disabled: mine + v > p.coins,
        }))
        view = {
          title: 'À toi de miser',
          status: `Mise : ${gorgeLabel(mine)}`,
          yourTurn: true,
          buttons: [
            ...chips,
            { id: 'clear', label: 'Effacer', disabled: mine === 0 },
            { id: 'confirm', label: mine > 0 ? `Valider ${gorgeLabel(mine)}` : 'Passer la manche', tone: 'primary' },
          ],
        }
      } else {
        view = {
          title: allBetsLocked ? 'Mises bouclées' : 'Mises en cours',
          status: allBetsLocked
            ? mine > 0
              ? `Tu joues ${gorgeLabel(mine)}.`
              : 'Tu passes cette manche.'
            : bettor
              ? `${bettor.name} mise…`
              : undefined,
          buttons: allBetsLocked ? [{ id: 'deal', label: 'Distribuer les cartes', tone: 'primary' }] : [],
        }
      }
    } else if (table.phase === 'playing') {
      const mineActive = activeSeat?.playerId === p.id
      view = mineActive
        ? {
            title: 'À toi de jouer',
            status: activeHand ? `Main en cours : ${handValue(activeHand.cards).total}` : undefined,
            yourTurn: true,
            ...base,
            info,
            buttons: [
              { id: 'hit', label: 'Tirer', tone: 'primary' },
              { id: 'stand', label: 'Rester' },
              { id: 'double', label: 'Doubler', disabled: !doubleOk },
              ...(canSplit(table) ? [{ id: 'split', label: 'Séparer', disabled: !splitOk }] : []),
            ],
          }
        : {
            title: activePlayer ? `Tour de ${activePlayer.name}` : 'Les cartes sont tombées',
            ...base,
            info,
            buttons: [],
          }
    } else if (table.phase === 'dealer') {
      view = { title: 'Le croupier joue', ...base, info, buttons: [] }
    } else {
      const mineResults = table.results.filter((r) => r.playerId === p.id)
      const recap = drinkRecap?.find((l) => l.playerId === p.id)
      for (const r of mineResults) {
        const d = r.delta > 0 ? `+${r.delta}` : String(r.delta)
        info.push(`Main ${r.handIndex + 1} : ${OUTCOME_FR[r.outcome]} (${d})`)
      }
      view = {
        title: 'Manche terminée',
        status: recap && recap.sips > 0 ? `Bois ${gorgeLabel(recap.sips)} !` : mineResults.length ? 'Tu ne bois pas cette fois.' : undefined,
        ...base,
        info,
        buttons: awaitNewRound ? [{ id: 'next', label: 'Nouvelle manche', tone: 'primary' }] : [],
      }
    }
    phoneViews[p.id] = view
  }

  usePhoneViews('blackjack', phoneViews, (pid, a) => {
    if (a.startsWith('chip:')) {
      const v = Number(a.slice(5))
      if (bettor?.id === pid && (chipPick as readonly number[]).includes(v)) addChip(v)
      return
    }
    if (a === 'clear' && bettor?.id === pid) return clearBet()
    if (a === 'confirm' && bettor?.id === pid) return confirmBet()
    if (a === 'deal' && allBetsLocked) return startRound()
    if (a === 'next' && awaitNewRound) return restartBetting()
    const cur = tableRef.current
    if (cur.phase !== 'playing' || cur.seats[cur.activeSeat]?.playerId !== pid) return
    if (a === 'hit') applyAction(playerHit)
    else if (a === 'stand') applyAction(playerStand)
    else if (a === 'double') applyWithFunds(playerDouble)
    else if (a === 'split' && canSplit(cur)) applyWithFunds(playerSplit)
  })

  // Croupier d'abord (0,1), joueur juste après — cadence fast côté joueur
  const firstDealtSeat = table.seats.findIndex((s) => s.hands.some((h) => h.cards.length > 0))
  const dealIdxPlayer = (seatIndex: number, handIndex: number, cardIndex: number) => {
    // Hits (3e+ carte) : pas de long décalage
    if (cardIndex >= 2) return 0
    const order = firstDealtSeat < 0 ? seatIndex : seatIndex - firstDealtSeat
    return 2 + Math.max(0, order) * 3 + handIndex * 2 + cardIndex
  }
  const dealIdxDealer = (cardIndex: number) => (cardIndex < 2 ? cardIndex : 0)

  return (
    <div className={`${styles.wrap} ${bjStyles.immersiveWrap}`}>
      {bjFanfare && (
        <BlackjackFanfare
          playerName={bjFanfare.playerName}
          bet={bjFanfare.bet}
          tv={isTvMode()}
        />
      )}
      {!leaveConfirm && (
        <button
          type="button"
          className={bjStyles.srBack}
          data-tv-back
          aria-label="Retour salon"
          onClick={() => {
            if (isTvMode()) setLeaveConfirm(true)
            else setScreen('online')
          }}
        />
      )}

      {leaveConfirm && (
        <div className={bjStyles.leaveModal} role="alertdialog" aria-labelledby="leave-title">
          <p id="leave-title" className={bjStyles.leaveTitle}>
            Retourner au salon TV ?
          </p>
          <p className={bjStyles.leaveLead}>La manche en cours sera abandonnée.</p>
          <div className={bjStyles.leaveActions}>
            <button
              type="button"
              data-tv-back
              autoFocus
              onClick={() => setLeaveConfirm(false)}
            >
              Non, rester
            </button>
            <button type="button" className={bjStyles.deal} onClick={() => setScreen('tv-party')}>
              Oui, quitter
            </button>
          </div>
        </div>
      )}

      {!isTvMode() && (
        <>
          <div className={styles.top}>
            <button type="button" className={styles.link} onClick={() => setScreen('online')}>
              ← Salon
            </button>
            <p className={styles.hint}>
              Mises et gains en GAG$ · sabot de {SHOE_DECKS} jeux · split jusqu’à {MAX_HANDS} mains
            </p>
          </div>
          <PlayerRail />
          {table.phase === 'playing' && <TurnBanner name={activePlayer?.name} />}
          {bettingOpen && bettor && (
            <TurnBanner name={bettor.name} hint="À toi de miser — jetons puis Valider" />
          )}
        </>
      )}

      <section className={bjStyles.table} aria-labelledby="blackjack-title">
        <header className={bjStyles.head}>
          <h1 id="blackjack-title" className={bjStyles.title}>
            BLACKJACK
          </h1>
          {!isTvMode() && (
            <p className={bjStyles.subtitle}>Table à sabot de 6 jeux · split · double · gorgées à offrir</p>
          )}
        </header>
        <SipGiftBar />

        <div className={bjStyles.oval}>
          <div className={bjStyles.ovalInner}>
            {!isTvMode() && (
              <div className={bjStyles.arcText} aria-hidden>
                <span>Blackjack paie 3 pour 2 · le croupier reste sur 17</span>
              </div>
            )}

            <div className={bjStyles.tableTop}>
              <div className={bjStyles.tableTopSide} aria-hidden />
              <div className={`${styles.handBlock} ${bjStyles.dealerArea}`}>
                <h2 className={bjStyles.dealerTitle}>
                  Croupier{' '}
                  {table.phase !== 'betting' &&
                  table.phase !== 'playing' &&
                  holeRevealed ? (
                    <HandTotal
                      cards={table.dealer}
                      lastDealIndex={0}
                      pace={table.dealer.length > 2 ? 'slow' : 'normal'}
                    />
                  ) : null}
                </h2>
                <div className={`${styles.cards} ${bjStyles.dealerCards}`}>
                  {table.dealer.map((c, i) => {
                    const holeHidden =
                      i === 1 &&
                      (table.phase === 'playing' || (table.phase === 'dealer' && !holeRevealed))
                    // Ne pas ré-animer l’upcard ; seules les nouvelles cartes sont lentes
                    const dealerPace = i >= 2 ? 'slow' : 'normal'
                    return (
                      <DealtCard
                        key={`d-${i}-${c.rank}${c.suit}`}
                        card={c}
                        hidden={holeHidden}
                        skin={tableSkin}
                        dealIndex={dealIdxDealer(i)}
                        pace={dealerPace}
                        shoeRef={shoeRef}
                      />
                    )
                  })}
                  {table.dealer.length === 0 && <span className={bjStyles.emptySlot}>—</span>}
                </div>
              </div>

              <div className={bjStyles.shoeWrap}>
                <div
                  ref={shoeRef}
                  className={`${bjStyles.shoe} ${shoeLow ? bjStyles.shoeLow : ''}`}
                  role="img"
                  aria-label={`Sabot : ${remaining} cartes restantes`}
                >
                  <div key={remaining} className={bjStyles.shoeStack}>
                    <span className={bjStyles.shoeCard} />
                    <span className={bjStyles.shoeCard} />
                    <span className={bjStyles.shoeCard}>
                      <span className={bjStyles.shoeMono}>GAG</span>
                    </span>
                  </div>
                  <span className={bjStyles.shoeCount}>{remaining} cartes</span>
                </div>
              </div>
            </div>

            <p className={bjStyles.message}>
              <span className={bjStyles.phase}>{phaseLabel}</span>
              {table.message}
            </p>

            <div className={bjStyles.seats} style={{ '--seat-count': seatCount } as CSSProperties}>
              {table.seats.map((seat, seatIndex) => {
                const p = players.find((x) => x.id === seat.playerId)
                const skin = p?.activeSkin ?? 'felt-classic'
                const playActive = seatIndex === table.activeSeat && table.phase === 'playing'
                const betActive =
                  bettingOpen && bettor?.id === seat.playerId && betStep < players.length
                const seatActive = playActive || betActive
                const draftBet = betDraft[seat.playerId] ?? 0
                const liveBet = seat.hands.reduce((sum, h) => sum + h.bet, 0) || seat.bet
                const feltBet =
                  table.phase === 'playing' || table.phase === 'dealer' || awaitNewRound
                    ? liveBet
                    : draftBet
                // Comme au casino : mise sur table déduite du compteur perso (sauf après règlement)
                const onTable =
                  table.phase === 'settled' || awaitNewRound
                    ? 0
                    : bettingOpen
                      ? draftBet
                      : liveBet
                const displayCoins = Math.max(0, (p?.coins ?? 0) - onTable)
                // Position sur l'arc : t ∈ [-1, 1], le centre est le plus bas
                const t = seatCount > 1 ? (seatIndex / (seatCount - 1)) * 2 - 1 : 0
                const seatStyle = {
                  '--seat-y': `${Math.round((1 - t * t) * 30)}px`,
                  '--seat-rot': `${(t * 3.5).toFixed(2)}deg`,
                } as CSSProperties
                return (
                  <div
                    key={seat.playerId}
                    className={`${bjStyles.seat} ${seatActive ? bjStyles.seatActive : ''}`}
                    style={seatStyle}
                  >
                    <div
                      className={`${bjStyles.hands} ${seat.hands.length >= 2 ? bjStyles.handsSplit : ''}`}
                    >
                      {seat.hands.map((hand, handIndex) => {
                        const current = playActive && handIndex === seat.activeHand
                        const waitingCards =
                          table.phase === 'playing' && hand.cards.length === 0 && seat.bet > 0
                        const lastIdx = dealIdxPlayer(
                          seatIndex,
                          handIndex,
                          Math.max(0, hand.cards.length - 1),
                        )
                        return (
                          <div
                            key={handIndex}
                            className={`${bjStyles.hand} ${current && seat.hands.length > 1 ? bjStyles.handActive : ''}`}
                          >
                            {seat.hands.length > 1 && hand.cards.length > 0 && (
                              <span className={bjStyles.handLabel}>
                                {handIndex + 1}/{seat.hands.length}
                              </span>
                            )}
                            {waitingCards ? (
                              <p className={bjStyles.waiting}>En attente de tour</p>
                            ) : (
                              <div
                                className={`${styles.cards} ${bjStyles.playerCards} ${bjStyles.cardsCascade}`}
                              >
                                {hand.cards.map((c, i) => (
                                  <DealtCard
                                    key={`${seat.playerId}-${handIndex}-${i}-${c.rank}${c.suit}`}
                                    card={c}
                                    small
                                    skin={skin}
                                    dealIndex={dealIdxPlayer(seatIndex, handIndex, i)}
                                    pace="fast"
                                    shoeRef={shoeRef}
                                  />
                                ))}
                              </div>
                            )}
                            {hand.cards.length > 0 && !bettingOpen && (
                              <div className={bjStyles.handMeta}>
                                <HandTotal
                                  cards={hand.cards}
                                  busted={hand.busted}
                                  lastDealIndex={lastIdx}
                                  pace="fast"
                                />
                                {hand.doubled && <span className={bjStyles.tag}>Doublée</span>}
                                {hand.splitAces && <span className={bjStyles.tag}>As splittés</span>}
                              </div>
                            )}
                          </div>
                        )
                      })}
                      <div
                        className={`${bjStyles.betSpot} ${betActive ? bjStyles.betSpotLive : ''}`}
                      >
                        {feltBet > 0 ? (
                          <ChipStack
                            amount={feltBet}
                            playerName={p?.name ?? 'Joueur'}
                            playerInitial={(p?.name ?? '?').slice(0, 1).toUpperCase()}
                            skin={p?.chipSkin ?? 'classic'}
                            size="sm"
                            unit={unit}
                          />
                        ) : (
                          <span className={bjStyles.betEmpty}>
                            {betActive ? 'Pose' : 'Mise'}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className={bjStyles.nameplate}>
                      <strong>{p?.name}</strong>
                      <span className={bjStyles.coins}>
                        {displayCoins} {unit}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {bettingOpen ? (
          <div className={bjStyles.console} data-tv-dock={isTvMode() ? '' : undefined}>
            {awaitNewRound && (
              <button type="button" className={bjStyles.deal} onClick={restartBetting}>
                Nouvelle manche — mises
              </button>
            )}

            {bettor && (
              <>
                <p className={bjStyles.turn}>
                  Mise de <strong>{bettor.name}</strong>
                  {' · '}
                  {bettorBet} {unit}
                  {' · '}
                  joueur {betStep + 1}/{players.length}
                </p>
                <div className={bjStyles.chipTray} role="group" aria-label={tv ? 'Gorgées' : 'Jetons'}>
                  {chipPick.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={bjStyles.chipBtn}
                      disabled={!canAct(bettor.id) || bettorBet + v > bettor.coins}
                      onClick={() => addChip(v)}
                      title={tv ? `+ ${gorgeLabel(v)}` : `Ajouter ${v}`}
                    >
                      <CasinoChip value={v} skin={bettor.chipSkin ?? 'classic'} size="lg" />
                    </button>
                  ))}
                </div>
                <div className={bjStyles.actions}>
                  <button type="button" disabled={!canAct(bettor.id) || bettorBet === 0} onClick={clearBet}>
                    Effacer
                  </button>
                  <button type="button" disabled={betStep === 0} onClick={backBet}>
                    Joueur précédent
                  </button>
                  <button
                    type="button"
                    className={bjStyles.deal}
                    disabled={!canAct(bettor.id)}
                    onClick={confirmBet}
                  >
                    Valider · {bettor.name}
                  </button>
                </div>
              </>
            )}

            {allBetsLocked && (
              <>
                <p className={bjStyles.turn}>Toutes les mises sont posées sur le tapis</p>
                <div className={bjStyles.actions}>
                  <button type="button" onClick={() => setBetStep(Math.max(0, players.length - 1))}>
                    Modifier
                  </button>
                  <button
                    type="button"
                    className={bjStyles.deal}
                    onClick={startRound}
                    disabled={(online && !isHost) || !Object.values(betDraft).some((v) => v > 0)}
                  >
                    Distribuer
                  </button>
                </div>
                {online && !isHost && (
                  <p className={bjStyles.consoleHint}>Seul l’hôte distribue les cartes.</p>
                )}
              </>
            )}

            {!isTvMode() && (
              <p className={bjStyles.rulesHint}>
                Sabot de {SHOE_DECKS} jeux, remélangé sous {SHOE_RESHUFFLE_AT} cartes
                {table.reshuffled ? ' (remélangé cette manche)' : ''}. Un joueur mise, puis le
                suivant. Au jeu : un joueur à la fois jusqu’à Rester.
              </p>
            )}
          </div>
        ) : table.phase === 'playing' ? (
          <div className={bjStyles.console}>
            <p className={bjStyles.turn}>
              Tour de <strong>{activePlayer?.name}</strong>
              {activeSeat && activeSeat.hands.length > 1
                ? ` — main ${activeSeat.activeHand + 1}/${activeSeat.hands.length}`
                : ''}
            </p>
            {online && !canAct(activePlayer?.id) && (
              <p className={bjStyles.consoleHint}>En attente de {activePlayer?.name ?? 'ce joueur'}…</p>
            )}
            <div className={bjStyles.actions}>
              <button
                type="button"
                disabled={!canAct(activePlayer?.id)}
                onClick={() => applyAction(playerHit)}
              >
                Tirer (H)
              </button>
              <button
                type="button"
                disabled={!canAct(activePlayer?.id)}
                onClick={() => applyAction(playerStand)}
              >
                Rester (R)
              </button>
              <button
                type="button"
                disabled={!canAct(activePlayer?.id) || !doubleOk}
                onClick={() => applyWithFunds(playerDouble)}
              >
                Doubler (D)
              </button>
              <button
                type="button"
                disabled={!canAct(activePlayer?.id) || !splitOk}
                onClick={() => applyWithFunds(playerSplit)}
                title={`Séparer une paire en deux mains (max ${MAX_HANDS})`}
              >
                Split (S) · max {MAX_HANDS}
              </button>
            </div>
            {splitHint && <p className={bjStyles.disabledHint}>{splitHint}</p>}
            {!isTvMode() && (
              <p className={bjStyles.rulesHint}>
                Split : 2 cartes de même rang (ou deux valant 10). Chaque main reprend une mise égale ;
                double autorisé après split (sauf As). As splittés : une carte par main.
              </p>
            )}
          </div>
        ) : null}

        {table.phase === 'settled' && table.results.length > 0 && (
          <div className={bjStyles.recap}>
            {tv && drinkRecap && (
              <div className={bjStyles.drinkRecap} role="status" aria-live="polite">
                <h2 className={bjStyles.drinkTitle}>À boire — fin de manche</h2>
                <ul className={bjStyles.drinkList}>
                  {drinkRecap.map((line) => (
                    <li
                      key={line.playerId}
                      data-sips={line.sips > 0 ? 'yes' : 'no'}
                    >
                      <strong>{line.name}</strong>
                      <span>
                        {line.sips > 0 ? gorgeLabel(line.sips) : 'Rien à boire'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ul className={bjStyles.results}>
              {table.results.map((r) => {
                const p = players.find((x) => x.id === r.playerId)
                const multi =
                  (table.seats.find((s) => s.playerId === r.playerId)?.hands.length ?? 1) > 1
                return (
                  <li key={`${r.playerId}-${r.handIndex}`} data-outcome={r.outcome}>
                    {p?.name}
                    {multi ? ` (main ${r.handIndex + 1})` : ''}: {OUTCOME_FR[r.outcome]} (
                    {r.delta >= 0 ? '+' : ''}
                    {r.delta} {unit})
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  )
}
