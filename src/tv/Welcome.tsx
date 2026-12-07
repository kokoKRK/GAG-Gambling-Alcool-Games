import { usePartyStore } from '../core/party'
import styles from './tv.module.css'

export function Welcome() {
  const confirmAge = usePartyStore((s) => s.confirmAge)
  return (
    <div className={styles.welcome}>
      <p className={styles.kicker}>Gambling Alcool Games</p>
      <h1 className={styles.hero}>GAG</h1>
      <p className={styles.tagline}>Le casino de soirée où l’on mise des gorgées, pas de l’argent.</p>
      <div className={`panel ${styles.ageBox}`}>
        <p>
          Réservé aux <strong>18 ans et plus</strong>. On boit avec modération, on ne conduit pas, et l’eau compte
          aussi comme une gorgée.
        </p>
        <button type="button" className="btn btn-primary" onClick={confirmAge} autoFocus>
          J’ai 18 ans ou plus, on y va
        </button>
      </div>
    </div>
  )
}
