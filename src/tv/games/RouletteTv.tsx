import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { usePartyStore } from '../../core/party'
import { betCap, sipLabel, stockOf } from '../../core/sips'
import {
  betKey,
  betLabel,
  colorOf,
  multiplier,
  parseBetKey,
  settleRoulette,
  spinWheel,
  WHEEL_ORDER,
  WIN_CAP,
  type PlacedBet,
  type RouletteBet,
  type RouletteOutcome,
} from '../../games/roulette'
import type { PhoneButton, PhoneView } from '../../remote/protocol'
import { usePhoneViews } from '../../remote/usePhoneViews'
import { hostId, nameOf, useSeated } from '../players'
import { BeerBet } from '../../ui/BeerBet'
import styles from './table.module.css'

type Phase = 'betting' | 'spinning' | 'result'

const SPIN_MS = 6000
const SEG = 360 / 37
const OUTSIDE: RouletteBet[] = [
  { kind: 'red' },
  { kind: 'black' },
  { kind: 'even' },
  { kind: 'odd' },
  { kind: 'low' },
  { kind: 'high' },
  { kind: 'dozen', d: 1 },
  { kind: 'dozen', d: 2 },
  { kind: 'dozen', d: 3 },
]

const toneOf = (bet: RouletteBet): PhoneButton['tone'] =>
  bet.kind === 'red' ? 'red' : bet.kind === 'black' ? 'black' : bet.kind === 'number' ? (colorOf(bet.n) as 'red' | 'black' | 'green') : undefined

