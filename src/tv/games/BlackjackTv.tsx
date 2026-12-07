import { useEffect, useRef, useState } from 'react'
import { usePartyStore } from '../../core/party'
import { sipLabel } from '../../core/sips'
import {
  act,
  createBlackjack,
  deal,
  dealerDraw,
  dealerMustDraw,
  handValue,
  legalActions,
  OUTCOME_LABEL,
  settle,
  standAll,
  type BjAction,
  type BjHand,
  type BjState,
} from '../../games/blackjack'
import type { PhoneButton, PhoneView } from '../../remote/protocol'
import { usePhoneViews } from '../../remote/usePhoneViews'
import { CardRow } from '../../ui/PlayingCard'
import { hostId, nameOf, useSeated } from '../players'
import styles from './table.module.css'

type Choice = number | 'pass'

const ACTION_LABEL: Record<BjAction, string> = { hit: 'Tirer', stand: 'Rester', double: 'Doubler', split: 'Séparer' }

function totalLabel(cards: BjHand['cards']): string {
  const { total, soft } = handValue(cards)
  return soft && total < 21 ? `${total - 10}/${total}` : String(total)
}

export function BlackjackTv() {
  const players = useSeated()
  const maxBet = usePartyStore((s) => s.settings.maxBet)
  const applyRound = usePartyStore((s) => s.applyRound)
  const go = usePartyStore((s) => s.go)
  const [game, setGame] = useState<BjState>(() => createBlackjack())
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const applied = useRef(false)
  const host = hostId(players)

  const online = players.filter((p) => p.online)
  const bets = Object.fromEntries(Object.entries(choices).filter(([, c]) => typeof c === 'number')) as Record<string, number>
  const anyBet = Object.keys(bets).length > 0
  const everyoneDecided = online.length > 0 && online.every((p) => choices[p.id] !== undefined)

  function start() {
    if (!anyBet) return
    // Ne garde que les joueurs encore à table
    const seated = Object.fromEntries(Object.entries(bets).filter(([pid]) => players.some((p) => p.id === pid)))
    applied.current = false
    setGame((g) => deal(g, seated))
  }

  function nextRound() {
    setChoices({})
    setGame((g) => ({ ...g, phase: 'betting', seats: [], dealer: [], results: [] }))
  }

  // Tout le monde a choisi : on distribue.
  useEffect(() => {
    if (game.phase !== 'betting' || !everyoneDecided || !anyBet) return
    const t = setTimeout(start, 1200)
    return () => clearTimeout(t)
  })

  // Le croupier joue, carte par carte.
  useEffect(() => {
    if (game.phase !== 'dealer') return
    const t = setTimeout(() => setGame((g) => (dealerMustDraw(g) ? dealerDraw(g) : settle(g))), 1000)
    return () => clearTimeout(t)
  }, [game])

  // Règlement en gorgées, une seule fois par manche.
  useEffect(() => {
    if (game.phase !== 'settled' || applied.current) return
    applied.current = true
    const byPlayer = new Map<string, { drink: number; win: number }>()
    for (const r of game.results) {
      const o = byPlayer.get(r.pid) ?? { drink: 0, win: 0 }
      o.drink += r.drink
      o.win += r.win
      byPlayer.set(r.pid, o)
    }
    applyRound([...byPlayer].map(([pid, o]) => ({ pid, ...o, reason: 'Blackjack' })))
  }, [game, applyRound])

  const turnSeat = game.phase === 'playing' ? game.seats[game.turn] : undefined

  // --- Téléphones ---
  const views: Record<string, PhoneView> = {}
  for (const p of players) {
    const seat = game.seats.find((s) => s.pid === p.id)
    const extra: PhoneButton[] = p.id === host && (game.phase === 'betting' || game.phase === 'settled') ? [{ id: 'lobby', label: '↩ Salon' }] : []
    if (game.phase === 'betting') {
      const mine = choices[p.id]
      views[p.id] = {
        title: 'Faites vos mises',
        status: mine === undefined ? 'Combien de gorgées tu mises ?' : mine === 'pass' ? 'Tu passes cette manche.' : `Mise : ${sipLabel(mine)}`,
        buttons: [
          ...Array.from({ length: maxBet }, (_, i) => ({
            id: `bet:${i + 1}`,
            label: String(i + 1),
            tone: 'chip' as const,
            active: mine === i + 1,
          })),
          { id: 'pass', label: 'Je passe', active: mine === 'pass' },
          ...extra,
        ],
        yourTurn: mine === undefined,
      }
      continue
    }
    if (!seat) {
      views[p.id] = { title: 'Manche en cours', status: 'Tu joueras à la prochaine.', buttons: extra }
      continue
    }
    const hand = seat.hands[game.phase === 'playing' && turnSeat?.pid === p.id ? seat.active : 0]
    const others = seat.hands.length > 1 ? seat.hands.map((h, i) => `Main ${i + 1} : ${totalLabel(h.cards)} · ${sipLabel(h.bet)}`) : []
    if (game.phase === 'playing') {
      const mine = turnSeat?.pid === p.id
      views[p.id] = {
        title: mine ? 'À toi de jouer !' : `${nameOf(players, turnSeat?.pid ?? '')} joue…`,
        status: `Total ${totalLabel(hand.cards)} · mise ${sipLabel(hand.bet)}`,
        cards: hand.cards,
        info: [`Croupier : ${game.dealer[0].rank}${game.dealer[0].suit}`, ...others],
        buttons: mine
          ? legalActions(game, p.id).map((a) => ({ id: a, label: ACTION_LABEL[a], tone: a === 'stand' ? undefined : ('primary' as const) }))
          : [],
        yourTurn: mine,
      }
      continue
    }
    const results = game.results.filter((r) => r.pid === p.id)
    const drink = results.reduce((s, r) => s + r.drink, 0)
    const win = results.reduce((s, r) => s + r.win, 0)
    views[p.id] = {
      title: game.phase === 'dealer' ? 'Le croupier joue…' : drink > win ? `Tu bois ${sipLabel(drink)}` : win > 0 ? `Tu distribues ${sipLabel(win)} !` : 'Égalité',
      status: game.phase === 'dealer' ? `Ton total : ${totalLabel(hand.cards)}` : results.map((r) => OUTCOME_LABEL[r.outcome]).join(' · '),
      cards: hand.cards,
      info: [`Croupier : ${totalLabel(game.dealer)}`, ...others],
      buttons: game.phase === 'settled' ? [{ id: 'next', label: 'Manche suivante', tone: 'primary' }, ...extra] : [],
    }
  }

  usePhoneViews('blackjack', views, (pid, action) => {
    if (action === 'lobby' && pid === host) return go('lobby')
    if (game.phase === 'betting') {
      if (action === 'pass') setChoices((c) => ({ ...c, [pid]: 'pass' }))
      const m = /^bet:(\d+)$/.exec(action)
      if (m) {
        const n = Number(m[1])
        if (n >= 1 && n <= maxBet) setChoices((c) => ({ ...c, [pid]: n }))
      }
      return
    }
    if (game.phase === 'playing' && ['hit', 'stand', 'double', 'split'].includes(action)) {
      setGame((g) => act(g, pid, action as BjAction))
      return
    }
    if (game.phase === 'settled' && action === 'next') nextRound()
  })

  // --- Télé ---
  const showHole = game.phase === 'dealer' || game.phase === 'settled'
  return (
    <div className={styles.layout}>
      <div className={`felt ${styles.table}`}>
        <div className={styles.dealer}>
          <p className={styles.label}>Croupier {game.dealer.length > 0 && showHole ? `· ${totalLabel(game.dealer)}` : ''}</p>
          {game.dealer.length > 0 ? <CardRow cards={game.dealer} hiddenFrom={showHole ? undefined : 1} size="lg" /> : <div className={styles.cardSlot} />}
          <p className={styles.rule}>Le croupier tire jusqu’à 17 · Blackjack = distribue 1,5×</p>
        </div>

        <div className={styles.seats}>
          {game.phase === 'betting'
            ? players.map((p) => {
                const c = choices[p.id]
                return (
                  <div key={p.id} className={`${styles.seat} ${p.online ? '' : styles.offline}`} style={{ borderColor: p.color }}>
                    <p className={styles.seatName}>{p.name}</p>
                    <p className={styles.seatBet}>{c === undefined ? '…' : c === 'pass' ? 'passe' : `🍺 ${c}`}</p>
                  </div>
                )
              })
            : game.seats.map((seat) => {
                const p = players.find((x) => x.id === seat.pid)
                const results = game.results.filter((r) => r.pid === seat.pid)
                return (
                  <div
                    key={seat.pid}
                    className={`${styles.seat} ${turnSeat?.pid === seat.pid ? styles.active : ''}`}
                    style={{ borderColor: p?.color }}
                  >
                    <p className={styles.seatName}>{p?.name ?? '?'}</p>
                    {seat.hands.map((h, i) => (
                      <div key={i} className={styles.hand}>
                        <CardRow cards={h.cards} size="sm" dimmed={handValue(h.cards).total > 21} />
                        <p className={styles.seatBet}>
                          {totalLabel(h.cards)} · 🍺 {h.bet}
                          {results[i] && <strong className={styles[`out_${results[i].outcome}`]}> {OUTCOME_LABEL[results[i].outcome]}</strong>}
                        </p>
                      </div>
                    ))}
                  </div>
                )
              })}
        </div>
      </div>

      <aside className={`panel ${styles.side}`}>
        {game.phase === 'betting' && (
          <>
            <h2>Faites vos mises</h2>
            <p className="muted">Sur vos téléphones : de 1 à {maxBet} gorgées. Perdu = tu bois ta mise. Gagné = tu la distribues.</p>
            <button type="button" className="btn btn-primary" disabled={!anyBet} onClick={start}>
              Distribuer
            </button>
          </>
        )}
        {game.phase === 'playing' && turnSeat && (
          <>
            <h2>À {nameOf(players, turnSeat.pid)} de jouer</h2>
            <p className="muted">Tirer, rester, doubler ou séparer, sur son téléphone.</p>
            <button type="button" className="btn" onClick={() => setGame((g) => standAll(g))}>
              Passer son tour (reste)
            </button>
          </>
        )}
        {game.phase === 'dealer' && <h2>Le croupier joue…</h2>}
        {game.phase === 'settled' && (
          <>
            <h2>Résultats</h2>
            <ul className={styles.results}>
              {game.seats.map((s) => {
                const rs = game.results.filter((r) => r.pid === s.pid)
                const drink = rs.reduce((a, r) => a + r.drink, 0)
                const win = rs.reduce((a, r) => a + r.win, 0)
                return (
                  <li key={s.pid}>
                    <strong>{nameOf(players, s.pid)}</strong>{' '}
                    {drink > 0 && <span className={styles.drink}>boit {drink}</span>} {win > 0 && <span className={styles.win}>distribue {win}</span>}
                    {drink === 0 && win === 0 && <span className="muted">égalité</span>}
                  </li>
                )
              })}
            </ul>
            <button type="button" className="btn btn-primary" onClick={nextRound} autoFocus>
              Manche suivante
            </button>
          </>
        )}
        <button type="button" className="btn btn-small" data-tv-back onClick={() => go('lobby')}>
          ↩ Salon
        </button>
      </aside>
    </div>
  )
}
