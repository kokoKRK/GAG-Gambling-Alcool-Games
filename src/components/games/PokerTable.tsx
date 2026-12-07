import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createPokerTable,
  evaluateHand,
  getAvailableActions,
  getPot,
  playerAction,
  settleHand,
  startHand,
  type HandResult,
  type PokerTable as PT,
} from '../../games/poker'
import { isTvMode } from '../../lib/tvMode'
import { usePartyStore } from '../../store/partyStore'
import { CardView } from '../CardView'
import { ChipStack } from '../CasinoChip'
import { PlayerRail } from '../PlayerRail'
import { SipGiftBar } from '../SipGiftBar'
import { TurnBanner } from '../TurnBanner'
import { playDeal } from '../../lib/sound'
import { useMatchSync } from '../../lib/useMatchSync'
import { parsePokerSync, pokerMatchPhase } from '../../lib/matchSync'
import { usePhonePlayerIds, usePhoneViews } from '../../remote/usePhoneViews'
import type { PhoneButton, PhoneView } from '../../remote/protocol'
import { gorgeLabel } from '../../lib/tvEconomy'
import styles from './TableShared.module.css'

/** Mode TV : on mise des gorgées (15 au départ) → blindes 1/2 au lieu de 10/20. */
const TV_BLINDS = { smallBlind: 1, bigBlind: 2 } as const

