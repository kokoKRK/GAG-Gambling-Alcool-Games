import { useEffect, useState } from 'react'
import { betId, colorOf, settleBets, spin, type BetKind, type RouletteBet } from '../../games/roulette'
import { usePartyStore } from '../../store/partyStore'
import { playDeal, playWin } from '../../lib/sound'
import { PlayerRail } from '../PlayerRail'
import { TurnBanner } from '../TurnBanner'
import styles from './TableShared.module.css'
import local from './RouletteTable.module.css'

const QUICK: { kind: BetKind; label: string; value?: number }[] = [
  { kind: 'red', label: 'Rouge' },
  { kind: 'black', label: 'Noir' },
  { kind: 'odd', label: 'Impair' },
  { kind: 'even', label: 'Pair' },
  { kind: 'low', label: '1–18' },
  { kind: 'high', label: '19–36' },
  { kind: 'dozen', label: 'Douz. 1', value: 1 },
  { kind: 'dozen', label: 'Douz. 2', value: 2 },
  { kind: 'dozen', label: 'Douz. 3', value: 3 },
  { kind: 'column', label: 'Col. 1', value: 1 },
  { kind: 'column', label: 'Col. 2', value: 2 },
  { kind: 'column', label: 'Col. 3', value: 3 },
]

export function RouletteTable() {
  const players = usePartyStore((s) => s.players)
  const applyChipDelta = usePartyStore((s) => s.applyChipDelta)
  const setActiveGame = usePartyStore((s) => s.setActiveGame)
  const chipsPerSip = usePartyStore((s) => s.chipsPerSip)
  const setTurnPlayer = usePartyStore((s) => s.setTurnPlayer)
  const resolveSideBets = usePartyStore((s) => s.resolveSideBets)

  const [actorId, setActorId] = useState(players[0]?.id ?? '')
  const [amount, setAmount] = useState(25)
  const [bets, setBets] = useState<RouletteBet[]>([])
  const [result, setResult] = useState<{ number: number; color: string } | null>(null)
  const [spinning, setSpinning] = useState(false)
  const actor = players.find((p) => p.id === actorId)

  useEffect(() => {
    setTurnPlayer(actorId || null)
    return () => setTurnPlayer(null)
  }, [actorId, setTurnPlayer])

  function addBet(kind: BetKind, value?: number) {
    if (!actorId || amount <= 0) return
    setBets((b) => [...b, { id: betId(), playerId: actorId, kind, amount, value }])
  }

  function addStraight(n: number) {
    addBet('straight', n)
  }

  function doSpin() {
    if (!bets.length || spinning) return
    setSpinning(true)
    setResult(null)
    playDeal()
    window.setTimeout(() => {
      const res = spin()
      setResult(res)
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
    }, 1800)
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.top}>
        <button type="button" className={styles.link} onClick={() => setActiveGame('lobby')}>
          ← Lobby
        </button>
        <h1>Roulette</h1>
        <p className={styles.hint}>Européenne · 0 vert · {chipsPerSip} jetons ≈ 1 gorgée</p>
      </div>
      <PlayerRail />
      <TurnBanner name={actor?.name} hint="Place tes mises ou lance la bille" />

      <div className={`${styles.felt} ${local.wheelArea}`}>
        <div className={local.wheelWrap}>
          <div className={`${local.ball} ${spinning ? local.spin : ''}`} aria-hidden />
          <div className={`${local.marble} ${spinning ? local.marbleSpin : ''}`} aria-hidden />
        </div>
        <p className={`${local.result} ${result && !spinning ? local.pop : ''}`}>
          {result ? (
            <>
              <span className={local[`c_${result.color}` as 'c_red' | 'c_black' | 'c_green']}>
                {result.number}
              </span>
              <span> {result.color === 'red' ? 'rouge' : result.color === 'black' ? 'noir' : 'vert'}</span>
            </>
          ) : spinning ? (
            'La bille tourne…'
          ) : (
            'Placez vos jetons'
          )}
        </p>
      </div>

      <div className={styles.panel}>
        <label className={styles.betLabel}>
          Joueur
          <select value={actorId} onChange={(e) => setActorId(e.target.value)}>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.chips})
              </option>
            ))}
          </select>
        </label>
        <label className={styles.betLabel}>
          Mise
          <input
            type="number"
            min={5}
            step={5}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
        </label>
        <div className={local.quick}>
          {QUICK.map((q) => (
            <button key={q.label} type="button" onClick={() => addBet(q.kind, q.value)}>
              {q.label}
            </button>
          ))}
        </div>
        <div className={local.euro}>
          <button type="button" className={`${local.green} ${local.zero}`} onClick={() => addStraight(0)}>
            0
          </button>
          <div className={local.grid}>
            {Array.from({ length: 36 }, (_, i) => {
              const n = i + 1
              return (
                <button
                  key={n}
                  type="button"
                  className={local[colorOf(n)]}
                  onClick={() => addStraight(n)}
                >
                  {n}
                </button>
              )
            })}
          </div>
        </div>
        <p className={styles.hint}>{bets.length} mise(s) en attente</p>
        <div className={styles.actions}>
          <button type="button" onClick={() => setBets([])}>
            Vider
          </button>
          <button type="button" className={styles.primary} onClick={doSpin} disabled={!bets.length}>
            Lancer
          </button>
        </div>
      </div>
    </div>
  )
}
