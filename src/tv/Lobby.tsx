import { useEffect, useState, type CSSProperties } from 'react'
import QRCode from 'qrcode'
import { BET_LIMITS, GAMES, usePartyStore, type GameId } from '../core/party'
import { useRemoteHost } from '../remote/hostStore'
import { joinUrl, type PhoneView } from '../remote/protocol'
import { usePhoneViews } from '../remote/usePhoneViews'
import { hostId, useSeated } from './players'
import styles from './tv.module.css'

const GAME_IDS = Object.keys(GAMES) as GameId[]

export function Lobby() {
  const players = useSeated()
  const go = usePartyStore((s) => s.go)
  const removePlayer = usePartyStore((s) => s.removePlayer)
  const maxBet = usePartyStore((s) => s.settings.maxBet)
  const setMaxBet = usePartyStore((s) => s.setMaxBet)
  const [menu, setMenu] = useState<'main' | 'kick'>('main')
  const host = hostId(players)
  const hostName = players.find((x) => x.id === host)?.name ?? 'Le chef'
  const playable = (g: GameId) => players.length >= GAMES[g].min

  // Téléphones : le chef de table pilote tout (jeu, mise max, bilan, joueurs).
  const views: Record<string, PhoneView> = {}
  for (const p of players) {
    if (p.id !== host) {
      views[p.id] = { title: 'Tu es dans le salon', status: `${hostName} 👑 choisit le jeu…`, buttons: [] }
      continue
    }
    views[p.id] =
      menu === 'kick'
        ? {
            title: 'Retirer un joueur',
            status: 'Il pourra revenir en scannant le QR code.',
            buttons: [
              ...players.filter((x) => x.id !== host).map((x) => ({ id: `kick:${x.id}`, label: `✕ ${x.name}`, tone: 'danger' as const })),
              { id: 'menu', label: '← Retour' },
            ],
          }
        : {
            title: 'Tu es le chef 👑',
            status: `Choisis le jeu. Mise max : ${maxBet} gorgées par manche.`,
            buttons: [
              ...GAME_IDS.map((g) => ({
                id: `go:${g}`,
                label: playable(g) ? GAMES[g].name : `${GAMES[g].name} (${GAMES[g].min} joueurs min.)`,
                tone: 'primary' as const,
                disabled: !playable(g),
              })),
              ...BET_LIMITS.map((n) => ({ id: `max:${n}`, label: String(n), tone: 'chip' as const, active: n === maxBet })),
              { id: 'recap', label: '🏆 Bilan de soirée' },
              ...(players.length > 1 ? [{ id: 'kick', label: 'Retirer un joueur…' }] : []),
            ],
          }
  }
  usePhoneViews('lobby', views, (pid, action) => {
    if (pid !== host) return
    if (action === 'recap') return go('recap')
    if (action === 'kick') return setMenu('kick')
    if (action === 'menu') return setMenu('main')
    if (action.startsWith('kick:')) {
      const id = action.slice(5)
      if (id !== host) removePlayer(id)
      return setMenu('main')
    }
    if (action.startsWith('max:')) {
      const n = Number(action.slice(4))
      if ((BET_LIMITS as readonly number[]).includes(n)) setMaxBet(n)
      return
    }
    if (!action.startsWith('go:')) return
    const g = action.slice(3) as GameId
    if (g in GAMES && playable(g)) go(g)
  })

  return (
    <div className={styles.lobby}>
      <section className={`panel ${styles.invite}`} aria-labelledby="invite-title">
        <Invite />
      </section>

      <section className={`panel ${styles.players}`} aria-labelledby="players-title">
        <h2 id="players-title">
          Joueurs <span className="num">{players.length}/8</span>
        </h2>
        {players.length === 0 ? (
          <p className={styles.empty}>Personne pour l’instant. Scannez le QR code avec vos téléphones !</p>
        ) : (
          <ul className={`${styles.playerList} ${players.length > 4 ? styles.twoCols : ''}`}>
            {players.map((p) => (
              <li key={p.id} className={p.online ? '' : styles.offline} style={{ '--seat': p.color } as CSSProperties}>
                <span className={styles.dot} style={{ background: p.color }} />
                <span className={styles.playerName}>
                  {p.name}
                  {p.id === host && <span className={styles.crown}> 👑</span>}
                </span>
                <span className={styles.playerStat}>{p.online ? '📱' : 'hors ligne'}</span>
                <span className={`num ${styles.playerStat}`}>🍺 {p.drunk}</span>
              </li>
            ))}
          </ul>
        )}
        {host && <p className={styles.hostHint}>👑 {hostName} choisit le jeu et la mise max sur son téléphone.</p>}
      </section>

      <section className={styles.games} aria-label="Jeux">
        {GAME_IDS.map((g) => (
          <div key={g} className={`${styles.gameTile} ${playable(g) ? '' : styles.tileOff}`}>
            <span className={styles.gameEmoji}>{GAMES[g].emoji}</span>
            <span className={styles.gameTitle}>{GAMES[g].name}</span>
            <span className={styles.gamePitch}>{playable(g) ? GAMES[g].pitch : `Il faut au moins ${GAMES[g].min} joueurs.`}</span>
          </div>
        ))}
        <div className={`${styles.gameTile} ${styles.maxTile}`}>
          <span className={styles.gameEmoji}>{maxBet}</span>
          <span className={styles.gameTitle}>Mise max</span>
          <span className={styles.gamePitch}>gorgées par manche</span>
        </div>
      </section>
    </div>
  )
}

function Invite() {
  const code = useRemoteHost((s) => s.code)
  const status = useRemoteHost((s) => s.status)
  const linkKind = useRemoteHost((s) => s.linkKind)
  const unsupported = useRemoteHost((s) => s.unsupported)
  const [qr, setQr] = useState<string | null>(null)
  const url = code ? joinUrl(code) : ''

  useEffect(() => {
    if (!url) return
    let alive = true
    QRCode.toDataURL(url, { margin: 1, width: 560, color: { dark: '#09090b', light: '#f4ecdc' } })
      .then((data) => alive && setQr(data))
      .catch(() => alive && setQr(null))
    return () => {
      alive = false
    }
  }, [url])

  if (unsupported) {
    return (
      <p>
        📱 Les téléphones ne peuvent se connecter que si la télé ouvre GAG en <strong>https</strong> (version en ligne).
      </p>
    )
  }

  return (
    <>
      <div className={styles.qrBox}>{qr ? <img src={qr} alt={`QR code : ${url}`} /> : <div />}</div>
      <div className={styles.inviteText}>
        <h2 id="invite-title">Scanne pour jouer</h2>
        <p className="muted">Ton téléphone devient ta manette. Pas de compte, pas d’appli.</p>
        <p className={styles.code} aria-label={`Code ${code ?? ''}`}>
          {code ?? '······'}
        </p>
        <p className="muted">
          {status === 'online'
            ? 'Salon ouvert'
            : status === 'error'
              ? 'Connexion temps réel en échec, nouvel essai…'
              : 'Ouverture du salon…'}
          {linkKind === 'local' ? ' · mode test (même navigateur)' : ''}
        </p>
      </div>
    </>
  )
}
