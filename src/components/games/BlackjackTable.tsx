import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  activeHandOf,
  canDouble,
  canSplit,
  createTable,
  dealInitial,
  handValue,
  MAX_HANDS,
  placeBets,
  playerDouble,
  playerHit,
  playerSplit,
  playerStand,
  resolveDealer,
  SHOE_DECKS,
  SHOE_RESHUFFLE_AT,
  shoeCount,
  type BlackjackResult,
  type BlackjackTable as BJ,
} from '../../games/blackjack'
import { isTvMode } from '../../lib/tvMode'
import { usePartyStore } from '../../store/partyStore'
import { PlayerRail } from '../PlayerRail'
import { SipGiftBar } from '../SipGiftBar'
import { TurnBanner } from '../TurnBanner'
import { ChipStack } from '../CasinoChip'
import { playDeal, playWin } from '../../lib/sound'
import { useMatchSync } from '../../lib/useMatchSync'
import { blackjackMatchPhase, parseBlackjackSync } from '../../lib/matchSync'
import { DealtCard } from './DealtCard'
import styles from './TableShared.module.css'
import bjStyles from './BlackjackTable.module.css'

const TV_BET_PRESETS = [0, 10, 25, 50, 100, 250] as const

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
    Object.fromEntries(players.map((p) => [p.id, 25])),
  )
  const settledKey = useRef<string | null>(null)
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
  const dealerScore = useMemo(() => handValue(table.dealer), [table.dealer])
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

  useEffect(() => {
    if (table.phase === 'playing' && activePlayer) setTurnPlayer(activePlayer.id)
    else setTurnPlayer(null)
    return () => setTurnPlayer(null)
  }, [table.phase, activePlayer?.id, setTurnPlayer])

  function startRound() {
    if (online && !isHost) return
    settledKey.current = null
    // Le sabot (6 jeux) est conservé d'une manche à l'autre ; remélangé sous le seuil de coupe.
    let next = createTable(
      players.map((p) => p.id),
      Math.random,
      tableRef.current.deck,
    )
    next = placeBets(next, betDraft)
    next = dealInitial(next)
    if (next.phase === 'dealer') next = resolveDealer(next) // tout le monde a un 21 naturel
    playDeal()
    tableRef.current = next
    setTable(next)
    publish(next, betDraft, true)
  }

  function applyAction(action: (t: BJ) => BJ) {
    const current = tableRef.current
    if (current.phase !== 'playing') return
    if (!canAct(current.seats[current.activeSeat]?.playerId)) return
    let next = action(current)
    if (next.phase === 'dealer') next = resolveDealer(next)
    if (next === current) return
    tableRef.current = next
    setTable(next)
    publish(next, betDraft, true)
  }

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
    if (table.phase !== 'settled' || table.results.length === 0) return
    const key = table.results.map((r) => `${r.playerId}:${r.handIndex}:${r.delta}:${r.outcome}`).join('|')
    if (settledKey.current === key) return
    settledKey.current = key
    let natural = false
    // Une entrée par main ; les GAG$ sont cumulés par joueur.
    const totals = new Map<string, { delta: number; lost: boolean }>()
    for (const r of table.results) {
      if (r.outcome === 'blackjack') {
        natural = true
        // Blackjack naturel → gorgées à distribuer aux autres
        grantSipBank(r.playerId, 2, 'Blackjack naturel — gorgées à offrir')
      }
      const t = totals.get(r.playerId) ?? { delta: 0, lost: false }
      t.delta += r.delta
      t.lost = t.lost || r.outcome === 'lose'
      totals.set(r.playerId, t)
      if (r.delta > 0) playWin()
    }
    for (const [playerId, t] of totals) {
      if (t.delta === 0) continue
      applyChipDelta(playerId, t.delta, t.delta < 0 ? 'Blackjack perdu' : 'Blackjack gagné')
    }
    resolveSideBets((b) => b.offerId === 'bet-blackjack', natural)
  }, [table, applyChipDelta, grantSipBank, resolveSideBets])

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

  const seatCount = table.seats.length
  const phaseLabel =
    table.phase === 'betting'
      ? 'Mises ouvertes'
      : table.phase === 'playing'
        ? 'Les cartes sont tombées'
        : table.phase === 'dealer'
          ? 'Le croupier joue'
          : 'Manche terminée'

  // Ordre online : P1, P2… Dealer↑, P1, P2… Dealer↓, puis hits.
  const dealtSeats = table.seats
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.bet > 0 || s.hands.some((h) => h.cards.length > 0))
  const nDealt = Math.max(1, dealtSeats.length)
  const seatPos = (seatIndex: number) => {
    const p = dealtSeats.findIndex(({ i }) => i === seatIndex)
    return p >= 0 ? p : 0
  }
  const dealIdxPlayer = (seatIndex: number, handIndex: number, cardIndex: number) => {
    const pos = seatPos(seatIndex)
    if (handIndex === 0 && cardIndex < 2) {
      return cardIndex === 0 ? pos : nDealt + 1 + pos
    }
    return 2 * nDealt + 2 + seatIndex * 8 + handIndex * 4 + cardIndex
  }
  const dealIdxDealer = (cardIndex: number) => {
    if (cardIndex === 0) return nDealt
    if (cardIndex === 1) return 2 * nDealt + 1
    return 2 * nDealt + 2 + cardIndex
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.top}>
        <button
          type="button"
          className={styles.link}
          data-tv-back
          onClick={() => setScreen(isTvMode() ? 'tv-party' : 'online')}
        >
          ← Salon
        </button>
        {!isTvMode() && (
          <p className={styles.hint}>
            Mises et gains en GAG$ · sabot de {SHOE_DECKS} jeux · split jusqu’à {MAX_HANDS} mains
          </p>
        )}
      </div>
      {!isTvMode() && <PlayerRail />}
      {table.phase === 'playing' && <TurnBanner name={activePlayer?.name} />}

      <section className={bjStyles.table} aria-labelledby="blackjack-title">
        <header className={bjStyles.head}>
          <h1 id="blackjack-title" className={bjStyles.title}>
            BLACKJACK
          </h1>
          {!isTvMode() && (
            <p className={bjStyles.subtitle}>Table à sabot de 6 jeux · split · double · gorgées à offrir</p>
          )}
        </header>
        {!isTvMode() && <SipGiftBar />}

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
                  {table.phase !== 'betting' && table.phase !== 'playing' ? (
                    <span className={bjStyles.score}>{dealerScore.total}</span>
                  ) : null}
                </h2>
                <div className={`${styles.cards} ${bjStyles.dealerCards}`}>
                  {table.dealer.map((c, i) => (
                    <DealtCard
                      key={`d-${i}-${c.rank}${c.suit}`}
                      card={c}
                      hidden={table.phase === 'playing' && i === 1}
                      skin={tableSkin}
                      dealIndex={dealIdxDealer(i)}
                      shoeRef={shoeRef}
                    />
                  ))}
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
                const seatActive = seatIndex === table.activeSeat && table.phase === 'playing'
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
                    <div className={bjStyles.hands}>
                      {seat.hands.map((hand, handIndex) => {
                        const hv = handValue(hand.cards)
                        const current = seatActive && handIndex === seat.activeHand
                        return (
                          <div
                            key={handIndex}
                            className={`${bjStyles.hand} ${current && seat.hands.length > 1 ? bjStyles.handActive : ''}`}
                          >
                            {seat.hands.length > 1 && (
                              <span className={bjStyles.handLabel}>
                                Main {handIndex + 1}/{seat.hands.length}
                              </span>
                            )}
                            <div className={`${styles.cards} ${bjStyles.playerCards}`}>
                              {hand.cards.map((c, i) => (
                                <DealtCard
                                  key={`${seat.playerId}-${handIndex}-${i}-${c.rank}${c.suit}`}
                                  card={c}
                                  small
                                  skin={skin}
                                  dealIndex={dealIdxPlayer(seatIndex, handIndex, i)}
                                  shoeRef={shoeRef}
                                />
                              ))}
                            </div>
                            {hand.cards.length > 0 && (
                              <div className={bjStyles.handMeta}>
                                <span className={hand.busted ? bjStyles.bust : bjStyles.total}>
                                  {hv.total}
                                  {hand.busted ? ' BUST' : ''}
                                </span>
                                {hand.doubled && <span className={bjStyles.tag}>Doublée</span>}
                                {hand.splitAces && <span className={bjStyles.tag}>As splittés</span>}
                              </div>
                            )}
                            {hand.bet > 0 && (
                              <div className={bjStyles.betSpot}>
                                <ChipStack
                                  amount={hand.bet}
                                  playerName={p?.name ?? 'Joueur'}
                                  playerInitial={(p?.name ?? '?').slice(0, 1).toUpperCase()}
                                  skin={p?.chipSkin ?? 'classic'}
                                  size="sm"
                                />
                              </div>
                            )}
                          </div>
                        )
                      })}
                      {seat.hands.length === 0 && (
                        <div className={bjStyles.betSpot}>
                          {seat.bet > 0 ? (
                            <ChipStack
                              amount={seat.bet}
                              playerName={p?.name ?? 'Joueur'}
                              playerInitial={(p?.name ?? '?').slice(0, 1).toUpperCase()}
                              skin={p?.chipSkin ?? 'classic'}
                              size="sm"
                            />
                          ) : (
                            <span className={bjStyles.betEmpty}>Mise</span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className={bjStyles.nameplate}>
                      <strong>{p?.name}</strong>
                      <span className={bjStyles.coins}>{p?.coins ?? 0} GAG$</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {table.phase === 'betting' || table.phase === 'settled' ? (
          <div className={bjStyles.console}>
            <div className={bjStyles.bets} data-tv-dock={isTvMode() ? '' : undefined}>
              {players.map((p) => (
                <div key={p.id} className={bjStyles.betLabel}>
                  <span>
                    Mise {p.name}
                    {isTvMode() ? ` · ${betDraft[p.id] ?? 0} GAG$` : ''}
                  </span>
                  {isTvMode() ? (
                    <div className={bjStyles.betPresets} role="group" aria-label={`Mise de ${p.name}`}>
                      {TV_BET_PRESETS.filter((v) => v === 0 || v <= p.coins).map((v) => (
                        <button
                          key={v}
                          type="button"
                          className={
                            (betDraft[p.id] ?? 0) === v ? bjStyles.betPresetOn : bjStyles.betPreset
                          }
                          disabled={!canAct(p.id)}
                          onClick={() => changeBet(p.id, v)}
                        >
                          {v === 0 ? '0' : v}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <input
                      type="number"
                      min={0}
                      max={p.coins}
                      step={5}
                      value={betDraft[p.id] ?? 0}
                      disabled={!canAct(p.id)}
                      onChange={(e) => changeBet(p.id, Number(e.target.value))}
                    />
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              className={bjStyles.deal}
              onClick={startRound}
              disabled={online && !isHost}
            >
              Distribuer
            </button>
            {online && !isHost && <p className={bjStyles.consoleHint}>Seul l’hôte distribue les cartes.</p>}
            {!isTvMode() && (
              <p className={bjStyles.rulesHint}>
                Sabot de {SHOE_DECKS} jeux, remélangé sous {SHOE_RESHUFFLE_AT} cartes
                {table.reshuffled ? ' (remélangé cette manche)' : ''}. Split : paire (ou deux cartes
                valant 10), jusqu’à {MAX_HANDS} mains.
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
          <ul className={bjStyles.results}>
            {table.results.map((r) => {
              const p = players.find((x) => x.id === r.playerId)
              const multi = (table.seats.find((s) => s.playerId === r.playerId)?.hands.length ?? 1) > 1
              return (
                <li key={`${r.playerId}-${r.handIndex}`} data-outcome={r.outcome}>
                  {p?.name}
                  {multi ? ` (main ${r.handIndex + 1})` : ''}: {OUTCOME_FR[r.outcome]} (
                  {r.delta >= 0 ? '+' : ''}
                  {r.delta} GAG$)
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
