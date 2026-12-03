import { usePartyStore } from '../store/partyStore'
import styles from './PlayerRail.module.css'

export function PlayerRail() {
  const players = usePartyStore((s) => s.players)

  if (!players.length) return null

  return (
    <aside className={styles.rail} aria-label="Joueurs">
      {players.map((p) => (
        <div key={p.id} className={styles.chip}>
          <span className={styles.dot} style={{ background: p.color }} />
          <span className={styles.name}>{p.name}</span>
          <span className={styles.stats}>
            {p.chips} · {p.totalSips}g
          </span>
        </div>
      ))}
    </aside>
  )
}
