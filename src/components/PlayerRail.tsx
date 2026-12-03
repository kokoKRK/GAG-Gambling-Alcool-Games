import { usePartyStore } from '../store/partyStore'
import { CURRENCY } from '../shop/catalog'
import styles from './PlayerRail.module.css'

export function PlayerRail() {
  const players = usePartyStore((s) => s.players)
  const turnPlayerId = usePartyStore((s) => s.turnPlayerId)

  if (!players.length) return null

  return (
    <aside className={styles.rail} aria-label="Joueurs">
      {players.map((p) => {
        const isTurn = turnPlayerId === p.id
        return (
          <div key={p.id} className={`${styles.chip} ${isTurn ? styles.turn : ''}`}>
            {isTurn && <span className={styles.pulse} aria-hidden />}
            <span className={styles.dot} style={{ background: p.color }} />
            <span className={styles.name}>{p.name}</span>
            {isTurn && <span className={styles.badge}>Tour</span>}
            <span className={styles.stats} title={`${CURRENCY} personnels de ${p.name}`}>
              {p.chips}✦ · {p.coins.toLocaleString('fr-FR')} {CURRENCY} · {p.totalSips}g
              {p.sipBank > 0 ? ` · stock ${p.sipBank}` : ''}
            </span>
          </div>
        )
      })}
    </aside>
  )
}
