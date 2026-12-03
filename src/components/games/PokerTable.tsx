import { useEffect, useMemo, useState } from 'react'
import {
  createPokerTable,
  evaluateHand,
  getAvailableActions,
  getPot,
  playerAction,
  settleHand,
  startHand,
  type PokerTable as PT,
} from '../../games/poker'
import { usePartyStore } from '../../store/partyStore'
import { CardView } from '../CardView'
import { PlayerRail } from '../PlayerRail'
import { TurnBanner } from '../TurnBanner'
import { playDeal } from '../../lib/sound'
import styles from './TableShared.module.css'

export function PokerTable() {
  const players = usePartyStore((s) => s.players)
  const applyChipDelta = usePartyStore((s) => s.applyChipDelta)
  const setActiveGame = usePartyStore((s) => s.setActiveGame)
  const chipsPerSip = usePartyStore((s) => s.chipsPerSip)
  const setTurnPlayer = usePartyStore((s) => s.setTurnPlayer)
  const resolveSideBets = usePartyStore((s) => s.resolveSideBets)

  const [table, setTable] = useState<PT | null>(null)
  const [raiseTo, setRaiseTo] = useState(40)
  const [startChips, setStartChips] = useState<Record<string, number>>({})
  const [revealed, setRevealed] = useState(false)

  const actingId =
    table && table.currentPlayerIndex >= 0
      ? table.players[table.currentPlayerIndex]?.id
      : undefined
  const acting = players.find((p) => p.id === actingId)
  const actions = table && actingId ? getAvailableActions(table, actingId) : null

  const heroEval = useMemo(() => {
    if (!table || !actingId) return null
    const seat = table.players.find((p) => p.id === actingId)
    if (!seat || seat.folded || seat.hand.length + table.community.length < 5) return null
    try {
      return evaluateHand([...seat.hand, ...table.community])
    } catch {
      return null
    }
  }, [table, actingId])

  useEffect(() => {
    if (table && actingId && table.phase !== 'waiting' && table.phase !== 'settled' && table.phase !== 'showdown') {
      setTurnPlayer(actingId)
    } else {
      setTurnPlayer(null)
    }
    return () => setTurnPlayer(null)
  }, [table?.phase, actingId, setTurnPlayer, table])

  function newHand() {
    if (players.length < 2) return
    const base =
      table ??
      createPokerTable({
        players: players.map((p) => ({ id: p.id, name: p.name, chips: p.chips })),
        chipsPerSip,
      })
    // Resync stacks depuis le lobby avant la main
    const synced: PT = {
      ...base,
      players: base.players.map((seat) => {
        const lobby = players.find((p) => p.id === seat.id)
        return lobby ? { ...seat, chips: lobby.chips } : seat
      }),
      phase: base.phase === 'waiting' || base.phase === 'settled' ? base.phase : 'settled',
    }
    const started = startHand({ ...synced, phase: synced.phase === 'waiting' ? 'waiting' : 'settled' })
    setStartChips(Object.fromEntries(started.players.map((p) => [p.id, players.find((x) => x.id === p.id)?.chips ?? p.chips])))
    setRaiseTo(started.currentBet + started.minRaise)
    playDeal()
    setRevealed(false)
    setTable(started)
  }

  function applySettlement(next: PT) {
    if (next.phase !== 'showdown') {
      setTable(next)
      setRaiseTo(next.currentBet + next.minRaise)
      return
    }
    const { table: settled, result } = settleHand(next)
    for (const pr of result.players) {
      const before = startChips[pr.playerId] ?? 0
      const after = settled.players.find((p) => p.id === pr.playerId)?.chips ?? before
      const delta = after - before
      if (delta !== 0) {
        applyChipDelta(
          pr.playerId,
          delta,
          delta < 0
            ? `Poker — ${pr.sips || Math.max(1, Math.ceil(-delta / chipsPerSip))} gorgée(s)`
            : 'Poker — pot remporté',
        )
      }
    }
    const acesOrBetter = result.players.some((pr) => {
      const ev = pr.evaluation
      if (!ev || pr.folded) return false
      // Paire d'As (cat. 1 + kicker 14) ou toute main > paire
      return ev.category > 1 || (ev.category === 1 && ev.tiebreakers[0] === 14)
    })
    resolveSideBets((b) => b.offerId === 'bet-poker-paire', acesOrBetter)
    setTable(settled)
  }

  function act(type: 'fold' | 'check' | 'call' | 'raise' | 'allin') {
    if (!table || !actingId) return
    try {
      const next =
        type === 'raise'
          ? playerAction(table, actingId, { type: 'raise', to: raiseTo })
          : playerAction(table, actingId, { type })
      setRevealed(false)
      applySettlement(next)
    } catch (err) {
      console.warn(err)
    }
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.top}>
        <button type="button" className={styles.link} onClick={() => setActiveGame('lobby')}>
          ← Lobby
        </button>
        <h1>Poker Hold&apos;em</h1>
        <p className={styles.hint}>Blinds 10/20 · pots annexes · 18+</p>
      </div>
      <PlayerRail />
      {table && table.phase !== 'waiting' && table.phase !== 'settled' && table.phase !== 'showdown' && (
        <TurnBanner name={acting?.name} />
      )}

      <div className={styles.felt}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>Board</h2>
        <div className={styles.cards}>
          {(table?.community ?? []).map((c, i) => (
            <CardView
              key={`c-${i}-${c.rank}${c.suit}`}
              card={c}
              skin={players[0]?.activeSkin ?? 'felt-classic'}
              dealIndex={i}
            />
          ))}
          {!table?.community.length && <p className={styles.hint}>En attente du flop…</p>}
        </div>
        <p className={styles.message}>
          {table
            ? `${table.phase} · Pot ${getPot(table)} · Main #${table.handNumber}`
            : 'Lance une main (2 joueurs min.)'}
        </p>

        <div className={styles.seats}>
          {(table?.players ?? []).map((seat, idx) => {
            const p = players.find((x) => x.id === seat.id)
            const isActor = idx === table?.currentPlayerIndex
            const show =
              table?.phase === 'showdown' ||
              table?.phase === 'settled' ||
              (isActor && revealed)
            return (
              <div
                key={seat.id}
                className={`${styles.seat} ${isActor ? styles.active : ''}`}
              >
                <strong>
                  {p?.name ?? seat.name}
                  {seat.folded ? ' (fold)' : ''}
                  {seat.allIn ? ' (tapis)' : ''}
                </strong>
                <div className={styles.cards}>
                  {seat.hand.map((c, i) => (
                    <CardView
                      key={`${seat.id}-${i}-${show}`}
                      card={c}
                      hidden={!show}
                      small
                      skin={p?.activeSkin ?? 'felt-classic'}
                      dealIndex={i}
                    />
                  ))}
                </div>
                <span>
                  Mise {seat.bet} · Stack {seat.chips}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <div className={styles.panel}>
        {!table || table.phase === 'waiting' || table.phase === 'settled' ? (
          <button type="button" className={styles.primary} onClick={newHand} disabled={players.length < 2}>
            Nouvelle main
          </button>
        ) : table.phase === 'showdown' ? (
          <button type="button" className={styles.primary} onClick={() => applySettlement(table)}>
            Régler la main
          </button>
        ) : (
          <>
            <p>
              Tour de <strong>{acting?.name}</strong>
              {revealed && heroEval ? ` · ${heroEval.label}` : ''}
            </p>
            {!revealed ? (
              <button type="button" className={styles.primary} onClick={() => setRevealed(true)}>
                {acting?.name} — révéler mes cartes
              </button>
            ) : (
              <>
                <label className={styles.betLabel}>
                  Relancer à
                  <input
                    type="number"
                    min={actions?.minRaiseTo ?? 0}
                    max={actions?.maxRaiseTo ?? 0}
                    step={10}
                    value={raiseTo}
                    onChange={(e) => setRaiseTo(Number(e.target.value))}
                  />
                </label>
                <div className={styles.actions}>
                  <button type="button" disabled={!actions?.canFold} onClick={() => act('fold')}>
                    Fold
                  </button>
                  <button type="button" disabled={!actions?.canCheck} onClick={() => act('check')}>
                    Check
                  </button>
                  <button type="button" disabled={!actions?.canCall} onClick={() => act('call')}>
                    Call {actions?.callAmount ? `(${actions.callAmount})` : ''}
                  </button>
                  <button type="button" disabled={!actions?.canRaise} onClick={() => act('raise')}>
                    Raise
                  </button>
                  <button type="button" onClick={() => act('allin')}>
                    Tapis
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {table?.lastResult && (
        <ul className={styles.results}>
          {table.lastResult.players.map((pr) => {
            const p = players.find((x) => x.id === pr.playerId)
            return (
              <li key={pr.playerId}>
                {p?.name}: net {pr.net >= 0 ? '+' : ''}
                {pr.net}
                {pr.sips ? ` · ${pr.sips} gorgée(s)` : ''}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
