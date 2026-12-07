import { tvBack, tvMove, tvOk } from '../lib/tvNav'
import styles from './TvSoftRemote.module.css'

/**
 * Pavé directionnel à l’écran pour émulateur / souris
 * (quand le clavier de l’host n’arrive pas au WebView TV).
 */
export function TvSoftRemote() {
  return (
    <div className={styles.root} data-tv-soft-root aria-label="Télécommande virtuelle">
      <button
        type="button"
        className={`${styles.btn} ${styles.up}`}
        data-tv-soft
        tabIndex={-1}
        onClick={() => tvMove('up')}
        aria-label="Haut"
      >
        ↑
      </button>
      <button
        type="button"
        className={`${styles.btn} ${styles.left}`}
        data-tv-soft
        tabIndex={-1}
        onClick={() => tvMove('left')}
        aria-label="Gauche"
      >
        ←
      </button>
      <button
        type="button"
        className={`${styles.btn} ${styles.ok}`}
        data-tv-soft
        tabIndex={-1}
        onClick={() => tvOk()}
        aria-label="OK"
      >
        OK
      </button>
      <button
        type="button"
        className={`${styles.btn} ${styles.right}`}
        data-tv-soft
        tabIndex={-1}
        onClick={() => tvMove('right')}
        aria-label="Droite"
      >
        →
      </button>
      <button
        type="button"
        className={`${styles.btn} ${styles.down}`}
        data-tv-soft
        tabIndex={-1}
        onClick={() => tvMove('down')}
        aria-label="Bas"
      >
        ↓
      </button>
      <button
        type="button"
        className={`${styles.btn} ${styles.back}`}
        data-tv-soft
        tabIndex={-1}
        onClick={() => tvBack()}
        aria-label="Retour"
      >
        Retour
      </button>
    </div>
  )
}
