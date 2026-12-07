import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  betId,
  colorOf,
  selectionWins,
  settleBets,
  spin,
  toSelection,
  type BetKind,
  type RouletteBet,
  type RouletteColor,
} from '../../games/roulette'
import { CURRENCY as GAG_CURRENCY } from '../../shop/catalog'
import { GORGE_CHIPS, gorgeLabel } from '../../lib/tvEconomy'
import { usePhoneViews } from '../../remote/usePhoneViews'
import type { PhoneButton, PhoneView } from '../../remote/protocol'
import { isTvMode } from '../../lib/tvMode'
import { usePartyStore, type Player } from '../../store/partyStore'
import { useAuthStore } from '../../store/authStore'
import { useMatchStore, type MatchPhase } from '../../store/matchStore'
import { useRoomStore } from '../../store/roomStore'
import { playDeal, playWin } from '../../lib/sound'
import { applyWallets, parseWallets, withWallets } from '../../lib/walletSync'
import { TurnBanner } from '../TurnBanner'
import { CasinoChip, ChipStack, CHIP_VALUE_COLORS } from '../CasinoChip'
import { SipGiftBar } from '../SipGiftBar'
import styles from './TableShared.module.css'
import local from './RouletteTable.module.css'

/* -------------------------------------------------------------------------- */
/* Constantes                                                                  */
/* -------------------------------------------------------------------------- */

/** Ordre des poches sur le cylindre européen (sens horaire, 0 en haut). */
const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const

const STEP = 360 / WHEEL_ORDER.length
const SPIN_MS = 5200
const SPIN_MS_REDUCED = 450
const DENOMS_GAG = [5, 10, 25, 50, 100] as const
/** Mode TV : banque de 15 gorgées → jetons 1 / 2 / 5. */
const TV = isTvMode()
const DENOMS: readonly number[] = TV ? GORGE_CHIPS : DENOMS_GAG
const CURRENCY = TV ? 'gorgées' : GAG_CURRENCY
const HISTORY_MAX = 12

const COLOR_LABEL: Record<RouletteColor, string> = { red: 'rouge', black: 'noir', green: 'vert' }

const DOZENS: { value: 1 | 2 | 3; label: string }[] = [
  { value: 1, label: '1re douzaine' },
  { value: 2, label: '2e douzaine' },
  { value: 3, label: '3e douzaine' },
]

type Outside = { kind: BetKind; label: string; diamond?: 'red' | 'black' }
const OUTSIDE: Outside[] = [
  { kind: 'low', label: '1 à 18' },
  { kind: 'even', label: 'PAIR' },
  { kind: 'red', label: 'Rouge', diamond: 'red' },
  { kind: 'black', label: 'Noir', diamond: 'black' },
  { kind: 'odd', label: 'IMPAIR' },
  { kind: 'high', label: '19 à 36' },
]

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

const cellKey = (kind: BetKind, value?: number) => (value === undefined ? kind : `${kind}:${value}`)

function polar(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180
  return [100 + r * Math.sin(a), 100 - r * Math.cos(a)]
}

const f = (n: number) => n.toFixed(2)

/** Précalcul des poches du cylindre (SVG). */
const POCKETS = WHEEL_ORDER.map((n, i) => {
  const a0 = (i - 0.5) * STEP
  const a1 = (i + 0.5) * STEP
  const [x0, y0] = polar(66, a0)
  const [x1, y1] = polar(90, a0)
  const [x2, y2] = polar(90, a1)
  const [x3, y3] = polar(66, a1)
  const d = `M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)} A90 90 0 0 1 ${f(x2)} ${f(y2)} L${f(x3)} ${f(y3)} A66 66 0 0 0 ${f(x0)} ${f(y0)} Z`
  const [tx, ty] = polar(77.5, i * STEP)
  return { n, i, d, tx, ty, rot: i * STEP, color: colorOf(n) }
})

function describeBet(kind: BetKind, value?: number): string {
  switch (kind) {
    case 'straight':
      return `Plein ${value}`
    case 'red':
      return 'Rouge'
    case 'black':
      return 'Noir'
    case 'odd':
      return 'Impair'
    case 'even':
      return 'Pair'
    case 'low':
      return 'Manque, 1 à 18'
    case 'high':
      return 'Passe, 19 à 36'
    case 'dozen':
      return value === 1 ? '1re douzaine' : `${value}e douzaine`
    case 'column':
      return `Colonne ${value}`
  }
}

