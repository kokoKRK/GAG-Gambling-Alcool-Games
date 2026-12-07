import { GAMES, usePartyStore } from '../core/party'
import { useRemoteHost } from '../remote/hostStore'
import { useSeated } from './players'
import styles from './tv.module.css'

export function TopBar() {
  const screen = usePartyStore((s) => s.screen)
  const code = useRemoteHost((s) => s.code)
  const players = useSeated()
  const game = screen in GAMES ? GAMES[screen as keyof typeof GAMES] : null

  return (
    <header className={styles.topbar}>
      <div className={styles.brand}>
        <span className={styles.logo}>GAG</span>
        {game && <span className={styles.gameName}>{game.name}</span>}
      </div>
      <ul className={styles.strip} aria-label="Joueurs">
        {players.map((p) => (
          <li key={p.id} className={`${styles.chip} ${p.online ? '' : styles.offline}`} title={p.online ? 'Connecté' : 'Téléphone déconnecté'}>
            <span className={styles.dot} style={{ background: p.color }} />
            <span className={styles.chipName}>{p.name}</span>
            <span className={styles.chipSips}>🍺 {p.drunk}</span>
            {p.toGive > 0 && <span className={styles.chipGive}>🎁 {p.toGive}</span>}
          </li>
        ))}
      </ul>
      {screen !== 'lobby' && code && (
        <p className={styles.joinHint}>
          Rejoindre : <strong>{code}</strong>
        </p>
      )}
    </header>
  )
}
