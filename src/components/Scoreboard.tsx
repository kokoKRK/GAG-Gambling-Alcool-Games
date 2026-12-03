import { usePartyStore } from '../store/partyStore'
import styles from './Scoreboard.module.css'

export function Scoreboard() {
  const players = usePartyStore((s) => s.players)
  if (!players.length) return null

  const ranked = [...players].sort((a, b) => b.chips - a.chips || a.totalSips - b.totalSips)

  return (
    <section className={styles.board} aria-label="Classement de soirée">
      <h2>Classement</h2>
      <ol>
        {ranked.map((p, i) => (
          <li key={p.id}>
            <span className={styles.rank}>{i + 1}</span>
            <span className={styles.dot} style={{ background: p.color }} aria-hidden />
            <span className={styles.name}>{p.name}</span>
            <span className={styles.meta}>
              {p.chips} jetons · {p.totalSips} gorgées
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
