import styles from './TvOnlyGate.module.css'

const PAGES_TV = 'https://kokokrk.github.io/GAG-Gambling-Alcool-Games/?tv=1'

/** Bloque phone / PC : GAG est réservé à la télé. */
export function TvOnlyGate() {
  return (
    <section className={styles.gate} aria-labelledby="tv-only-title">
      <p className={styles.brand}>GAG</p>
      <h1 id="tv-only-title" className={styles.title}>
        Réservé à la télé
      </h1>
      <p className={styles.lead}>
        Gambling Alcool Games se joue sur un seul écran — ta Google TV — avec la télécommande.
        Ouvre l’app depuis le navigateur de la télé, pas depuis ton téléphone ou ton PC.
      </p>
      <ol className={styles.steps}>
        <li>Allume ta Google TV</li>
        <li>Ouvre Chrome (ou TV Bro)</li>
        <li>
          Va sur{' '}
          <code className={styles.code}>{PAGES_TV}</code>
        </li>
        <li>Confirme 18+ puis ajoute les joueurs du canapé</li>
      </ol>
      <p className={styles.hint}>18+ · aucun argent réel · passe la télécommande à chaque tour</p>
    </section>
  )
}
