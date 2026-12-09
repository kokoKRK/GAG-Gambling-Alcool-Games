import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { usePartyStore } from '../../core/party'
import { betCap, sipLabel, stockOf } from '../../core/sips'
import { ChipIcon } from '../../ui/ChipIcon'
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
  sumLine,
  winCombo,
  type BjAction,
  type BjHand,
  type BjState,
} from '../../games/blackjack'
import type { PhoneButton, PhoneView } from '../../remote/protocol'
import { usePhoneViews } from '../../remote/usePhoneViews'
import { Celebration } from '../../ui/Celebration'
import { BeerBet } from '../../ui/BeerBet'
import { CARD_READY_MS, CardRow } from '../../ui/PlayingCard'
import { hostId, nameOf, useSeated } from '../players'
import styles from './table.module.css'

type Choice = number | 'pass'

/** Écart entre deux cartes de la donne (tour de table : joueur par joueur, puis le croupier). */
const DEAL_GAP_MS = 600
/** Pause après chaque carte retournée et après chaque fin de tour, pour laisser le temps de voir. */
const LOOK_MS = 900
const TURN_PAUSE_MS = 1300

const ACTION_LABEL: Record<BjAction, string> = { hit: 'Tirer', stand: 'Rester', double: 'Doubler', split: 'Séparer' }

const cardCount = (g: BjState) => g.seats.reduce((n, s) => n + s.hands.reduce((m, h) => m + h.cards.length, 0), 0)
/** Mains à 21 (2 cartes ou plus). */
const count21 = (hands: BjHand[]) => hands.filter((h) => h.cards.length >= 2 && handValue(h.cards).total === 21).length

function totalLabel(cards: BjHand['cards']): string {
  const { total, soft } = handValue(cards)
  return soft && total < 21 ? `${total - 10}/${total}` : String(total)
}

