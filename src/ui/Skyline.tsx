import { useMemo } from 'react'
import { createSeededRng } from '../games/cards'
import styles from './Skyline.module.css'

interface Tower {
  x: number
  w: number
  h: number
  tone: number
  crown: 'flat' | 'step' | 'spire'
}

/** Tours pastel du front de mer (générées, toujours les mêmes). */
function makeTowers(seed: string, count: number, maxH: number, from: number, to: number): Tower[] {
  const rng = createSeededRng(seed)
  const out: Tower[] = []
  let x = from
  for (let i = 0; i < count && x < to; i++) {
    const w = 46 + Math.floor(rng() * 80)
    out.push({ x, w, h: 80 + Math.floor(rng() * maxH), tone: rng(), crown: rng() < 0.2 ? 'spire' : rng() < 0.4 ? 'step' : 'flat' })
    x += w + 4 + Math.floor(rng() * 30)
  }
  return out
}

/** Un palmier : tronc courbé + palmes qui retombent. `lean` penche le tronc. */
function Palm({ x, h, lean, scale = 1, fill }: { x: number; h: number; lean: number; scale?: number; fill: string }) {
  const topX = x + lean
  const topY = 400 - h
  const fronds = [-170, -145, -120, -95, -70, -40, -12, 10]
  return (
    <g fill={fill}>
      <path
        d={`M${x - 7 * scale} 400 Q${x + lean * 0.3} ${400 - h * 0.55} ${topX - 3 * scale} ${topY} L${topX + 3 * scale} ${topY} Q${x + lean * 0.3 + 8 * scale} ${400 - h * 0.55} ${x + 7 * scale} 400 Z`}
      />
      {fronds.map((deg, i) => {
        const a = (deg * Math.PI) / 180
        const len = (70 + (i % 3) * 14) * scale
        const ex = topX + Math.cos(a) * len
        const ey = topY + Math.sin(a) * len * 0.55 + len * 0.42
        const mx = topX + Math.cos(a) * len * 0.55
        const my = topY + Math.sin(a) * len * 0.6 - 10 * scale
        return <path key={i} d={`M${topX} ${topY} Q${mx} ${my - 8 * scale} ${ex} ${ey} Q${mx} ${my + 10 * scale} ${topX} ${topY + 4 * scale} Z`} />
      })}
    </g>
  )
}

const TONES = ['#ffe2cf', '#fbd3c8', '#f3c7da', '#ffd9bf']

/** Décor de fond : côte au coucher du soleil, tours pastel et palmiers violets. */
export function Skyline() {
  const towers = useMemo(() => makeTowers('coast', 24, 210, 260, 1300), [])
  return (
    <div className={styles.skyline} aria-hidden>
      <svg viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="sun-haze" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd6b0" stopOpacity="0" />
            <stop offset="1" stopColor="#ffb3a8" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8a64b8" stopOpacity="0.85" />
            <stop offset="1" stopColor="#5b3d8c" />
          </linearGradient>
        </defs>
        <rect x="0" y="180" width="1600" height="220" fill="url(#sun-haze)" />
        {/* Tours pastel, éclairées par le soleil couchant */}
        {towers.map((t, i) => {
          const top = 400 - t.h
          const tone = TONES[Math.floor(t.tone * TONES.length)]
          return (
            <g key={i} opacity="0.88">
              <rect x={t.x} y={top} width={t.w} height={t.h} fill={tone} />
              {t.crown === 'step' && <rect x={t.x + t.w * 0.2} y={top - 18} width={t.w * 0.6} height="18" fill={tone} />}
              {t.crown === 'spire' && <path d={`M${t.x + t.w * 0.3} ${top} L${t.x + t.w / 2} ${top - 40} L${t.x + t.w * 0.7} ${top} Z`} fill={tone} />}
              {Array.from({ length: Math.floor((t.h - 20) / 11) }, (_, r) => (
                <rect key={r} x={t.x + 6} y={top + 10 + r * 11} width={t.w - 12} height="3" fill="#c79ac4" opacity="0.35" />
              ))}
              <rect x={t.x + t.w - 10} y={top} width="10" height={t.h} fill="#b88ac4" opacity="0.28" />
            </g>
          )
        })}
        {/* Lignes électriques */}
        <g stroke="#6d4f9c" strokeWidth="1.6" fill="none" opacity="0.55">
          <path d="M60 120 Q500 230 980 170" />
          <path d="M60 135 Q520 250 980 190" />
          <rect x="56" y="110" width="7" height="290" fill="#6d4f9c" stroke="none" />
        </g>
        {/* Végétation et sol */}
        <path d="M0 360 Q120 330 240 350 T520 345 T820 355 T1120 342 T1400 352 T1600 340 L1600 400 L0 400 Z" fill="url(#ground)" />
        {/* Palmiers : grands à gauche et à droite, plus petits au loin */}
        <Palm x={1180} h={180} lean={-14} scale={0.7} fill="#9b78c6" />
        <Palm x={1260} h={210} lean={10} scale={0.75} fill="#9b78c6" />
        <Palm x={330} h={170} lean={12} scale={0.65} fill="#9b78c6" />
        <Palm x={140} h={300} lean={-30} scale={1.05} fill="#7d5aae" />
        <Palm x={1420} h={340} lean={-40} scale={1.2} fill="#7d5aae" />
        <Palm x={1540} h={260} lean={25} scale={1} fill="#7d5aae" />
      </svg>
    </div>
  )
}
