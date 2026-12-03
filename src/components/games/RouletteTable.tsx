import { useEffect, useMemo, useState } from 'react'
import {
  betId,
  colorOf,
  settleBets,
  spin,
  type BetKind,
  type RouletteBet,
} from '../../games/roulette'
import { CURRENCY } from '../../shop/catalog'
import { usePartyStore } from '../../store/partyStore'
import { playDeal, playWin } from '../../lib/sound'
import { PlayerRail } from '../PlayerRail'
import { TurnBanner } from '../TurnBanner'
import styles from './RouletteTable.module.css'

/** Grille européenne : 3 rangées (bas=col1, mid=col2, haut=col3). */
const COLS: number[][] = [
  [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34],
  [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
  [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
]

type SpotKey = string

function spotKey(kind: BetKind, value?: number): SpotKey {
  return value === undefined ? kind : `${kind}:${value}`
}

export function RouletteTable() {
  const players = usePartyStore((s) => s.players)
  const applyChipDelta = usePartyStore((s) => s.applyChipDelta)
  const setActiveGame = usePartyStore((s) => s.setActiveGame)
  const chipsPerSip = usePartyStore((s) => s.chipsPerSip)
  const setTurnPlayer = usePartyStore((s) => s.setTurnPlayer)
  const resolveSideBets = usePartyStore((s) => s.resolveSideBets)
  const setFocusPlayer = usePartyStore((s) => s.setFocusPlayer)

  const [actorId, setActorId] = useState(players[0]?.id ?? '')
  const [amount, setAmount] = useState(25)
  const [bets, setBets] = useState<RouletteBet[]>([])
  const [history, setHistory] = useState<number[]>([])
  const [result, setResult] = useState<{ number: number; color: string } | null>(null)
  const [spinning, setSpinning] = useState(false)

  const actor = players.find((p) => p.id === actorId)

  useEffect(() => {
    setTurnPlayer(actorId || null)
    if (actorId) setFocusPlayer(actorId)
    return () => setTurnPlayer(null)
  }, [actorId, setTurnPlayer, setFocusPlayer])

  const chipsBySpot = useMemo(() => {
    const map = new Map<SpotKey, { playerId: string; color: string; name: string; total: number }[]>()
    for (const bet of bets) {
      const key = spotKey(bet.kind, bet.value)
      const p = players.find((x) => x.id === bet.playerId)
      if (!p) continue
      const list = map.get(key) ?? []
      const existing = list.find((c) => c.playerId === p.id)
      if (existing) existing.total += bet.amount
      else list.push({ playerId: p.id, color: p.color, name: p.name, total: bet.amount })
      map.set(key, list)
    }
    return map
  }, [bets, players])

  function place(kind: BetKind, value?: number) {
    if (!actorId || amount <= 0 || spinning) return
    setBets((b) => [...b, { id: betId(), playerId: actorId, kind, amount, value }])
  }

  function ChipStack({ spot }: { spot: SpotKey }) {
    const stack = chipsBySpot.get(spot)
    if (!stack?.length) return null
    return (
      <span className={styles.chipStack} aria-hidden>
        {stack.slice(0, 4).map((c, i) => (
          <span
            key={c.playerId}
            className={styles.chip}
            style={{ background: c.color, zIndex: i + 1, transform: `translate(${i * 4}px, ${-i * 3}px)` }}
            title={`${c.name}: ${c.total}`}
          >
            {c.name.slice(0, 1)}
          </span>
        ))}
      </span>
    )
  }

  function doSpin() {
    if (!bets.length || spinning) return
    setSpinning(true)
    setResult(null)
    playDeal()
    window.setTimeout(() => {
      const res = spin()
      setResult(res)
      setHistory((h) => [res.number, ...h].slice(0, 8))
      const settled = settleBets(bets, res, chipsPerSip)
      for (const s of settled) {
        if (s.delta !== 0) {
          applyChipDelta(
            s.playerId,
            s.delta,
            s.delta < 0 ? `Roulette — bois ${s.sips} gorgée(s)` : 'Roulette gagnée',
          )
        }
        if (s.delta > 0) playWin()
      }
      resolveSideBets((b) => b.offerId === 'bet-roulette-rouge', res.color === 'red')
      setBets([])
      setSpinning(false)
    }, 2200)
  }

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <button type="button" className={styles.link} onClick={() => setActiveGame('lobby')}>
          ← Lobby
        </button>
        <h1 className={styles.title}>ROULETTE!</h1>
        <div className={styles.history} aria-label="Historique">
          {history.map((n, i) => (
            <span key={`${n}-${i}`} className={styles[`h_${colorOf(n)}` as 'h_red' | 'h_black' | 'h_green']}>
              {n}
            </span>
          ))}
        </div>
      </div>

      <PlayerRail />
      <TurnBanner name={actor?.name} hint="Pose tes jetons sur le tapis" />

      <div className={styles.wallets}>
        {players.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`${styles.walletCard} ${p.id === actorId ? styles.walletActive : ''}`}
            onClick={() => setActorId(p.id)}
          >
            <span className={styles.wDot} style={{ background: p.color }} />
            <strong>{p.name}</strong>
            <span>
              {p.coins} {CURRENCY}
            </span>
            <span className={styles.wMuted}>{p.chips} jetons table</span>
          </button>
        ))}
      </div>

      <div className={styles.stage}>
        <div className={styles.wheelZone}>
          <div className={`${styles.wheel} ${spinning ? styles.spinning : ''}`} />
          <div className={`${styles.marble} ${spinning ? styles.marbleGo : ''}`} />
          <p className={`${styles.result} ${result && !spinning ? styles.pop : ''}`}>
            {spinning
              ? 'La bille tourne…'
              : result
                ? `${result.number} · ${result.color === 'red' ? 'rouge' : result.color === 'black' ? 'noir' : 'vert'}`
                : 'Misez'}
          </p>
        </div>

        <div className={styles.felt}>
          <div className={styles.board}>
            <button type="button" className={`${styles.zero} ${styles.cell}`} onClick={() => place('straight', 0)}>
              0
              <ChipStack spot={spotKey('straight', 0)} />
            </button>

            <div className={styles.numbers}>
              {[2, 1, 0].map((colIdx) => (
                <div key={colIdx} className={styles.row}>
                  {COLS[colIdx].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`${styles.cell} ${styles[colorOf(n)]}`}
                      onClick={() => place('straight', n)}
                    >
                      {n}
                      <ChipStack spot={spotKey('straight', n)} />
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`${styles.cell} ${styles.outside}`}
                    onClick={() => place('column', colIdx + 1)}
                  >
                    2:1
                    <ChipStack spot={spotKey('column', colIdx + 1)} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.dozens}>
            {(
              [
                ['dozen', 1, '1re douzaine'],
                ['dozen', 2, '2e douzaine'],
                ['dozen', 3, '3e douzaine'],
              ] as const
            ).map(([kind, value, label]) => (
              <button key={label} type="button" className={styles.outBtn} onClick={() => place(kind, value)}>
                {label}
                <ChipStack spot={spotKey(kind, value)} />
              </button>
            ))}
          </div>

          <div className={styles.chances}>
            <button type="button" className={styles.outBtn} onClick={() => place('low')}>
              1 à 18
              <ChipStack spot={spotKey('low')} />
            </button>
            <button type="button" className={styles.outBtn} onClick={() => place('even')}>
              PAIR
              <ChipStack spot={spotKey('even')} />
            </button>
            <button type="button" className={`${styles.outBtn} ${styles.diamondRed}`} onClick={() => place('red')}>
              <ChipStack spot={spotKey('red')} />
            </button>
            <button type="button" className={`${styles.outBtn} ${styles.diamondBlack}`} onClick={() => place('black')}>
              <ChipStack spot={spotKey('black')} />
            </button>
            <button type="button" className={styles.outBtn} onClick={() => place('odd')}>
              IMPAIR
              <ChipStack spot={spotKey('odd')} />
            </button>
            <button type="button" className={styles.outBtn} onClick={() => place('high')}>
              19 à 36
              <ChipStack spot={spotKey('high')} />
            </button>
          </div>
        </div>
      </div>

      <div className={styles.controls}>
        <label>
          Mise
          <input
            type="number"
            min={5}
            step={5}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
        </label>
        <button type="button" onClick={() => setBets([])} disabled={spinning}>
          Vider le tapis
        </button>
        <button type="button" className={styles.spinBtn} onClick={doSpin} disabled={!bets.length || spinning}>
          Lancer la bille
        </button>
        <span className={styles.hint}>{bets.length} mise(s) · jetons colorés = joueurs</span>
      </div>
    </div>
  )
}