export function BlackjackTv() {
  const players = useSeated()
  const maxBet = usePartyStore((s) => s.settings.maxBet)
  const applyRound = usePartyStore((s) => s.applyRound)
  const go = usePartyStore((s) => s.go)
  const endRound = usePartyStore((s) => s.endRound)
  const [game, setGame] = useState<BjState>(() => createBlackjack())
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const applied = useRef(false)
  // Panneaux néon : double, split (éclair) et victoires (BLACKJACK !, GAGNÉ !, combos…)
  const [flash, setFlash] = useState<{ key: number; title: string; subtitle?: string; short?: boolean; perPid: Record<string, string> } | null>(null)
  const host = hostId(players)
  // Pendant une animation, la table attend : pas d'action. Seul le total de la main
  // qui reçoit une carte est masqué (« all » pendant la donne, un joueur, ou le croupier) :
  // un joueur qui a fini son tour voit son total tout de suite.
  const [anim, setAnim] = useState<string | null>(null)
  const busy = anim !== null
  const busyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const revealTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** Bloque la table `ms` ; le total de `target` réapparaît dès `revealAt` (carte retournée). */
  function hold(ms: number, target: string, revealAt?: number) {
    clearTimeout(busyTimer.current)
    clearTimeout(revealTimer.current)
    if (ms <= 0) return setAnim(null)
    setAnim(target)
    busyTimer.current = setTimeout(() => setAnim(null), ms)
    if (revealAt !== undefined && revealAt < ms) revealTimer.current = setTimeout(() => setAnim('pause'), revealAt)
  }
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(flashTimer.current), [])
  const hidden = (pid: string) => anim === 'all' || anim === pid
  const dealerHidden = anim === 'all' || anim === 'dealer'
  useEffect(
    () => () => {
      clearTimeout(busyTimer.current)
      clearTimeout(revealTimer.current)
    },
    [],
  )

  const online = players.filter((p) => p.online)
  const bets = Object.fromEntries(Object.entries(choices).filter(([, c]) => typeof c === 'number')) as Record<string, number>
  const anyBet = Object.keys(bets).length > 0
  const everyoneDecided = online.length > 0 && online.every((p) => choices[p.id] !== undefined)

  function start() {
    if (!anyBet) return
    // Ne garde que les joueurs encore à table
    const seated = Object.fromEntries(Object.entries(bets).filter(([pid]) => players.some((p) => p.id === pid)))
    applied.current = false
    // Donne européenne : 2 cartes par joueur + 1 seule au croupier (sa 2e vient après le dernier joueur).
    const cards = 2 * Object.keys(seated).length + 1
    hold((cards - 1) * DEAL_GAP_MS + CARD_READY_MS + LOOK_MS, 'all')
    setGame((g) => deal(g, seated))
  }

  /** Joue une action et laisse le temps de voir la carte, puis marque une pause si le tour change. */
  function play(next: BjState, _drew?: boolean) {
    // Une carte est sortie ? (tirer, doubler, split, ou 2e carte d'une main splittée qui commence)
    const drew = cardCount(next) > cardCount(game)
    // Une main vient d'atteindre 21 : petit panneau, une fois la carte retournée
    const seat = game.seats[game.turn]
    const after = next.seats.find((x) => x.pid === seat?.pid)
    if (seat && after && count21(after.hands) > count21(seat.hands)) {
      const pid = seat.pid
      const i = after.hands.findIndex((h, k) => handValue(h.cards).total === 21 && handValue(seat.hands[k]?.cards ?? []).total !== 21)
      const title = after.hands.length > seat.hands.length ? 'SPLIT ! 21 !' : '21 !'
      clearTimeout(flashTimer.current)
      flashTimer.current = setTimeout(
        () =>
          setFlash({
            key: Date.now(),
            title,
            subtitle: `${nameOf(players, pid)} fait 21${after.hands.length > 1 ? ` sur sa main ${i + 1}` : ''}`,
            short: true,
            perPid: { [pid]: title },
          }),
        CARD_READY_MS,
      )
    }
    const turnChanged = next.phase !== game.phase || next.turn !== game.turn
    let ms = drew ? CARD_READY_MS + LOOK_MS : 300
    if (turnChanged) ms += TURN_PAUSE_MS
    if (next.phase !== 'playing') ms += LOOK_MS // petite pause avant que le croupier tire sa 2e carte
    // Seule la main qui vient de recevoir une carte reste masquée le temps de la retourner
    hold(ms, drew ? (game.seats[game.turn]?.pid ?? 'all') : 'pause', drew ? CARD_READY_MS : undefined)
    setGame(next)
  }

  function nextRound() {
    endRound()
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
    if (game.phase !== 'dealer' || busy) return
    if (dealerMustDraw(game)) {
      // Le total du croupier se met à jour dès que chaque carte est retournée
      hold(CARD_READY_MS + LOOK_MS, 'dealer', CARD_READY_MS)
      setGame(dealerDraw(game))
    } else setGame(settle(game))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, busy])

  // Règlement en gorgées, une seule fois par manche.
  useEffect(() => {
    if (game.phase !== 'settled' || busy || applied.current) return
    applied.current = true
    const byPlayer = new Map<string, { drink: number; win: number }>()
    for (const r of game.results) {
      const o = byPlayer.get(r.pid) ?? { drink: 0, win: 0 }
      o.drink += r.drink
      o.win += r.win
      byPlayer.set(r.pid, o)
    }
    applyRound([...byPlayer].map(([pid, o]) => ({ pid, ...o, reason: 'Blackjack' })))
    // Victoires : « GAGNÉ ! », « DOUBLE GAGNANT ! », « SPLIT GAGNANT ×2 ! », « BLACKJACK ! »…
    const combos = game.seats.flatMap((seat) => {
      const c = winCombo(seat, game.results)
      return c ? [{ pid: seat.pid, ...c }] : []
    })
    if (combos.length > 0) {
      const top = [...combos].sort((a, b) => b.rank - a.rank)[0]
      const subtitle = combos.map((c) => `${nameOf(players, c.pid)} distribue ${sipLabel(c.win)}`).join(' · ')
      setFlash({ key: Date.now(), title: top.title, subtitle, perPid: Object.fromEntries(combos.map((c) => [c.pid, c.title])) })
    }
  }, [game, busy, applyRound, players])

  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), flash.short ? 2000 : 3500)
    return () => clearTimeout(t)
  }, [flash])

  // Phase affichée : tant que les cartes bougent, on n'annonce pas encore le résultat.
  const phase = busy && game.phase === 'settled' ? 'dealer' : game.phase
  const turnSeat = phase === 'playing' ? game.seats[game.turn] : undefined

  /** Doubler / séparer ajoute une mise : seulement si les jetons la couvrent. */
  function allowedActions(pid: string): BjAction[] {
    const seat = game.seats.find((x) => x.pid === pid)
    const stock = stockOf(players.find((x) => x.id === pid) ?? { stock: 0 })
    if (!seat) return []
    const committed = seat.hands.reduce((sum, h) => sum + h.bet, 0)
    const extra = seat.hands[seat.active]?.bet ?? 0
    return legalActions(game, pid).filter((a) => (a === 'double' || a === 'split' ? committed + extra <= stock : true))
  }

  // --- Téléphones ---
  const views: Record<string, PhoneView> = {}
  for (const p of players) {
    const seat = game.seats.find((s) => s.pid === p.id)
    // Le chef de table pilote la partie depuis son téléphone.
    const isHost = p.id === host
    const extra: PhoneButton[] = []
    if (isHost && phase === 'betting' && anyBet) extra.push({ id: 'deal', label: '👑 Distribuer maintenant' })
    if (isHost && phase === 'playing' && turnSeat && turnSeat.pid !== p.id && !busy)
      extra.push({ id: 'skip', label: `👑 Passer le tour de ${nameOf(players, turnSeat.pid)}` })
    if (isHost && (phase === 'betting' || phase === 'settled')) extra.push({ id: 'lobby', label: '👑 Retour au salon' })
    if (phase === 'betting') {
      const mine = choices[p.id]
      const cap = betCap(p, maxBet)
      views[p.id] = {
        title: 'Faites vos mises',
        status:
          mine === undefined
            ? cap === 0
              ? 'Plus de jetons : rachète-en pour miser.'
              : `Combien de gorgées tu mises ? (jetons : ${stockOf(p)})`
            : mine === 'pass'
              ? 'Tu passes cette manche.'
              : `Mise : ${sipLabel(mine)}`,
        buttons: [
          ...Array.from({ length: cap }, (_, i) => ({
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
      views[p.id] = {
        title: 'Manche en cours',
        status: 'Tu joueras à la prochaine.',
        buttons: [...(isHost && phase === 'settled' ? [{ id: 'next', label: '👑 Manche suivante', tone: 'primary' as const }] : []), ...extra],
      }
      continue
    }
    const hand = seat.hands[phase === 'playing' && turnSeat?.pid === p.id ? seat.active : 0]
    const handLine = (h: BjHand, i: number) =>
      `${seat.hands.length > 1 ? `Main ${i + 1}` : 'Ta main'} : ${hidden(p.id) ? '…' : totalLabel(h.cards)} · 🍺 ${sipLabel(h.bet)} misée${h.bet > 1 ? 's' : ''}${h.doubled ? ' (doublée)' : ''}`
    const others = seat.hands.map(handLine)
    // Split : toutes les mains sur le téléphone, celle en cours mise en avant
    const myResults = game.results.filter((r) => r.pid === p.id)
    const splitHands =
      seat.hands.length > 1
        ? seat.hands.map((h, i) => ({
            label: `Main ${i + 1} · ${hidden(p.id) ? '…' : totalLabel(h.cards)} · 🍺 ${h.bet}${h.doubled ? ' (doublée)' : ''}`,
            cards: h.cards,
            active: phase === 'playing' && turnSeat?.pid === p.id && seat.active === i,
            note: phase === 'settled' && myResults[i] ? OUTCOME_LABEL[myResults[i].outcome] : undefined,
          }))
        : undefined
    if (phase === 'playing') {
      const mine = turnSeat?.pid === p.id
      views[p.id] = {
        title: mine ? (busy ? 'Regarde ta carte…' : 'À toi de jouer !') : `${nameOf(players, turnSeat?.pid ?? '')} joue…`,
        status: hidden(p.id) ? `Mise ${sipLabel(hand.bet)} · carte en route…` : `Total ${totalLabel(hand.cards)} · mise ${sipLabel(hand.bet)}`,
        cards: hand.cards,
        hands: splitHands,
        info: [`Croupier : ${game.dealer[0].rank}${game.dealer[0].suit}`, ...others],
        buttons: [
          ...(mine && !busy
            ? allowedActions(p.id).map((a) => ({ id: a, label: ACTION_LABEL[a], tone: a === 'stand' ? undefined : ('primary' as const) }))
            : []),
          ...extra,
        ],
        yourTurn: mine && !busy,
        celebrate: flash?.short ? flash.perPid[p.id] : undefined,
      }
      continue
    }
    const results = game.results.filter((r) => r.pid === p.id)
    const drink = results.reduce((s, r) => s + r.drink, 0)
    const win = results.reduce((s, r) => s + r.win, 0)
    views[p.id] = {
      title: phase === 'dealer' ? 'Le croupier joue…' : drink > win ? `Tu bois ${sipLabel(drink)}` : win > 0 ? `Tu distribues ${sipLabel(win)} !` : 'Égalité',
      status: phase === 'dealer' ? (hidden(p.id) ? 'Les cartes tombent…' : seat.hands.length > 1 ? 'Tes mains sont jouées.' : `Ton total : ${totalLabel(hand.cards)}`) : results.map((r) => OUTCOME_LABEL[r.outcome]).join(' · '),
      cards: hand.cards,
      hands: splitHands,
      info: [dealerHidden ? 'Croupier : …' : `Croupier : ${totalLabel(game.dealer)}`, ...others],
      buttons: isHost && phase === 'settled' ? [{ id: 'next', label: '👑 Manche suivante', tone: 'primary' }, ...extra] : extra,
      celebrate: phase === 'settled' || flash?.short ? flash?.perPid[p.id] : undefined,
    }
  }

  usePhoneViews('blackjack', views, (pid, action) => {
    if (pid === host) {
      if (action === 'lobby' && (game.phase === 'betting' || game.phase === 'settled')) return go('lobby')
      if (action === 'deal' && game.phase === 'betting') return start()
      if (action === 'skip' && game.phase === 'playing' && !busy) return play(standAll(game))
      if (action === 'next' && game.phase === 'settled' && !busy) return nextRound()
    }
    if (game.phase === 'betting') {
      if (action === 'pass') setChoices((c) => ({ ...c, [pid]: 'pass' }))
      const m = /^bet:(\d+)$/.exec(action)
      if (m) {
        const n = Number(m[1])
        if (n >= 1 && n <= betCap(players.find((x) => x.id === pid), maxBet)) setChoices((c) => ({ ...c, [pid]: n }))
      }
      return
    }
    if (game.phase === 'playing' && !busy && allowedActions(pid).includes(action as BjAction)) {
      const next = act(game, pid, action as BjAction)
      if (next === game) return
      if (action === 'double' || action === 'split') {
        const name = nameOf(players, pid)
        const seat = next.seats.find((x) => x.pid === pid)
        const bet = seat?.hands.reduce((sum, h) => sum + h.bet, 0) ?? 0
        setFlash({
          key: Date.now(),
          title: action === 'double' ? 'DOUBLE !' : 'SPLIT !',
          subtitle:
            action === 'double'
              ? `${name} double : une seule carte, ${sipLabel(bet)} en jeu`
              : `${name} sépare : ${seat?.hands.length ?? 2} mains, ${sipLabel(bet)} en jeu`,
          short: true,
          perPid: { [pid]: action === 'double' ? 'DOUBLE !' : 'SPLIT !' },
        })
      }
      play(next)
      return
    }
  })

  // --- Télé ---
  return (
    <div className={styles.layout}>
      <div className={`felt ${styles.table}`}>
        <div className={styles.dealer}>
          <p className={styles.label}>
            Croupier
            {game.dealer.length > 0 && (
              <>
                {' · '}
                {dealerHidden ? (
                  '…'
                ) : (
                  <b
                    key={`${game.dealer.length}-${handValue(game.dealer).total}`}
                    className={`${styles.dealerTotal} ${handValue(game.dealer).total > 21 ? styles.dealerBust : ''}`}
                  >
                    {phase === 'settled' || phase === 'dealer' ? handValue(game.dealer).total : totalLabel(game.dealer)}
                    {handValue(game.dealer).total > 21 ? ' SAUTÉ' : ''}
                  </b>
                )}
              </>
            )}
          </p>
          {/* Calcul en direct, carte par carte (place réservée pour que les cartes ne sautent pas) */}
          {game.dealer.length > 0 && (
            <p className={styles.dealerSum}>{game.dealer.length > 1 && !dealerHidden ? `${sumLine(game.dealer)} = ${handValue(game.dealer).total}` : '\u00a0'}</p>
          )}
          {game.dealer.length > 0 ? <CardRow
              cards={game.dealer}
              size="lg"
              baseDelay={game.seats.length * DEAL_GAP_MS}
              stagger={(game.seats.length + 1) * DEAL_GAP_MS}
            /> : <div className={styles.cardSlot}>21</div>}
          <p className={styles.rule}>2e carte du croupier après le dernier joueur · il tire jusqu’à 17 · Blackjack = distribue 1,5×</p>
        </div>

        <div className={styles.seats}>
          {phase === 'betting'
            ? players.map((p) => {
                const c = choices[p.id]
                return (
                  <div key={p.id} className={`${styles.seat} ${p.online ? '' : styles.offline}`} style={{ '--seat': p.color } as CSSProperties}>
                    <p className={styles.seatName}>{p.name}</p>
                    <p className={styles.seatStock}>
                      <ChipIcon /> <b className="num">{stockOf(p)}</b> jetons
                    </p>
                    <div className={styles.seatBet}>
                      {c === undefined ? (
                        <span className={styles.waiting}>{stockOf(p) === 0 ? 'PLUS DE JETONS…' : 'MISE…'}</span>
                      ) : c === 'pass' ? (
                        <span className="muted">passe</span>
                      ) : (
                        <BeerBet n={c} color={p.color} />
                      )}
                    </div>
                  </div>
                )
              })
            : game.seats.map((seat, seatIndex) => {
                const p = players.find((x) => x.id === seat.pid)
                const results = game.results.filter((r) => r.pid === seat.pid)
                const isTurn = turnSeat?.pid === seat.pid
                const natural = results.some((r) => r.outcome === 'blackjack')
                return (
                  <div
                    key={seat.pid}
                    className={`${styles.seat} ${isTurn ? styles.active : ''} ${natural ? styles.natural : ''}`}
                    style={{ '--seat': p?.color } as CSSProperties}
                  >
                    <p className={styles.seatName}>{p?.name ?? '?'}</p>
                    {seat.hands.map((h, i) => {
                      const bust = !hidden(seat.pid) && handValue(h.cards).total > 21
                      const handTurn = isTurn && seat.hands.length > 1 && seat.active === i
                      return (
                        <div key={i} className={`${styles.hand} ${handTurn ? styles.handActive : ''} ${bust ? styles.handBust : ''}`}>
                          <CardRow
                            cards={h.cards}
                            size={game.seats.length > 4 || seat.hands.length > 1 ? 'sm' : 'md'}
                            dimmed={bust}
                            baseDelay={i === 0 ? seatIndex * DEAL_GAP_MS : 0}
                            stagger={i === 0 ? (game.seats.length + 1) * DEAL_GAP_MS : undefined}
                          />
                          <div className={styles.seatBet}>
                            <span className={styles.total}>{hidden(seat.pid) ? '…' : phase === 'settled' ? handValue(h.cards).total : totalLabel(h.cards)}</span>
                            <BeerBet n={h.bet} size="sm" color={p?.color} />
                            {results[i] && (
                              <strong className={`${styles.outcome} ${styles[`out_${results[i].outcome}`]}`}>
                                {OUTCOME_LABEL[results[i].outcome]}
                                {results[i].outcome === 'win' && h.doubled ? ' ×2' : ''}
                              </strong>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
        </div>
      </div>

      <aside className={`panel ${styles.side}`}>
        {phase === 'betting' && (
          <>
            <h2>Faites vos mises</h2>
            <p className="muted">Sur vos téléphones : de 1 à {maxBet} gorgées, prises dans vos jetons. Perdu = tu bois ta mise. Gagné = tu la distribues.</p>
            <p className={styles.hostHint}>Les cartes partent quand tout le monde a misé, ou quand le chef 👑 le décide.</p>
          </>
        )}
        {phase === 'playing' && turnSeat && (
          <>
            <h2>À {nameOf(players, turnSeat.pid)} de jouer</h2>
            <p className="muted">Tirer, rester, doubler ou séparer, sur son téléphone.</p>
            <p className={styles.hostHint}>Absent ? Le chef 👑 peut passer son tour.</p>

          </>
        )}
        {phase === 'dealer' && <h2>Le croupier joue…</h2>}
        {phase === 'settled' && (
          <>
            <h2>{game.dealer.length === 2 && handValue(game.dealer).total === 21 ? 'Blackjack du croupier !' : 'Résultats'}</h2>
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
            <p className={styles.hostHint}>👑 Le chef lance la manche suivante depuis son téléphone.</p>
          </>
        )}
      </aside>
      {flash && <Celebration key={flash.key} title={flash.title} subtitle={flash.subtitle} short={flash.short} />}
    </div>
  )
}
