import { useMemo } from 'react'
import { createSeededRng } from '../games/cards'
import styles from './Skyline.module.css'

interface Building {
  x: number
  w: number
  h: number
  windows: { x: number; y: number; on: boolean }[]
  antenna: boolean
}

/** Silhouette de ville au crépuscule (générée, toujours la même). */
function makeCity(seed: string, count: number, maxH: number): Building[] {
  const rng = createSeededRng(seed)
  const out: Building[] = []
  let x = -10
  for (let i = 0; i < count && x < 1600; i++) {
    const w = 40 + Math.floor(rng() * 90)
    const h = 60 + Math.floor(rng() * maxH)
    const windows: Building['windows'] = []
    for (let wy = 12; wy < h - 12; wy += 14) {
      for (let wx = 8; wx < w - 8; wx += 12) {
        if (rng() < 0.55) windows.push({ x: x + wx, y: 400 - h + wy, on: rng() < 0.45 })
      }
    }
    out.push({ x, w, h, windows, antenna: rng() < 0.25 })
    x += w + Math.floor(rng() * 6)
  }
  return out
}

export function Skyline() {
  const far = useMemo(() => makeCity('far', 40, 230), [])
  const near = useMemo(() => makeCity('near', 30, 150), [])
  return (
    <div className={styles.skyline} aria-hidden>
      <svg viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff9a4a" stopOpacity="0" />
            <stop offset="1" stopColor="#ff9a4a" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <rect x="0" y="200" width="1600" height="200" fill="url(#haze)" />
        {far.map((b, i) => (
          <g key={`f${i}`}>
            <rect x={b.x} y={400 - b.h} width={b.w} height={b.h} fill="#1d1a1c" />
            {b.antenna && <rect x={b.x + b.w / 2} y={400 - b.h - 30} width="2" height="30" fill="#1d1a1c" />}
          </g>
        ))}
        {far.flatMap((b, i) =>
          b.windows.filter((w) => w.on).map((w, j) => <rect key={`fw${i}-${j}`} x={w.x} y={w.y} width="5" height="6" fill="#f0a83a" opacity="0.5" />),
        )}
        <g transform="translate(0 40)">
          {near.map((b, i) => (
            <rect key={`n${i}`} x={b.x} y={400 - b.h} width={b.w} height={b.h} fill="#0c0b0b" />
          ))}
          {near.flatMap((b, i) =>
            b.windows
              .filter((w) => w.on)
              .map((w, j) => (
                <rect key={`nw${i}-${j}`} x={w.x} y={w.y} width="6" height="7" fill="#ffc46b" opacity="0.75" className={j % 7 === 0 ? styles.flicker : undefined} />
              )),
          )}
        </g>
      </svg>
    </div>
  )
}
