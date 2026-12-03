import { useMemo, useState } from 'react'
import {
  createPokerTable,
  evaluateHand,
  playerAction,
  startHand,
  type PokerTable as PT,
} from '../../games/poker'
import { usePartyStore } from '../../store/partyStore'
import { CardView } from '../CardView'
import { PlayerRail } from '../PlayerRail'
import styles from './TableShared.module.css'

export function PokerTable() {
  const players = usePartyStore((s) => s.players)
  const applyChipDelta = usePartyStore((s) => s.applyChipDelta)
  const setActiveGame = usePartyStore((s) => s.setActiveGame)

  const [dealerIndex, setDealerIndex] = useState(0)
  const [table, setTable] = useState<PT | null>(null)
  const [raiseAmount, setRaiseAmount] = useState(40)
  const [snapshotChips, setSnapshotChips] = useState<Record<string, number>>({})

  const acting = table ? players.find((p) => p.id === table.seats[table.actingIndex]?.playerId) : null

  const heroEval = useMemo(() => {
    if (!table || !acting) return null
    const seat = table.seats[table.actingIndex]
    if (!seat || seat.folded) return null
    return evaluateHand(seat.hole, table.community)
  }, [table, acting])

  function newHand() {
    if (players.length < 2) return
    const base = createPokerTable(
      players.map((p) => ({ id: p.id, chips: p.chips })),
      dealerIndex,
    )
    const started = startHand(base)
    setSnapshotChips(Object.fromEntries(players.map((p) => [p.id, p.chips])))
    setTable(started)
  }

  function syncBankrolls(next: PT) {
    if (!next.handOver) {
      setTable(next)
      return
    }
    // Reconstituer bankroll = chipsInHand + gains pot
    const gains = new Map(next.winners.map((w) => [w.playerId, w.amount]))
    for (const seat of next.seats) {
      const before = snapshotChips[seat.playerId] ?? 0
      const after = seat.chipsInHand + (gains.get(seat.playerId) ?? 0)
      const delta = after - before
      if (delta !== 0) {
        applyChipDelta(
          seat.playerId,
          delta,
          delta < 0 ? 'Poker — les jetons deviennent gorgées' : 'Poker — pot remporté',
        )
      }
    }
    setDealerIndex((d) => (d + 1) % players.length)
    setTable(next)
  }

  function act(kind: 'fold' | 'check' | 'call' | 'raise') {
    if (!table) return
    const next = playerAction(table, kind, kind === 'raise' ? raiseAmount : undefined)
    syncBankrolls(next)
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.top}>
        <button type="button" className={styles.link} onClick={() => setActiveGame('lobby')}>
          ← Lobby
        </button>
        <h1>Poker Hold&apos;em</h1>
        <p className={styles.hint}>Blinds 10/20 · version soirée simplifiée · 18+</p>
      </div>
      <PlayerRail />

      <div className={styles.felt}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>Board</h2>
        <div className={styles.cards}>
          {(table?.community ?? []).map((c, i) => (
            <CardView key={`c-${i}`} card={c} />
          ))}
          {!table?.community.length && <p className={styles.hint}>En attente du flop…</p>}
        </div>
        <p className={styles.message}>
          {table ? `${table.message} · Pot ${table.pot}` : 'Lance une main'}
        </p>

        <div className={styles.seats}>
          {(table?.seats ?? []).map((seat, idx) => {
            const p = players.find((x) => x.id === seat.playerId)
            const show = table?.handOver || idx === table?.actingIndex
            return (
              <div
                key={seat.playerId}
                className={`${styles.seat} ${idx === table?.actingIndex && !table.handOver ? styles.active : ''}`}
              >
                <strong>
                  {p?.name}
                  {seat.folded ? ' (fold)' : ''}
                </strong>
                <div className={styles.cards}>
                  {seat.hole.map((c, i) => (
                    <CardView key={i} card={c} hidden={!show && !table?.handOver} small />
                  ))}
                </div>
                <span>
                  Mise {seat.betStreet} · Stack main {seat.chipsInHand}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <div className={styles.panel}>
        {!table || table.handOver ? (
          <button type="button" className={styles.primary} onClick={newHand} disabled={players.length < 2}>
            Nouvelle main
          </button>
        ) : (
          <>
            <p>
              Tour de <strong>{acting?.name}</strong>
              {heroEval ? ` · ${heroEval.label}` : ''}
            </p>
            <label className={styles.betLabel}>
              Relance jusqu&apos;à
              <input
                type="number"
                min={table.currentBet + table.minRaise}
                step={10}
                value={raiseAmount}
                onChange={(e) => setRaiseAmount(Number(e.target.value))}
              />
            </label>
            <div className={styles.actions}>
              <button type="button" onClick={() => act('fold')}>
                Fold
              </button>
              <button type="button" onClick={() => act('check')}>
                Check
              </button>
              <button type="button" onClick={() => act('call')}>
                Call
              </button>
              <button type="button" onClick={() => act('raise')}>
                Raise
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
