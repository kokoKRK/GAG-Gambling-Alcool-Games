import { useRef, useState, type CSSProperties } from 'react'
import { usePartyStore } from '../../core/party'
import { sipLabel, stockOf } from '../../core/sips'
import {
  createPokerTable,
  getAvailableActions,
  getPot,
  HAND_LABELS_FR,
  playerAction,
  settleHand,
  startHand,
  type HandResult,
  type PokerAction,
  type PokerTable,
} from '../../games/poker'
import type { PhoneButton, PhoneView } from '../../remote/protocol'
import { usePhoneViews } from '../../remote/usePhoneViews'
import { CardRow } from '../../ui/PlayingCard'
import { hostId, nameOf, useSeated } from '../players'
import { BeerBet } from '../../ui/BeerBet'
import styles from './table.module.css'

const STREET: Record<string, string> = { preflop: 'Préflop', flop: 'Flop', turn: 'Turn', river: 'River', showdown: 'Abattage', settled: 'Fin de la main' }

export function PokerTv() {
  const players = useSeated()
  const applyRound = usePartyStore((s) => s.applyRound)
  const endRound = usePartyStore((s) => s.endRound)
  const go = usePartyStore((s) => s.go)
  const [table, setTable] = useState<PokerTable | null>(null)
  const [result, setResult] = useState<HandResult | null>(null)
  const lastButton = useRef<string | null>(null)
  const host = hostId(players)
  // Tapis de chaque joueur = sa réserve de gorgées (10 max). Réserve vide : il recharge avant de rejouer.
  const online = players.filter((p) => p.online && stockOf(p) > 0)
  const inHand = table && table.phase !== 'settled'
  const current = table && table.currentPlayerIndex >= 0 ? table.players[table.currentPlayerIndex] : undefined

  /** Règle la main dès l'abattage : perdu = boire ce qu'on a mis, gagné = distribuer son gain net. */
  function finish(t: PokerTable): PokerTable {
    if (t.phase !== 'showdown') return t
    const { table: done, result: res } = settleHand(t)
    setResult(res)
    applyRound(
      res.players
        .filter((p) => p.net !== 0)
        .map((p) => ({ pid: p.playerId, drink: p.net < 0 ? -p.net : 0, win: p.net > 0 ? p.net : 0, reason: 'Poker' })),
    )
    return done
  }

  function newHand() {
    if (online.length < 2) return
    endRound()
    let t = createPokerTable({
      players: online.map((p) => ({ id: p.id, name: p.name, chips: stockOf(p) })),
      smallBlind: 1,
      bigBlind: 2,
    })
    // Le bouton tourne d'une main à l'autre
    const prev = online.findIndex((p) => p.id === lastButton.current)
    t = { ...t, dealerIndex: prev }
    t = startHand(t)
    lastButton.current = t.players[t.dealerIndex].id
    setResult(null)
    setTable(finish(t))
  }

  function play(pid: string, action: PokerAction) {
    if (!table) return
    try {
      setTable(finish(playerAction(table, pid, action)))
    } catch {
      /* action illégale (double clic, pas son tour) : ignorée */
    }
  }

  function skipTurn() {
    if (!table || !current) return
    const av = getAvailableActions(table, current.id)
    play(current.id, av.canCheck ? { type: 'check' } : { type: 'fold' })
  }

  // --- Téléphones ---
  const views: Record<string, PhoneView> = {}
  for (const p of players) {
    const seat = table?.players.find((x) => x.id === p.id)
    // Le chef de table pilote la partie depuis son téléphone.
    const isHost = p.id === host
    const extra: PhoneButton[] = []
    if (isHost && inHand && current && current.id !== p.id) extra.push({ id: 'skip', label: `👑 Passer le tour de ${nameOf(players, current.id)}` })
    if (isHost && !inHand) extra.push({ id: 'lobby', label: '👑 Retour au salon' })
    const dealBtn: PhoneButton[] =
      isHost && !inHand ? [{ id: 'deal', label: table ? '👑 Main suivante' : '👑 Distribuer une main', tone: 'primary', disabled: online.length < 2 }] : []
    if (!table || !seat) {
      views[p.id] = {
        title: table ? 'Main en cours' : 'Poker',
        status:
          stockOf(p) === 0
            ? 'Réserve vide : recharge-la pour jouer.'
            : table
              ? 'Tu joueras à la prochaine main.'
              : `Ton tapis = ta réserve : ${sipLabel(stockOf(p))}.`,
        buttons: [...dealBtn, ...extra],
      }
      continue
    }
    const info = [
      table.community.length ? `Tapis : ${table.community.map((c) => c.rank + c.suit).join(' ')}` : 'Préflop',
      `Pot : 🍺 ${getPot(table)} · ton tapis : ${seat.chips} · ta mise : ${seat.totalBet}`,
    ]
    if (!inHand && result) {
      const mine = result.players.find((r) => r.playerId === p.id)
      const net = mine?.net ?? 0
      views[p.id] = {
        title: net > 0 ? `Tu distribues ${sipLabel(net)} !` : net < 0 ? `Tu bois ${sipLabel(-net)}` : 'Main nulle pour toi',
        status: mine?.evaluation ? mine.evaluation.label : mine?.folded ? 'Couché' : undefined,
        cards: seat.hand,
        info,
        buttons: [...dealBtn, ...extra],
      }
      continue
    }
    const mine = current?.id === p.id
    const av = getAvailableActions(table, p.id)
    const buttons: PhoneButton[] = []
    if (mine) {
      if (av.canCheck) buttons.push({ id: 'check', label: 'Parole', tone: 'primary' })
      if (av.canCall) buttons.push({ id: 'call', label: `Suivre (${av.callAmount})`, tone: 'primary' })
      if (av.canRaise && av.minRaiseTo < av.maxRaiseTo) buttons.push({ id: 'raise', label: `Relancer à ${av.minRaiseTo}` })
      if (av.canRaise) buttons.push({ id: 'allin', label: `Tapis (${seat.chips})` })
      buttons.push({ id: 'fold', label: 'Se coucher', tone: 'danger' })
    }
    views[p.id] = {
      title: seat.folded ? 'Tu es couché' : mine ? 'À toi de parler !' : `${nameOf(players, current?.id ?? '')} parle…`,
      status: `${STREET[table.phase]} · ta mise : ${seat.totalBet}`,
      cards: seat.hand,
      cardsLabel: 'Tes cartes (toi seul les vois)',
      info,
      buttons: [...buttons, ...extra],
      yourTurn: mine,
    }
  }

  usePhoneViews('poker', views, (pid, action) => {
    if (pid === host) {
      if (action === 'lobby' && !inHand) return go('lobby')
      if (action === 'deal' && !inHand) return newHand()
      if (action === 'skip' && inHand && current && current.id !== pid) return skipTurn()
    }
    if (!table || !inHand) return
    const av = getAvailableActions(table, pid)
    if (action === 'fold') play(pid, { type: 'fold' })
    else if (action === 'check') play(pid, { type: 'check' })
    else if (action === 'call') play(pid, { type: 'call' })
    else if (action === 'raise') play(pid, { type: 'raise', to: av.minRaiseTo })
    else if (action === 'allin') play(pid, { type: 'allin' })
  })

  // --- Télé ---
  const winners = new Set(result?.pots.flatMap((p) => p.winnerIds) ?? [])
  return (
    <div className={styles.layout}>
      <div className={`felt ${styles.table}`}>
        <div className={styles.dealer}>
          <p className={styles.label}>{table ? STREET[table.phase] : 'Texas Hold’em'}</p>
          {table && (
            <div className={styles.pot}>
              <BeerBet n={getPot(table) || result?.pots.reduce((s, p) => s + p.amount, 0) || 0} size="lg" label="Pot" />
            </div>
          )}
          <div className={styles.community}>
            {Array.from({ length: 5 }, (_, i) =>
              table?.community[i] ? <CardRow key={i} cards={[table.community[i]]} size="lg" baseDelay={i < 3 ? i * 650 : 0} /> : <div key={i} className={styles.cardSlot} />,
            )}
          </div>
          <p className={styles.rule}>Blindes 1/2 · tapis = ta réserve (10 max) · perdu = bois ta mise, gagné = distribue</p>
        </div>

        <div className={styles.seats}>
          {(table?.players ?? []).map((seat, i) => {
            const p = players.find((x) => x.id === seat.id)
            const res = result?.players.find((r) => r.playerId === seat.id)
            const reveal = !inHand && result && !result.wonByFold && !seat.folded
            return (
              <div
                key={seat.id}
                className={`${styles.seat} ${current?.id === seat.id ? styles.active : ''} ${seat.folded ? styles.offline : ''} ${winners.has(seat.id) ? styles.winner : ''}`}
                style={{ '--seat': p?.color } as CSSProperties}
              >
                <p className={styles.seatName}>
                  {p?.name ?? seat.name}
                  {table && i === table.dealerIndex && <span className={styles.button}>D</span>}
                </p>
                <CardRow cards={seat.hand} hiddenFrom={reveal ? undefined : 0} size="sm" />
                <div className={styles.chipsLine}>
                  {seat.folded ? (
                    <span className="muted">couché</span>
                  ) : (
                    <>
                      <small>
                        <BeerBet n={seat.chips} size="xs" color="#6f8a9c" label={`Reste ${seat.chips}`} />
                        tapis
                      </small>
                      {seat.bet > 0 && (
                        <small>
                          <BeerBet n={seat.bet} size="sm" color={p?.color} label={`Mise ${seat.bet}`} />
                          {seat.allIn ? 'tapis !' : 'mise'}
                        </small>
                      )}
                    </>
                  )}
                </div>
                {res && !inHand && (
                  <p className={styles.seatBet}>
                    {res.evaluation && <span>{HAND_LABELS_FR[res.evaluation.category]} · </span>}
                    {res.net > 0 && <strong className={styles.win}>distribue {res.net}</strong>}
                    {res.net < 0 && <strong className={styles.drink}>boit {-res.net}</strong>}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <aside className={`panel ${styles.side}`}>
        {!table && (
          <>
            <h2>Poker</h2>
            <p className="muted">Vos deux cartes s’affichent seulement sur votre téléphone. Il faut au moins 2 téléphones connectés.</p>
          </>
        )}
        {inHand && current && (
          <>
            <h2>À {nameOf(players, current.id)} de parler</h2>
            <p className={styles.hostHint}>Absent ? Le chef 👑 peut passer son tour.</p>
          </>
        )}
        {!inHand && result && (
          <>
            <h2>{result.wonByFold ? 'Tout le monde s’est couché' : 'Abattage'}</h2>
            <ul className={styles.results}>
              {result.players
                .filter((r) => r.net !== 0)
                .map((r) => (
                  <li key={r.playerId}>
                    <strong>{nameOf(players, r.playerId)}</strong>{' '}
                    {r.net > 0 ? <span className={styles.win}>distribue {r.net}</span> : <span className={styles.drink}>boit {-r.net}</span>}
                  </li>
                ))}
            </ul>
          </>
        )}
        {!inHand && <p className={styles.hostHint}>👑 Le chef distribue la main suivante depuis son téléphone.</p>}
      </aside>
    </div>
  )
}
