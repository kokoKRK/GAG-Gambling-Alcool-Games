import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createTable,
  dealInitial,
  handValue,
  placeBets,
  playerDouble,
  playerHit,
  playerStand,
  resolveDealer,
  type BlackjackTable as BJ,
} from '../../games/blackjack'
import { usePartyStore } from '../../store/partyStore'
import { CardView } from '../CardView'
import { PlayerRail } from '../PlayerRail'
import { SipGiftBar } from '../SipGiftBar'
import { TurnBanner } from '../TurnBanner'
import { ChipStack } from '../CasinoChip'
import { playDeal, playWin } from '../../lib/sound'
import { useMatchSync } from '../../lib/useMatchSync'
import { blackjackMatchPhase, parseBlackjackSync } from '../../lib/matchSync'
import styles from './TableShared.module.css'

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

  const activePlayer = players.find((p) => p.id === table.seats[table.activeSeat]?.playerId)
  const dealerScore = useMemo(() => handValue(table.dealer), [table.dealer])
  const tableSkin = activePlayer?.activeSkin ?? players[0]?.activeSkin ?? 'felt-classic'

  useEffect(() => {
    if (table.phase === 'playing' && activePlayer) setTurnPlayer(activePlayer.id)
    else setTurnPlayer(null)
    return () => setTurnPlayer(null)
  }, [table.phase, activePlayer?.id, setTurnPlayer])

  function startRound() {
    if (online && !isHost) return
    settledKey.current = null
    let next = createTable(players.map((p) => p.id))
    next = placeBets(next, betDraft)
    next = dealInitial(next)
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

  function changeBet(playerId: string, value: number) {
    const next = { ...betDraft, [playerId]: value }
    setBetDraft(next)
    if (online) publish(tableRef.current, next, false)
  }

  // Le raccourci clavier doit toujours voir l'état courant (en ligne comme hors ligne)
  const actionRef = useRef(applyAction)
  actionRef.current = applyAction

  useEffect(() => {
    if (table.phase !== 'settled' || table.results.length === 0) return
    const key = table.results.map((r) => `${r.playerId}:${r.delta}:${r.outcome}`).join('|')
    if (settledKey.current === key) return
    settledKey.current = key
    let natural = false
    for (const r of table.results) {
      if (r.outcome === 'blackjack') {
        natural = true
        // Blackjack naturel → gorgées à distribuer aux autres
        grantSipBank(r.playerId, 2, 'Blackjack naturel — gorgées à offrir')
      }
      if (r.delta !== 0) {
        applyChipDelta(
          r.playerId,
          r.delta,
          r.outcome === 'lose' ? 'Blackjack perdu' : `Blackjack ${r.outcome}`,
        )
      }
      if (r.delta > 0) playWin()
    }
    resolveSideBets((b) => b.offerId === 'bet-blackjack', natural)
  }, [table, applyChipDelta, grantSipBank, resolveSideBets])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const key = e.key.toLowerCase()
      if (key === 'h') actionRef.current(playerHit)
      if (key === 's') actionRef.current(playerStand)
      if (key === 'd') actionRef.current(playerDouble)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className={styles.wrap}>
      <div className={styles.top}>
        <button type="button" className={styles.link} onClick={() => setScreen('online')}>
          ← Salon
        </button>
        <h1>Blackjack</h1>
        <p className={styles.hint}>Mises et gains en GAG$</p>
      </div>
      <PlayerRail />
      <SipGiftBar />
      {table.phase === 'playing' && <TurnBanner name={activePlayer?.name} />}

      <div className={styles.felt}>
        <div className={styles.handBlock}>
          <h2>
            Croupier{' '}
            {table.phase !== 'betting' && table.phase !== 'playing' ? `(${dealerScore.total})` : ''}
          </h2>
          <div className={styles.cards}>
            {table.dealer.map((c, i) => (
              <CardView
                key={`d-${i}-${c.rank}${c.suit}`}
                card={c}
                hidden={table.phase === 'playing' && i === 1}
                skin={tableSkin}
                dealIndex={i}
              />
            ))}
          </div>
        </div>

        <p className={styles.message}>{table.message}</p>

        <div className={styles.seats}>
          {table.seats.map((seat) => {
            const p = players.find((x) => x.id === seat.playerId)
            const hv = handValue(seat.hand)
            const skin = p?.activeSkin ?? 'felt-classic'
            return (
              <div
                key={seat.playerId}
                className={`${styles.seat} ${table.seats[table.activeSeat]?.playerId === seat.playerId && table.phase === 'playing' ? styles.active : ''}`}
              >
                <strong>{p?.name}</strong>
                <div className={styles.cards}>
                  {seat.hand.map((c, i) => (
                    <CardView
                      key={`${seat.playerId}-${i}-${c.rank}${c.suit}`}
                      card={c}
                      small
                      skin={skin}
                      dealIndex={i}
                    />
                  ))}
                </div>
                {seat.hand.length > 0 && (
                  <span>
                    {hv.total}
                    {seat.busted ? ' BUST' : ''}
                  </span>
                )}
                {seat.bet > 0 && (
                  <ChipStack
                    amount={seat.bet}
                    playerName={p?.name ?? 'Joueur'}
                    playerInitial={(p?.name ?? '?').slice(0, 1).toUpperCase()}
                    skin={p?.chipSkin ?? 'classic'}
                    size="sm"
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {table.phase === 'betting' || table.phase === 'settled' ? (
        <div className={styles.panel}>
          {players.map((p) => (
            <label key={p.id} className={styles.betLabel}>
              Mise {p.name}
              <input
                type="number"
                min={0}
                max={p.coins}
                step={5}
                value={betDraft[p.id] ?? 0}
                disabled={!canAct(p.id)}
                onChange={(e) => changeBet(p.id, Number(e.target.value))}
              />
            </label>
          ))}
          <button
            type="button"
            className={styles.primary}
            onClick={startRound}
            disabled={online && !isHost}
          >
            Distribuer
          </button>
          {online && !isHost && <p className={styles.hint}>Seul l’hôte distribue les cartes.</p>}
        </div>
      ) : table.phase === 'playing' ? (
        <div className={styles.panel}>
          <p>
            Tour de <strong>{activePlayer?.name}</strong>
          </p>
          {online && !canAct(activePlayer?.id) && (
            <p className={styles.hint}>En attente de {activePlayer?.name ?? 'ce joueur'}…</p>
          )}
          <div className={styles.actions}>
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
              Rester (S)
            </button>
            <button
              type="button"
              disabled={!canAct(activePlayer?.id)}
              onClick={() => applyAction(playerDouble)}
            >
              Doubler (D)
            </button>
          </div>
        </div>
      ) : null}

      {table.phase === 'settled' && table.results.length > 0 && (
        <ul className={styles.results}>
          {table.results.map((r) => {
            const p = players.find((x) => x.id === r.playerId)
            return (
              <li key={r.playerId}>
                {p?.name}: {r.outcome} ({r.delta >= 0 ? '+' : ''}
                {r.delta} GAG$)
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
