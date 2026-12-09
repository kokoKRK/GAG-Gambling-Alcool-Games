import { useEffect, useState } from 'react'
import { usePartyStore } from '../core/party'
import { rebuyLabel, sipLabel, tokenLabel, type SipEvent } from '../core/sips'
import { nameOf } from './players'
import styles from './tv.module.css'

const SHOW_MS = 7000

/** Annonces en bas d'écran : qui boit, qui distribue. */
export function SipFeed() {
  const events = usePartyStore((s) => s.events)
  const players = usePartyStore((s) => s.players)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  // Regroupe les dons successifs (« Tom fait boire Léa ×3 »)
  const recent: (SipEvent & { times: number })[] = []
  for (const e of events.filter((x) => now - x.at < SHOW_MS)) {
    const last = recent[recent.length - 1]
    if (last && e.kind === 'give' && last.kind === 'give' && last.pid === e.pid && last.to === e.to) {
      recent[recent.length - 1] = { ...last, times: last.times + 1 }
    } else recent.push({ ...e, times: 1 })
  }
  recent.splice(0, Math.max(0, recent.length - 5))
  if (recent.length === 0) return null

  return (
    <ol className={styles.feed} aria-live="polite">
      {recent.map((e) => {
        const color = players.find((p) => p.id === e.pid)?.color
        return (
          <li key={e.id} className={`${styles.feedItem} ${styles[`feed_${e.kind}`]}`} style={{ borderColor: color }}>
            {e.kind === 'drink' && (
              <>
                🍺 <strong>{nameOf(players, e.pid)}</strong> boit {sipLabel(e.n)} <span className="muted">· {e.reason}</span>
              </>
            )}
            {e.kind === 'win' && (
              <>
                🎁 <strong>{nameOf(players, e.pid)}</strong> {players.length > 1 ? <>a {sipLabel(e.n)} à distribuer</> : <>gagne {sipLabel(e.n)}</>}
              </>
            )}
            {e.kind === 'rebuy' && (
              <>
                🥃 <strong>{nameOf(players, e.pid)}</strong> boit <strong>{rebuyLabel(e)}</strong> : +{tokenLabel(e.n)}
              </>
            )}
            {e.kind === 'give' && (
              <>
                👉 <strong>{nameOf(players, e.pid)}</strong> fait boire <strong>{nameOf(players, e.to)}</strong>
                {e.times > 1 && <> ×{e.times}</>}
              </>
            )}
          </li>
        )
      })}
    </ol>
  )
}
