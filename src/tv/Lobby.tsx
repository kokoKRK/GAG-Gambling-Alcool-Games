import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { BET_LIMITS, GAMES, usePartyStore, type GameId } from '../core/party'
import { useRemoteHost } from '../remote/hostStore'
import { joinUrl, type PhoneView } from '../remote/protocol'
import { usePhoneViews } from '../remote/usePhoneViews'
import { stockOf } from '../core/sips'
import { ChipIcon } from '../ui/ChipIcon'
import { hostId, useSeated } from './players'
import styles from './tv.module.css'

const GAME_IDS = Object.keys(GAMES) as GameId[]

export function Lobby() {
  const players = useSeated()
  const go = usePartyStore((s) => s.go)
  const removePlayer = usePartyStore((s) => s.removePlayer)
  const giveRandomly = usePartyStore((s) => s.giveRandomly)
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
        <h2 id="players-title">Joueurs ({players.length}/8)</h2>
        {players.length === 0 ? (
          <p className="muted">Personne pour l’instant. Scannez le QR code avec vos téléphones !</p>
        ) : (
          <ul className={styles.playerList}>
            {players.map((p) => (
              <li key={p.id} className={p.online ? '' : styles.offline}>
                <span className={styles.dot} style={{ background: p.color }} />
                <span className={styles.playerName}>
                  {p.name}
                  {p.id === host && <span className={styles.crown}> 👑</span>}
                </span>
                <span className="muted">{p.online ? '📱' : 'hors ligne'}</span>
                <span className="num" title="Jetons : gorgées qu'il reste à miser"><ChipIcon /> {stockOf(p)}</span>
                <span className="num" title="Gorgées bues">🍺 {p.drunk}</span>
                {p.toGive > 0 && (
                  <button type="button" className="btn btn-small" onClick={() => giveRandomly(p.id)}>
                    🎁 {p.toGive} au hasard
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-small btn-danger"
                  aria-label={`Retirer ${p.name}`}
                  onClick={() => removePlayer(p.id)}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.games} aria-label="Jeux">
        {GAME_IDS.map((g) => (
          <button
            key={g}
            type="button"
            className={styles.gameTile}
            disabled={!playable(g)}
            onClick={() => go(g)}
          >
            <span className={styles.gameEmoji}>{GAMES[g].emoji}</span>
            <span className={styles.gameTitle}>{GAMES[g].name}</span>
            <span className={styles.gamePitch}>
              {playable(g) ? GAMES[g].pitch : `Il faut au moins ${GAMES[g].min} joueurs.`}
            </span>
          </button>
        ))}
      </section>

      <section className={`panel ${styles.settings}`} aria-label="Réglages">
        <span>Mise max par manche</span>
        {BET_LIMITS.map((n) => (
          <button
            key={n}
            type="button"
            className={`btn btn-small ${n === maxBet ? 'btn-primary' : ''}`}
            aria-pressed={n === maxBet}
            onClick={() => setMaxBet(n)}
          >
            {n}
          </button>
        ))}
        <span className={styles.spacer} />
        <button type="button" className="btn btn-small" onClick={() => go('recap')}>
          🏆 Bilan de soirée
        </button>
      </section>
    </div>
  )
}

function Invite() {
  const code = useRemoteHost((s) => s.code)
  const status = useRemoteHost((s) => s.status)
  const linkKind = useRemoteHost((s) => s.linkKind)
  const unsupported = useRemoteHost((s) => s.unsupported)
  const newCode = useRemoteHost((s) => s.newCode)
  const [qr, setQr] = useState<string | null>(null)
  const url = code ? joinUrl(code) : ''

  useEffect(() => {
    if (!url) return
    let alive = true
    QRCode.toDataURL(url, { margin: 1, width: 320, color: { dark: '#2a1640', light: '#fff4ec' } })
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
        <button type="button" className="btn btn-small" onClick={() => void newCode()}>
          Nouveau code
        </button>
      </div>
    </>
  )
}