export function RouletteTv() {
  const players = useSeated()
  const maxBet = usePartyStore((s) => s.settings.maxBet)
  const applyRound = usePartyStore((s) => s.applyRound)
  const endRound = usePartyStore((s) => s.endRound)
  const go = usePartyStore((s) => s.go)
  const [phase, setPhase] = useState<Phase>('betting')
  const [bets, setBets] = useState<PlacedBet[]>([])
  const [chip, setChip] = useState<Record<string, number>>({})
  const [picking, setPicking] = useState<Record<string, boolean>>({})
  const [ready, setReady] = useState<Record<string, boolean>>({})
  const [result, setResult] = useState<number | null>(null)
  const [outcomes, setOutcomes] = useState<RouletteOutcome[]>([])
  const [history, setHistory] = useState<number[]>([])
  const [rotation, setRotation] = useState(0)
  const rotationRef = useRef(0)
  const host = hostId(players)

  const chips = [1, 2, 5].filter((n) => n <= maxBet)
  const staked = (pid: string) => bets.filter((b) => b.pid === pid).reduce((s, b) => s + b.stake, 0)
  const capOf = (pid: string) => betCap(players.find((p) => p.id === pid), maxBet)
  const online = players.filter((p) => p.online)
  const allReady = online.length > 0 && online.every((p) => ready[p.id])

  function spin() {
    if (phase !== 'betting' || bets.length === 0) return
    const n = spinWheel()
    const idx = WHEEL_ORDER.indexOf(n)
    const prev = rotationRef.current
    const target = (((-idx * SEG - prev) % 360) + 360) % 360
    const next = prev + 360 * 6 + target
    rotationRef.current = next
    setRotation(next)
    setResult(n)
    setPhase('spinning')
  }

  function nextRound() {
    endRound()
    setBets([])
    setReady({})
    setPicking({})
    setOutcomes([])
    setPhase('betting')
  }

  useEffect(() => {
    if (phase !== 'betting' || !allReady || bets.length === 0) return
    const t = setTimeout(spin, 1200)
    return () => clearTimeout(t)
  })

  useEffect(() => {
    if (phase !== 'spinning' || result === null) return
    const t = setTimeout(() => {
      const out = settleRoulette(bets, result)
      setOutcomes(out)
      setHistory((h) => [result, ...h].slice(0, 12))
      const label = `Roulette : ${result} ${result === 0 ? 'vert' : colorOf(result) === 'red' ? 'rouge' : 'noir'}`
      applyRound(out.map((o) => ({ pid: o.pid, drink: o.drink, win: o.win, reason: label })))
      setPhase('result')
    }, SPIN_MS)
    return () => clearTimeout(t)
  }, [phase, result, bets, applyRound])

  function place(pid: string, bet: RouletteBet) {
    const stake = Math.min(chip[pid] ?? 1, capOf(pid) - staked(pid))
    if (stake <= 0) return
    setReady((r) => ({ ...r, [pid]: false }))
    setBets((list) => {
      const key = betKey(bet)
      const existing = list.find((b) => b.pid === pid && betKey(b.bet) === key)
      if (existing) return list.map((b) => (b === existing ? { ...b, stake: b.stake + stake } : b))
      return [...list, { pid, bet, stake }]
    })
  }

  // --- Téléphones ---
  const views: Record<string, PhoneView> = {}
  for (const p of players) {
    const mine = bets.filter((b) => b.pid === p.id)
    const total = staked(p.id)
    // Le chef de table pilote la partie depuis son téléphone.
    const isHost = p.id === host
    const extra: PhoneButton[] = []
    if (isHost && phase === 'betting' && bets.length > 0) extra.push({ id: 'spin', label: '👑 Lancer la bille' })
    if (isHost && phase !== 'spinning') extra.push({ id: 'lobby', label: '👑 Retour au salon' })
    if (phase === 'betting') {
      const myChip = chip[p.id] ?? 1
      const cap = capOf(p.id)
      const full = total >= cap
      if (picking[p.id]) {
        views[p.id] = {
          title: 'Numéro plein (×5)',
          status: `${myChip} par clic · misé 🍺 ${total}/${cap}`,
          layout: 'grid',
          buttons: [
            ...Array.from({ length: 37 }, (_, n) => ({ id: `bet:number-${n}`, label: String(n), tone: toneOf({ kind: 'number', n }), disabled: full })),
            { id: 'back', label: '← Retour' },
          ],
        }
        continue
      }
      views[p.id] = {
        title: 'Faites vos jeux',
        status:
          cap === 0
            ? 'Plus de jetons : rachète-en pour miser.'
            : `Misé 🍺 ${total}/${cap} gorgées (jetons : ${stockOf(p)})${ready[p.id] ? ' · prêt ✓' : ''}`,
        info: mine.map((b) => `${betLabel(b.bet)} : 🍺 ${sipLabel(b.stake)}`),
        buttons: [
          ...chips.map((n) => ({ id: `chip:${n}`, label: String(n), tone: 'chip' as const, active: n === myChip })),
          ...OUTSIDE.map((b) => ({ id: `bet:${betKey(b)}`, label: `${betLabel(b)} ×${multiplier(b)}`, tone: toneOf(b), disabled: full })),
          { id: 'numbers', label: 'Numéro plein… ×5', disabled: full },
          { id: 'clear', label: 'Annuler mes mises', tone: 'danger', disabled: mine.length === 0 },
          { id: 'ready', label: mine.length ? 'Rien ne va plus ✓' : 'Je passe', tone: 'primary', active: ready[p.id] },
          ...extra,
        ],
        yourTurn: !ready[p.id],
      }
      continue
    }
    if (phase === 'spinning') {
      views[p.id] = { title: 'La bille tourne…', info: mine.map((b) => `${betLabel(b.bet)} : 🍺 ${sipLabel(b.stake)}`), buttons: [] }
      continue
    }
    const o = outcomes.find((x) => x.pid === p.id)
    views[p.id] = {
      title: !o ? `Sorti : ${result}` : o.win > 0 ? `Tu distribues ${sipLabel(o.win)} !` : `Tu bois ${sipLabel(o.drink)}`,
      status: `Sorti : ${result} ${result === 0 ? 'vert' : colorOf(result ?? 0) === 'red' ? 'rouge' : 'noir'}`,
      info: o && o.win > 0 && o.drink > 0 ? [`Et tu bois ${sipLabel(o.drink)} pour tes mises perdues.`] : undefined,
      buttons: isHost ? [{ id: 'next', label: '👑 Tour suivant', tone: 'primary' }, ...extra] : extra,
    }
  }

  usePhoneViews('roulette', views, (pid, action) => {
    if (pid === host) {
      if (action === 'lobby' && phase !== 'spinning') return go('lobby')
      if (action === 'spin') return spin()
      if (action === 'next' && phase === 'result') return nextRound()
    }
    if (phase !== 'betting') return
    if (action === 'numbers') return setPicking((s) => ({ ...s, [pid]: true }))
    if (action === 'back') return setPicking((s) => ({ ...s, [pid]: false }))
    if (action === 'clear') {
      setBets((list) => list.filter((b) => b.pid !== pid))
      return setReady((r) => ({ ...r, [pid]: false }))
    }
    if (action === 'ready') return setReady((r) => ({ ...r, [pid]: !r[pid] }))
    const c = /^chip:(\d+)$/.exec(action)
    if (c) return setChip((s) => ({ ...s, [pid]: Number(c[1]) }))
    if (action.startsWith('bet:')) {
      const bet = parseBetKey(action.slice(4))
      if (bet) {
        place(pid, bet)
        if (bet.kind === 'number') setPicking((s) => ({ ...s, [pid]: false }))
      }
    }
  })

  // --- Télé ---
  const dotsFor = (bet: RouletteBet) =>
    bets
      .filter((b) => betKey(b.bet) === betKey(bet))
      .map((b) => (
        <BeerBet
          key={b.pid}
          n={b.stake}
          size="xs"
          
          color={players.find((p) => p.id === b.pid)?.color}
          label={`${nameOf(players, b.pid)} : ${b.stake}`}
        />
      ))

  return (
    <div className={styles.layout}>
      <div className={`felt ${styles.table} ${styles.rouletteTable}`}>
        <div className={styles.wheelBox}>
          <div className={styles.pointer} aria-hidden />
          <Wheel rotation={rotation} />
          {phase === 'result' && result !== null && (
            <div className={`${styles.resultBadge} ${styles[`n_${colorOf(result)}`]}`}>{result}</div>
          )}
        </div>
        <div className={styles.board}>
          <div className={styles.numbers}>
            <div className={`${styles.cell} ${styles.zero} ${styles.n_green}`}>
              0<span className={styles.dots}>{dotsFor({ kind: 'number', n: 0 })}</span>
            </div>
            {Array.from({ length: 36 }, (_, i) => {
              // Disposition casino : 3 rangées, 12 colonnes
              const col = Math.floor(i / 3)
              const row = 2 - (i % 3)
              const n = i + 1
              return (
                <div
                  key={n}
                  className={`${styles.cell} ${styles[`n_${colorOf(n)}`]} ${phase === 'result' && result === n ? styles.hit : ''}`}
                  style={{ gridColumn: col + 2, gridRow: row + 1 } as CSSProperties}
                >
                  {n}
                  <span className={styles.dots}>{dotsFor({ kind: 'number', n })}</span>
                </div>
              )
            })}
          </div>
          <div className={styles.outside}>
            {OUTSIDE.map((b) => (
              <div key={betKey(b)} className={`${styles.cell} ${b.kind === 'red' ? styles.n_red : b.kind === 'black' ? styles.n_black : ''}`}>
                {betLabel(b)}
                <span className={styles.dots}>{dotsFor(b)}</span>
              </div>
            ))}
          </div>
          {history.length > 0 && (
            <p className={styles.history}>
              Derniers :{' '}
              {history.map((n, i) => (
                <span key={i} className={`${styles.histNum} ${styles[`n_${colorOf(n)}`]}`}>
                  {n}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>

      <aside className={`panel ${styles.side}`}>
        {phase === 'betting' && (
          <>
            <h2>Faites vos jeux</h2>
            <p className="muted">
              Jusqu’à {maxBet} gorgées par tour. Chances simples ×1, douzaines ×2, plein ×5 (gains plafonnés à {WIN_CAP}).
            </p>
            <ul className={styles.results}>
              {players.map((p) => (
                <li key={p.id} className={p.online ? '' : styles.offline}>
                  <strong>{p.name}</strong> {staked(p.id) > 0 ? <BeerBet n={staked(p.id)} size="sm" color={p.color} /> : <span className="muted">—</span>} {ready[p.id] ? '✓' : ''}
                </li>
              ))}
            </ul>
            <p className={styles.hostHint}>La bille part quand tout le monde a dit « Rien ne va plus », ou quand le chef 👑 la lance.</p>
          </>
        )}
        {phase === 'spinning' && <h2>Rien ne va plus !</h2>}
        {phase === 'result' && result !== null && (
          <>
            <h2>
              Le {result} {result === 0 ? 'vert' : colorOf(result) === 'red' ? 'rouge' : 'noir'} !
            </h2>
            <ul className={styles.results}>
              {outcomes.map((o) => (
                <li key={o.pid}>
                  <strong>{nameOf(players, o.pid)}</strong> {o.drink > 0 && <span className={styles.drink}>boit {o.drink}</span>}{' '}
                  {o.win > 0 && <span className={styles.win}>distribue {o.win}</span>}
                </li>
              ))}
            </ul>
            <p className={styles.hostHint}>👑 Le chef lance le tour suivant depuis son téléphone.</p>
          </>
        )}
      </aside>
    </div>
  )
}

function Wheel({ rotation }: { rotation: number }) {
  const r = 100
  return (
    <svg viewBox="-110 -110 220 220" className={styles.wheel} style={{ transform: `rotate(${rotation}deg)`, transitionDuration: `${SPIN_MS}ms` }} aria-hidden>
      <circle r="108" fill="#4a2a72" />
      {WHEEL_ORDER.map((n, i) => {
        const a0 = ((i - 0.5) * SEG - 90) * (Math.PI / 180)
        const a1 = ((i + 0.5) * SEG - 90) * (Math.PI / 180)
        const fill = n === 0 ? '#2e9a7a' : colorOf(n) === 'red' ? '#d9466b' : '#2a2036'
        const mid = (i * SEG - 90) * (Math.PI / 180)
        return (
          <g key={n}>
            <path d={`M0 0 L${r * Math.cos(a0)} ${r * Math.sin(a0)} A${r} ${r} 0 0 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)} Z`} fill={fill} stroke="#ffd3a8" strokeWidth="0.4" />
            <text
              x={86 * Math.cos(mid)}
              y={86 * Math.sin(mid)}
              fill="#f4ecdc"
              fontSize="9"
              fontWeight="800"
              style={{ fontFamily: 'var(--font-num)' }}
              textAnchor="middle"
              dominantBaseline="central"
              transform={`rotate(${i * SEG} ${86 * Math.cos(mid)} ${86 * Math.sin(mid)})`}
            >
              {n}
            </text>
          </g>
        )
      })}
      <circle r="62" fill="#7a4fa8" stroke="#ffd3a8" strokeWidth="1.5" />
      <circle r="18" fill="#ffd3a8" />
    </svg>
  )
}