export function PokerTable() {
  const players = usePartyStore((s) => s.players)
  const applyChipDelta = usePartyStore((s) => s.applyChipDelta)
  const setScreen = usePartyStore((s) => s.setScreen)
  const setTurnPlayer = usePartyStore((s) => s.setTurnPlayer)
  const resolveSideBets = usePartyStore((s) => s.resolveSideBets)

  const [table, setTable] = useState<PT | null>(null)
  const tv = isTvMode()
  const unit = tv ? 'gorgées' : 'GAG$'
  const phoneIds = usePhonePlayerIds()
  const [raiseTo, setRaiseTo] = useState(tv ? 4 : 40)
  const [revealed, setRevealed] = useState(false)

  // Sync en ligne : l'hôte lance la main (RNG) et règle ; chacun joue son tour.
  const { online, isHost, myId, matchState, patch } = useMatchSync('poker')
  const tableRef = useRef<PT | null>(null)
  const startChipsRef = useRef<Record<string, number>>({})
  const revRef = useRef(0)
  const syncedRef = useRef(false)
  const paidHand = useRef(0) // dernière main dont les gains/pertes ont déjà été appliqués

  function commit(next: PT) {
    tableRef.current = next
    setTable(next)
    revRef.current += 1
    if (!online || !myId) return
    syncedRef.current = true
    void patch(pokerMatchPhase(next.phase), {
      rev: revRef.current,
      by: myId,
      table: next,
      startChips: startChipsRef.current,
    })
  }

  function payout(settled: PT, result: HandResult, chipsBefore: Record<string, number>) {
    if (paidHand.current === result.handNumber) return
    paidHand.current = result.handNumber
    for (const pr of result.players) {
      const before = chipsBefore[pr.playerId] ?? 0
      const after = settled.players.find((p) => p.id === pr.playerId)?.chips ?? before
      const delta = after - before
      if (delta !== 0) {
        applyChipDelta(
          pr.playerId,
          delta,
          delta < 0
            ? tv
              ? `Poker — bois ${gorgeLabel(-delta)} !`
              : 'Poker — mise perdue'
            : 'Poker — pot remporté',
          // TV : perdre N gorgées = boire N gorgées (comme au blackjack)
          tv,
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
  }

  useEffect(() => {
    if (!online) return
    const remote = parsePokerSync(matchState)
    if (!remote) return
    if (remote.by === myId && syncedRef.current) return // écho de notre propre coup
    if (remote.rev < revRef.current) return // instantané périmé
    const first = !syncedRef.current
    const newer = remote.rev > revRef.current
    syncedRef.current = true
    revRef.current = remote.rev
    if (!first && !newer) return
    const prev = tableRef.current
    startChipsRef.current = remote.startChips
    if (remote.table.phase === 'preflop' && remote.table.handNumber !== prev?.handNumber) playDeal()
    tableRef.current = remote.table
    setTable(remote.table)
    setRevealed(false)
    setRaiseTo(remote.table.currentBet + remote.table.minRaise)
    // Main réglée par l'hôte : on applique les gains/pertes localement (pas au chargement initial)
    if (!first && remote.table.phase === 'settled' && remote.table.lastResult) {
      payout(remote.table, remote.table.lastResult, remote.startChips)
    }
  }, [online, matchState, myId])

  const canAct = (playerId?: string) => !online || isHost || playerId === myId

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
    if (players.length < 2 || (online && !isHost)) return
    // Joueurs arrivés (téléphone) ou partis depuis la dernière main : on refait la table
    const sameSeats =
      table &&
      table.players.length === players.length &&
      players.every((p) => table.players.some((seat) => seat.id === p.id))
    const base =
      (sameSeats ? table : null) ??
      createPokerTable({
        players: players.map((p) => ({ id: p.id, name: p.name, chips: p.coins })),
        ...(tv ? TV_BLINDS : {}),
      })
    // Resync stacks depuis le salon avant la main
    const synced: PT = {
      ...base,
      players: base.players.map((seat) => {
        const lobby = players.find((p) => p.id === seat.id)
        return lobby ? { ...seat, chips: lobby.coins } : seat
      }),
      phase: base.phase === 'waiting' || base.phase === 'settled' ? base.phase : 'settled',
    }
    const started = startHand({ ...synced, phase: synced.phase === 'waiting' ? 'waiting' : 'settled' })
    startChipsRef.current = Object.fromEntries(
      started.players.map((p) => [p.id, players.find((x) => x.id === p.id)?.coins ?? p.chips]),
    )
    setRaiseTo(started.currentBet + started.minRaise)
    playDeal()
    setRevealed(false)
    commit(started)
  }

  function applySettlement(next: PT) {
    if (next.phase !== 'showdown') {
      setRaiseTo(next.currentBet + next.minRaise)
      commit(next)
      return
    }
    const { table: settled, result } = settleHand(next)
    payout(settled, result, startChipsRef.current)
    commit(settled)
  }

  function act(type: 'fold' | 'check' | 'call' | 'raise' | 'allin', to = raiseTo) {
    if (!table || !actingId || !canAct(actingId)) return
    try {
      const next =
        type === 'raise'
          ? playerAction(table, actingId, { type: 'raise', to })
          : playerAction(table, actingId, { type })
      setRevealed(false)
      applySettlement(next)
    } catch (err) {
      console.warn(err)
    }
  }

  // ---------------- Téléphones : cartes privées + actions ----------------
  const phoneViews: Record<string, PhoneView> = {}
  const pot = table ? getPot(table) : 0
  const board = table?.community.map((c) => c.rank + c.suit).join(' ') ?? ''
  for (const p of players) {
    const seat = table?.players.find((x) => x.id === p.id)
    const info: string[] = []
    if (table && table.phase !== 'waiting') {
      info.push(board ? `Board : ${board}` : 'Board : en attente du flop')
      if (table.phase !== 'settled') info.push(`Pot : ${pot} · Mise en cours : ${table.currentBet}`)
    }
    let myEval: string | null = null
    if (seat && seat.hand.length && table && !seat.folded && seat.hand.length + table.community.length >= 5) {
      try {
        myEval = evaluateHand([...seat.hand, ...table.community]).label
      } catch {
        myEval = null
      }
    }
    const cards = seat && seat.hand.length && table?.phase !== 'waiting' ? seat.hand : undefined
    const base = {
      cards,
      cardsLabel: cards ? (seat?.folded ? 'Couché' : myEval ? `Tes cartes · ${myEval}` : 'Tes cartes (privées)') : undefined,
      info,
    }
    let view: PhoneView
    if (!table || table.phase === 'waiting' || table.phase === 'settled') {
      const res = table?.lastResult?.players.find((r) => r.playerId === p.id)
      if (res) info.push(`Dernière main : ${res.net >= 0 ? '+' : ''}${res.net} ${unit}`)
      view = {
        title: table?.lastResult ? 'Main terminée' : 'Poker Hold’em',
        status:
          res && res.net < 0 && tv ? `Bois ${gorgeLabel(-res.net)} !` : players.length < 2 ? 'Il faut 2 joueurs.' : undefined,
        ...base,
        buttons: [{ id: 'deal', label: 'Nouvelle main', tone: 'primary', disabled: players.length < 2 }],
      }
    } else if (table.phase === 'showdown') {
      view = { title: 'Abattage', ...base, buttons: [{ id: 'settle', label: 'Révéler et régler', tone: 'primary' }] }
    } else if (actingId === p.id && actions) {
      const bigBlind = table.config.bigBlind
      const raises = new Set<number>()
      if (actions.canRaise) {
        raises.add(actions.minRaiseTo)
        raises.add(Math.min(actions.maxRaiseTo, Math.max(actions.minRaiseTo, table.currentBet * 2 + bigBlind)))
      }
      const buttons: PhoneButton[] = [
        { id: 'fold', label: 'Se coucher', tone: 'danger', disabled: !actions.canFold },
        actions.canCheck
          ? { id: 'check', label: 'Parler (check)' }
          : { id: 'call', label: `Suivre ${actions.callAmount}`, disabled: !actions.canCall },
        ...[...raises].sort((a, b) => a - b).map((to) => ({ id: `raise:${to}`, label: `Relancer à ${to}` })),
        { id: 'allin', label: `Tapis (${seat?.chips ?? 0})`, tone: 'primary' as const },
      ]
      view = { title: 'À toi de parler', status: actions.callAmount ? `${actions.callAmount} à suivre` : undefined, yourTurn: true, ...base, buttons }
    } else {
      view = { title: acting ? `Au tour de ${acting.name}` : 'Main en cours', ...base, buttons: [] }
    }
    phoneViews[p.id] = view
  }

  usePhoneViews('poker', phoneViews, (pid, a) => {
    const cur = tableRef.current ?? table
    if (a === 'deal') {
      if (!cur || cur.phase === 'waiting' || cur.phase === 'settled') newHand()
      return
    }
    if (a === 'settle') {
      if (cur && cur.phase === 'showdown') applySettlement(cur)
      return
    }
    if (!cur || cur.players[cur.currentPlayerIndex]?.id !== pid) return
    if (a.startsWith('raise:')) {
      const to = Number(a.slice(6))
      if (Number.isInteger(to)) act('raise', to)
      return
    }
    if (a === 'fold' || a === 'check' || a === 'call' || a === 'allin') act(a)
  })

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
        <h1>Poker Hold&apos;em</h1>
        <p className={styles.hint}>
          Blinds {table?.config.smallBlind ?? (tv ? TV_BLINDS.smallBlind : 10)}/
          {table?.config.bigBlind ?? (tv ? TV_BLINDS.bigBlind : 20)} · pots annexes · 18+
        </p>
      </div>
      <PlayerRail />
      <SipGiftBar />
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
              (isActor && revealed && !phoneIds.has(seat.id)) ||
              (online && seat.id === myId) // en ligne : chacun voit toujours sa propre main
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
                  {tv
                    ? `Mise ${gorgeLabel(seat.bet)} · reste ${gorgeLabel(seat.chips)}`
                    : `Mise ${seat.bet} GAG$ · Solde ${seat.chips} GAG$`}
                </span>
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

      <div className={styles.panel}>
        {!table || table.phase === 'waiting' || table.phase === 'settled' ? (
          <>
            <button
              type="button"
              className={styles.primary}
              onClick={newHand}
              disabled={players.length < 2 || (online && !isHost)}
            >
              Nouvelle main
            </button>
            {online && !isHost && <p className={styles.hint}>Seul l’hôte lance la main.</p>}
          </>
        ) : table.phase === 'showdown' ? (
          <>
            <button
              type="button"
              className={styles.primary}
              onClick={() => applySettlement(table)}
              disabled={online && !isHost}
            >
              Régler la main
            </button>
            {online && !isHost && <p className={styles.hint}>Seul l’hôte règle la main.</p>}
          </>
        ) : (
          <>
            <p>
              Tour de <strong>{acting?.name}</strong>
              {revealed && heroEval ? ` · ${heroEval.label}` : ''}
            </p>
            {!canAct(actingId) ? (
              <p className={styles.hint}>En attente de {acting?.name ?? 'ce joueur'}…</p>
            ) : !revealed && actingId && phoneIds.has(actingId) ? (
              <>
                <p className={styles.hint}>📱 {acting?.name} joue sur son téléphone (ses cartes restent cachées).</p>
                <div className={styles.actions}>
                  <button type="button" disabled={!actions?.canFold} onClick={() => act('fold')}>
                    Fold pour {acting?.name}
                  </button>
                  <button type="button" disabled={!actions?.canCheck} onClick={() => act('check')}>
                    Check pour {acting?.name}
                  </button>
                </div>
              </>
            ) : !revealed ? (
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
                    step={tv ? 1 : 10}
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
                {pr.net} {unit}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
