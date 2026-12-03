import { usePartyStore } from '../store/partyStore'
import styles from './SipHistory.module.css'

export function SipHistory() {
  const sipHistory = usePartyStore((s) => s.sipHistory)
  const players = usePartyStore((s) => s.players)
  const clearSipHistory = usePartyStore((s) => s.clearSipHistory)

  if (!sipHistory.length) return null

  return (
    <section className={styles.wrap} aria-label="Historique des gorgées">
      <header className={styles.head}>
        <h2>Historique gorgées</h2>
        <button type="button" onClick={clearSipHistory}>
          Vider
        </button>
      </header>
      <ol>
        {sipHistory.map((e) => {
          const p = players.find((x) => x.id === e.playerId)
          const time = new Date(e.at).toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          })
          return (
            <li key={e.id}>
              <span className={styles.time}>{time}</span>
              <span className={styles.who}>{p?.name ?? 'Joueur'}</span>
              <span className={styles.sips}>
                {e.sips} gorgée{e.sips > 1 ? 's' : ''}
              </span>
              <span className={styles.reason}>{e.reason}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