const initialOf = (p: Player) => (p.name.trim().charAt(0) || '?').toUpperCase()
const pcStyle = (color: string) => ({ '--pc': color }) as CSSProperties

interface Settled {
  playerId: string
  delta: number
  sips: number
}

function remoteBets(value: unknown): RouletteBet[] {
  if (!Array.isArray(value)) return []
  return value.filter((bet): bet is RouletteBet => {
    if (!bet || typeof bet !== 'object') return false
    const row = bet as Partial<RouletteBet>
    return (
      typeof row.id === 'string' &&
      typeof row.playerId === 'string' &&
      typeof row.kind === 'string' &&
      typeof row.amount === 'number' &&
      (row.value === undefined || typeof row.value === 'number')
    )
  })
}

/* -------------------------------------------------------------------------- */
/* Composant                                                                   */
/* -------------------------------------------------------------------------- */

export function RouletteTable() {
  const players = usePartyStore((s) => s.players)
  const applyChipDelta = usePartyStore((s) => s.applyChipDelta)
  const setScreen = usePartyStore((s) => s.setScreen)
  const setTurnPlayer = usePartyStore((s) => s.setTurnPlayer)
  const resolveSideBets = usePartyStore((s) => s.resolveSideBets)
  const room = useRoomStore((s) => s.room)
  const user = useAuthStore((s) => s.user)
  const matchGame = useMatchStore((s) => s.game)
  const matchState = useMatchStore((s) => s.state)
  const connectMatch = useMatchStore((s) => s.connect)
  const disconnectMatch = useMatchStore((s) => s.disconnect)
  const patchMatch = useMatchStore((s) => s.patch)

  const [actorId, setActorId] = useState(players[0]?.id ?? '')
  const [amount, setAmount] = useState<number>(TV ? 1 : 25)
  const betsRef = useRef<RouletteBet[]>([])
  const phoneAmount = useRef<Record<string, number>>({})
  const [, bumpPhones] = useState(0)
  // en ligne : on mise toujours avec son propre compte
  const [bets, setBets] = useState<RouletteBet[]>([])
  const [result, setResult] = useState<{ number: number; color: RouletteColor } | null>(null)
  const [history, setHistory] = useState<number[]>([])
  const [lastRound, setLastRound] = useState<Settled[]>([])
  const [notice, setNotice] = useState('')
  const [spinning, setSpinning] = useState(false)

  // Animation (angles cumulés pour que la roue ne "rembobine" jamais)
  const [wheelAngle, setWheelAngle] = useState(0)
  const [ballAngle, setBallAngle] = useState(0)
  const [ballIn, setBallIn] = useState(true)
  const [spinMs, setSpinMs] = useState(SPIN_MS)
  const timer = useRef<number | undefined>(undefined)
  const dropTimer = useRef<number | undefined>(undefined)
  const spinId = useRef<string | null>(null)

  const onlineRoulette = Boolean(room && matchGame === 'roulette')
  const selfId = user?.id ?? null
  const actor =
    players.find((p) => p.id === (onlineRoulette && selfId ? selfId : actorId)) ?? players[0]
  const effectiveActorId = actor?.id ?? ''
  const isHost = Boolean(room && user && room.host_id === user.id)

  useEffect(() => {
    if (!room) {
      disconnectMatch()
      return
    }
    void connectMatch(room.id, room.host_id === user?.id, 'roulette')
    return () => disconnectMatch()
  }, [room, user?.id, connectMatch, disconnectMatch])

  useEffect(() => {
    if (!onlineRoulette) return
    const nextBets = remoteBets(matchState.bets)
    const resultNumber =
      typeof matchState.resultNumber === 'number' &&
      Number.isInteger(matchState.resultNumber) &&
      matchState.resultNumber >= 0 &&
      matchState.resultNumber <= 36
        ? matchState.resultNumber
        : null
    const nextSpinning = matchState.spinning === true
    const nextSpinId = typeof matchState.spinId === 'string' ? matchState.spinId : null
    betsRef.current = nextBets
    setBets(nextBets)
    setSpinning(nextSpinning)
    setResult(
      resultNumber === null ? null : { number: resultNumber, color: colorOf(resultNumber) },
    )
    if (nextSpinning && nextSpinId && nextSpinId !== spinId.current) {
      spinId.current = nextSpinId
      if (!isHost) playDeal()
    }
    const wallets = parseWallets(matchState.wallets)
    if (wallets) applyWallets(wallets)
  }, [onlineRoulette, matchState, isHost])

  function syncOnline(
    nextBets: RouletteBet[],
    resultNumber: number | null,
    isSpinning: boolean,
    phase: MatchPhase,
  ) {
    if (!onlineRoulette) return
    void patchMatch(
      phase,
      withWallets({
        bets: nextBets,
        resultNumber,
        spinning: isSpinning,
        spinId: spinId.current,
      }),
    )
  }

  useEffect(() => {
    setTurnPlayer(effectiveActorId || null)
    return () => setTurnPlayer(null)
  }, [effectiveActorId, setTurnPlayer])

  // Le règlement (timer) est volontairement conservé si l'on quitte la table : la manche se termine.
  useEffect(() => () => window.clearTimeout(dropTimer.current), [])

  /** Jetons posés sur la table, par joueur. */
  const staked = useMemo(() => {
    const m = new Map<string, number>()
    for (const b of bets) m.set(b.playerId, (m.get(b.playerId) ?? 0) + b.amount)
    return m
  }, [bets])

  /** Pour chaque case : mises agrégées par joueur (ordre des joueurs). */
  const stacks = useMemo(() => {
    const raw = new Map<string, Map<string, number>>()
    for (const b of bets) {
      const k = cellKey(b.kind, b.value)
      const inner = raw.get(k) ?? new Map<string, number>()
      inner.set(b.playerId, (inner.get(b.playerId) ?? 0) + b.amount)
      raw.set(k, inner)
    }
    const out = new Map<string, { player: Player; amount: number }[]>()
    for (const [k, inner] of raw) {
      const list: { player: Player; amount: number }[] = []
      for (const p of players) {
        const a = inner.get(p.id)
        if (a) list.push({ player: p, amount: a })
      }
      out.set(k, list)
    }
    return out
  }, [bets, players])

  const hasBets = bets.length > 0
  const winNumber = !spinning && result ? result.number : null

  function isWinningCell(kind: BetKind, value?: number) {
    if (winNumber === null) return false
    return selectionWins(toSelection({ kind, value }), winNumber)
  }

  function addBet(kind: BetKind, value?: number, who: Player | undefined = actor, amt: number = amount) {
    if (spinning || !who) return false
    // betsRef : plusieurs téléphones peuvent miser dans le même instant
    const current = betsRef.current
    const stakedNow = current.filter((b) => b.playerId === who.id).reduce((sum, b) => sum + b.amount, 0)
    const available = who.coins - stakedNow
    if (amt <= 0) return false
    if (amt > available) {
      setNotice(
        available > 0
          ? `${who.name} n’a plus que ${available} ${CURRENCY} disponibles.`
          : `${who.name} n’a plus de ${CURRENCY} à miser.`,
      )
      return false
    }
    setNotice('')
    setLastRound([])
    const next = [...current, { id: betId(), playerId: who.id, kind, amount: amt, value }]
    betsRef.current = next
    setBets(next)
    syncOnline(next, result?.number ?? null, false, 'betting')
    return true
  }

  function undo(who: Player | undefined = actor) {
    if (spinning || !who) return
    const current = betsRef.current
    let next = current
    for (let i = current.length - 1; i >= 0; i--) {
      if (current[i].playerId === who.id) {
        next = current.filter((_, j) => j !== i)
        break
      }
    }
    betsRef.current = next
    setBets(next)
    syncOnline(next, result?.number ?? null, false, 'betting')
    setNotice('')
  }

  function clearAll() {
    if (spinning) return
    betsRef.current = []
    setBets([])
    syncOnline([], result?.number ?? null, false, 'betting')
    setNotice('')
  }

  function doSpin() {
    const snapshot = betsRef.current
    if (!snapshot.length || spinning || (onlineRoulette && !isHost)) return
    const res = spin()
    const reduce =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ms = reduce ? SPIN_MS_REDUCED : SPIN_MS

    // Cible : la bille doit finir exactement dans la poche du numéro tiré.
    const idx = WHEEL_ORDER.indexOf(res.number as (typeof WHEEL_ORDER)[number])
    const nextWheel = wheelAngle + 360 * 3
    const absoluteTarget = nextWheel + idx * STEP
    const delta = (((absoluteTarget - ballAngle) % 360) + 360) % 360
    const nextBall = ballAngle + delta - 360 * 6

    setSpinMs(ms)
    setSpinning(true)
    setResult(null)
    setNotice('')
    setLastRound([])
    setBallIn(false) // la bille quitte sa poche et rejoint la piste
    spinId.current = crypto.randomUUID()
    syncOnline(snapshot, res.number, true, 'playing')
    playDeal()
    requestAnimationFrame(() => {
      setWheelAngle(nextWheel)
      setBallAngle(nextBall)
    })
    // La bille retombe dans sa poche juste avant l'arrêt de la roue.
    dropTimer.current = window.setTimeout(() => setBallIn(true), Math.max(0, ms - 1000))

    timer.current = window.setTimeout(() => {
      setResult(res)
      setHistory((h) => [res.number, ...h].slice(0, HISTORY_MAX))
      const settled = settleBets(snapshot, res)
      for (const s of settled) {
        if (s.delta !== 0) {
          applyChipDelta(
            s.playerId,
            s.delta,
            s.delta < 0
              ? TV
                ? `Roulette — bois ${gorgeLabel(-s.delta)} !`
                : 'Roulette — mise perdue'
              : 'Roulette gagnée',
            // TV : perdre N gorgées = boire N gorgées
            TV,
          )
        }
        if (s.delta > 0) playWin()
      }
      setLastRound(settled)
      resolveSideBets((b) => b.offerId === 'bet-roulette-rouge', res.color === 'red')
      betsRef.current = []
      setBets([])
      setSpinning(false)
      syncOnline([], res.number, false, 'settled')
    }, ms + 150)
  }

  /* ------------------------------ téléphones ------------------------------ */

  const PHONE_BETS: { id: string; kind: BetKind; value?: number; label: string }[] = [
    { id: 'red', kind: 'red', label: 'Rouge' },
    { id: 'black', kind: 'black', label: 'Noir' },
    { id: 'even', kind: 'even', label: 'Pair' },
    { id: 'odd', kind: 'odd', label: 'Impair' },
    { id: 'low', kind: 'low', label: '1 à 18' },
    { id: 'high', kind: 'high', label: '19 à 36' },
    ...DOZENS.map((d) => ({ id: `dozen${d.value}`, kind: 'dozen' as BetKind, value: d.value, label: d.label })),
  ]

  const phoneViews: Record<string, PhoneView> = {}
  for (const p of players) {
    const mine = bets.filter((b) => b.playerId === p.id)
    const inPlay = mine.reduce((sum, b) => sum + b.amount, 0)
    const chip = phoneAmount.current[p.id] ?? DENOMS[0]
    const free = p.coins - inPlay
    const info: string[] = []
    if (history.length) info.push(`Derniers numéros : ${history.slice(0, 6).join(', ')}`)
    const round = lastRound.find((r) => r.playerId === p.id)
    if (spinning) {
      phoneViews[p.id] = { title: 'La bille tourne…', status: inPlay ? `Tu joues ${gorgeLabel(inPlay)}.` : undefined, info, buttons: [] }
      continue
    }
    const buttons: PhoneButton[] = [
      ...DENOMS.map((d) => ({
        id: `amt:${d}`,
        label: d === chip ? `● Jeton ${d}` : `Jeton ${d}`,
        tone: 'chip' as const,
      })),
      ...PHONE_BETS.map((b) => ({ id: `bet:${b.id}`, label: `${b.label} +${chip}`, disabled: chip > free })),
      { id: 'undo', label: 'Annuler ma dernière mise', disabled: mine.length === 0 },
      { id: 'spin', label: 'Lancer la bille', tone: 'primary', disabled: !bets.length },
    ]
    phoneViews[p.id] = {
      title: result ? `Sorti : ${result.number} ${COLOR_LABEL[result.color]}` : 'Faites vos jeux',
      status:
        round && round.delta < 0
          ? `Bois ${gorgeLabel(-round.delta)} !`
          : round && round.delta > 0
            ? `Gagné : +${round.delta}`
            : `En jeu : ${gorgeLabel(inPlay)} · libre : ${free}`,
      info: [
        ...mine.map((b) => `${b.amount} sur ${PHONE_BETS.find((x) => x.kind === b.kind && x.value === b.value)?.label ?? (b.kind === 'straight' ? `n° ${b.value}` : b.kind)}`),
        ...info,
      ],
      buttons,
    }
  }

  usePhoneViews('roulette', phoneViews, (pid, a) => {
    const who = players.find((p) => p.id === pid)
    if (!who) return
    if (a.startsWith('amt:')) {
      const d = Number(a.slice(4))
      if (DENOMS.includes(d)) {
        phoneAmount.current[pid] = d
        bumpPhones((n) => n + 1) // rafraîchit les vues téléphone
      }
      return
    }
    if (a.startsWith('bet:')) {
      const def = PHONE_BETS.find((b) => b.id === a.slice(4))
      if (def) addBet(def.kind, def.value, who, phoneAmount.current[pid] ?? DENOMS[0])
      return
    }
    if (a === 'undo') return undo(who)
    if (a === 'spin') doSpin()
  })

  /* ------------------------------ rendu des cases ------------------------------ */

  function renderCell(
    kind: BetKind,
    value: number | undefined,
    cls: string,
    place: CSSProperties,
    content: ReactNode,
  ) {
    const key = cellKey(kind, value)
    const here = stacks.get(key) ?? []
    const win = isWinningCell(kind, value)
    const label =
      describeBet(kind, value) +
      (kind === 'straight' && value !== undefined ? `, ${COLOR_LABEL[colorOf(value)]}` : '') +
      (here.length ? `. Mises : ${here.map((h) => `${h.player.name} ${h.amount}`).join(', ')}` : '')
    return (
      <button
        key={key}
        type="button"
        className={`${local.cell} ${cls} ${win ? local.win : ''}`}
        style={place}
        onClick={() => addBet(kind, value)}
        disabled={spinning || !actor}
        aria-label={label}
      >
        {content}
        {here.length > 0 && (
          <span className={local.stack} aria-hidden>
            {here.map(({ player, amount: a }) => (
              <ChipStack
                key={player.id}
                amount={a}
                playerName={player.name}
                playerInitial={initialOf(player)}
                skin={player.chipSkin ?? 'classic'}
                size="sm"
              />
            ))}
          </span>
        )}
      </button>
    )
  }

  const boardCells: ReactNode[] = []

  // Zéro
  boardCells.push(
    renderCell(
      'straight',
      0,
      local.zero,
      { gridColumn: 1, gridRow: '1 / span 3' },
      <span className={local.num}>0</span>,
    ),
  )

  // 1 → 36 (3 lignes × 12 colonnes, colonne par colonne)
  for (let n = 1; n <= 36; n++) {
    const col = 2 + Math.floor((n - 1) / 3)
    const row = 3 - ((n - 1) % 3)
    boardCells.push(
      renderCell(
        'straight',
        n,
        colorOf(n) === 'red' ? local.red : local.black,
        { gridColumn: col, gridRow: row },
        <span className={local.num}>{n}</span>,
      ),
    )
  }

  // Colonnes 2:1 (à droite) — ligne du haut = colonne 3
  for (const c of [3, 2, 1] as const) {
    boardCells.push(
      renderCell(
        'column',
        c,
        local.outside,
        { gridColumn: 14, gridRow: 4 - c },
        <span className={local.ratio}>2:1</span>,
      ),
    )
  }

  // Douzaines
  for (const d of DOZENS) {
    boardCells.push(
      renderCell(
        'dozen',
        d.value,
        local.outside,
        { gridColumn: `${2 + (d.value - 1) * 4} / span 4`, gridRow: 4 },
        <span className={local.label}>{d.label}</span>,
      ),
    )
  }

  // Chances simples
  OUTSIDE.forEach((o, i) => {
    boardCells.push(
      renderCell(
        o.kind,
        undefined,
        local.outside,
        { gridColumn: `${2 + i * 2} / span 2`, gridRow: 5 },
        o.diamond ? (
          <>
            <span
              className={`${local.diamond} ${o.diamond === 'red' ? local.dRed : local.dBlack}`}
              aria-hidden
            />
            <span className={local.srOnly}>{o.label}</span>
          </>
        ) : (
          <span className={local.label}>{o.label}</span>
        ),
      ),
    )
  })

  /* ---------------------------------- rendu ---------------------------------- */

  const statusText = spinning
    ? 'Rien ne va plus…'
    : result
      ? `Le ${result.number}, ${COLOR_LABEL[result.color]}`
      : 'Faites vos jeux'

  const wheelStyle = { '--spin-ms': `${spinMs}ms` } as CSSProperties
  const actorAvailable = actor ? actor.coins - (staked.get(actor.id) ?? 0) : 0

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
        <p className={styles.hint}>Roulette européenne · 0 vert · mises en {CURRENCY}</p>
      </div>

      <TurnBanner name={actor?.name} hint="Place tes mises, puis lance la bille" />

      <section className={local.table} aria-labelledby="roulette-title">
        <header className={local.head}>
          <h1 id="roulette-title" className={local.title}>
            ROULETTE
          </h1>
          <p className={local.subtitle}>Table européenne · un seul zéro · jetons colorés par valeur</p>
        </header>
        <SipGiftBar />

        {/* ---- Roue + bille + commandes ---- */}
        <div className={local.stage}>
          <div className={local.wheel} style={wheelStyle} role="img" aria-label="Roue de roulette">
            <div className={local.rotor} style={{ transform: `rotate(${wheelAngle}deg)` }}>
              <svg viewBox="0 0 200 200" aria-hidden focusable="false">
                <defs>
                  <radialGradient id="gagRim" cx="50%" cy="50%" r="50%">
                    <stop offset="88%" stopColor="#6b5a12" />
                    <stop offset="94%" stopColor="#e0c56a" />
                    <stop offset="100%" stopColor="#7a5f10" />
                  </radialGradient>
                  <radialGradient id="gagCone" cx="40%" cy="35%" r="70%">
                    <stop offset="0%" stopColor="#e0c56a" />
                    <stop offset="55%" stopColor="#c9a227" />
                    <stop offset="100%" stopColor="#5a4610" />
                  </radialGradient>
                  <radialGradient id="gagTrack" cx="50%" cy="50%" r="50%">
                    <stop offset="80%" stopColor="#1b1410" />
                    <stop offset="100%" stopColor="#3a2418" />
                  </radialGradient>
                </defs>
                <circle cx="100" cy="100" r="99" fill="url(#gagRim)" />
                <circle cx="100" cy="100" r="94" fill="url(#gagTrack)" />
                {POCKETS.map((p) => (
                  <g key={p.n}>
                    <path
                      d={p.d}
                      fill={p.color === 'red' ? '#8f2a3a' : p.color === 'black' ? '#121513' : '#0f6b4c'}
                      stroke="#c9a227"
                      strokeWidth="0.5"
                    />
                    <text
                      x={f(p.tx)}
                      y={f(p.ty)}
                      transform={`rotate(${f(p.rot)} ${f(p.tx)} ${f(p.ty)})`}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="6.4"
                      fontWeight="700"
                      fill="#f2e8d5"
                      fontFamily="var(--font-display)"
                    >
                      {p.n}
                    </text>
                  </g>
                ))}
                <circle cx="100" cy="100" r="64" fill="#1a1410" stroke="#c9a227" strokeWidth="1" />
                <circle cx="100" cy="100" r="46" fill="url(#gagCone)" />
                <circle cx="100" cy="100" r="46" fill="none" stroke="#3a2c08" strokeWidth="0.8" />
                {[0, 90, 180, 270].map((a) => (
                  <rect
                    key={a}
                    x="97.5"
                    y="56"
                    width="5"
                    height="40"
                    rx="2.5"
                    fill="#6b1e2a"
                    stroke="#e0c56a"
                    strokeWidth="0.6"
                    transform={`rotate(${a} 100 100)`}
                  />
                ))}
                <circle cx="100" cy="100" r="9" fill="#e0c56a" stroke="#5a4610" strokeWidth="1" />
                <circle cx="100" cy="100" r="3" fill="#6b1e2a" />
              </svg>
            </div>
            <div className={local.ballArm} style={{ transform: `rotate(${ballAngle}deg)` }} aria-hidden>
              <span className={`${local.ball} ${ballIn ? local.ballIn : ''}`} />
            </div>
            <span className={local.pointer} aria-hidden />
          </div>

          <div className={local.console}>
            <div className={`${local.status} ${result && !spinning ? local.pop : ''}`} aria-live="polite">
              {result && !spinning ? (
                <span
                  className={`${local.bigNumber} ${
                    result.color === 'red' ? local.bnRed : result.color === 'black' ? local.bnBlack : local.bnGreen
                  }`}
                >
                  {result.number}
                </span>
              ) : (
                <span className={`${local.bigNumber} ${local.bnIdle} ${spinning ? local.pulsing : ''}`}>
                  {spinning ? '…' : '?'}
                </span>
              )}
              <span className={local.statusText}>{statusText}</span>
            </div>

            <ol className={local.history} aria-label="Derniers numéros">
              {history.length === 0 && <li className={local.historyEmpty}>Aucun tirage</li>}
              {history.map((n, i) => (
                <li
                  key={`${n}-${i}`}
                  className={`${local.hist} ${
                    colorOf(n) === 'red' ? local.hRed : colorOf(n) === 'black' ? local.hBlack : local.hGreen
                  }`}
                >
                  {n}
                </li>
              ))}
            </ol>

            <div className={local.tray} role="group" aria-label="Montant de la mise">
              {DENOMS.map((d) => {
                const palette = CHIP_VALUE_COLORS[d] ?? CHIP_VALUE_COLORS[25]
                return (
                  <button
                    key={d}
                    type="button"
                    className={`${local.denom} ${amount === d ? local.denomOn : ''}`}
                    style={
                      {
                        '--pc': palette.face,
                        borderColor: palette.rim,
                      } as CSSProperties
                    }
                    onClick={() => setAmount(d)}
                    aria-pressed={amount === d}
                    aria-label={`Jeton ${d} ${CURRENCY}`}
                  >
                    <CasinoChip value={d} skin={actor?.chipSkin ?? 'classic'} size="md" />
                  </button>
                )
              })}
            </div>

            <div className={local.actions}>
              <button type="button" onClick={() => undo()} disabled={spinning || !bets.some((b) => b.playerId === effectiveActorId)}>
                Annuler
              </button>
              <button type="button" onClick={clearAll} disabled={spinning || !hasBets}>
                Tout retirer
              </button>
              <button
                type="button"
                className={local.spinBtn}
                onClick={doSpin}
                disabled={!hasBets || spinning || (onlineRoulette && !isHost)}
              >
                {spinning
                  ? 'Rien ne va plus'
                  : onlineRoulette && !isHost
                    ? 'L’hôte lance la bille'
                    : 'Lancer la bille'}
              </button>
            </div>
            <p className={local.notice} role="status">
              {notice ||
                (actor
                  ? `${actor.name} : ${actorAvailable} ${CURRENCY} disponibles · mise ${amount} ${CURRENCY}`
                  : 'Rejoins un salon en ligne pour miser.')}
            </p>
          </div>
        </div>

        {/* ---- Tapis ---- */}
        <div className={local.boardScroll} tabIndex={0} aria-label="Tapis de roulette (défilement horizontal sur petit écran)">
          <div className={local.board} data-locked={spinning || undefined}>
            {boardCells}
          </div>
        </div>
        <p className={local.payouts}>
          Plein <b>35:1</b> · Douzaine / colonne <b>2:1</b> · Chances simples <b>1:1</b> · Le 0 : la banque gagne
        </p>

        {/* ---- Joueurs (GAG$ personnels) ---- */}
        {players.length > 0 && (
          <ul className={local.seats} aria-label="Joueurs à la table">
            {players.map((p) => {
              const inPlay = staked.get(p.id) ?? 0
              const round = lastRound.find((r) => r.playerId === p.id)
              const selected = p.id === effectiveActorId
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    className={`${local.seat} ${selected ? local.seatOn : ''}`}
                    style={pcStyle(p.color)}
                    onClick={() => {
                      if (!onlineRoulette) setActorId(p.id)
                    }}
                    aria-pressed={selected}
                    disabled={spinning || (onlineRoulette && p.id !== selfId)}
                  >
                    <span className={local.avatar} aria-hidden>
                      <b>{initialOf(p)}</b>
                    </span>
                    <span className={local.seatInfo}>
                      <span className={local.seatName}>{p.name}</span>
                      <span className={local.gag} title={`${CURRENCY} de ${p.name}`}>
                        {p.coins.toLocaleString('fr-FR')} <small>{CURRENCY}</small>
                      </span>
                      {inPlay > 0 && (
                        <span className={local.seatMeta}>Mise en jeu : {inPlay} {CURRENCY}</span>
                      )}
                    </span>
                    {round && round.delta !== 0 && (
                      <span className={`${local.delta} ${round.delta > 0 ? local.gain : local.loss}`}>
                        {round.delta > 0 ? '+' : '−'}
                        {Math.abs(round.delta)} {CURRENCY}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
