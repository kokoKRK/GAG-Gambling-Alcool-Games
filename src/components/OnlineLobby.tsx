import { useEffect, useState, type FormEvent } from 'react'
import { isMemberOnline, normalizeRoomCode } from '../lib/roomPresence'
import { CURRENCY } from '../shop/catalog'
import { supabaseConfigured, useAuthStore } from '../store/authStore'
import { usePartyStore } from '../store/partyStore'
import { useMatchStore, type MatchGame } from '../store/matchStore'
import { syncPartyFromRoomMembers, useRoomStore } from '../store/roomStore'
import styles from './OnlineLobby.module.css'

const GAME_ORDER: readonly MatchGame[] = ['blackjack', 'roulette', 'poker']
const GAME_LABELS: Record<MatchGame, string> = {
  blackjack: 'Blackjack',
  roulette: 'Roulette',
  poker: 'Poker',
}

/** Évite de renvoyer un invité à la table à chaque retour sur cet écran. */
let autoNavKey: string | null = null

export function OnlineLobby() {
  const setScreen = usePartyStore((s) => s.setScreen)
  const session = useAuthStore((s) => s.session)
  const user = useAuthStore((s) => s.user)
  const profile = useAuthStore((s) => s.profile)

  const room = useRoomStore((s) => s.room)
  const members = useRoomStore((s) => s.members)
  const busy = useRoomStore((s) => s.busy)
  const error = useRoomStore((s) => s.error)
  const createRoom = useRoomStore((s) => s.createRoom)
  const joinRoom = useRoomStore((s) => s.joinRoom)
  const leaveRoom = useRoomStore((s) => s.leaveRoom)
  const resume = useRoomStore((s) => s.resume)
  const clearError = useRoomStore((s) => s.clearError)

  const refreshMembers = useRoomStore((s) => s.refreshMembers)

  const match = useMatchStore((s) => s.match)
  const matchBusy = useMatchStore((s) => s.busy)
  const matchError = useMatchStore((s) => s.error)
  const startMatch = useMatchStore((s) => s.startMatch)
  const endMatch = useMatchStore((s) => s.endMatch)
  const clearMatchError = useMatchStore((s) => s.clearError)
  const setActiveGame = usePartyStore((s) => s.setActiveGame)

  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  // Rafraîchit les indicateurs « en ligne » même sans événement realtime
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (user) void resume()
  }, [user, resume])

  useEffect(
    () => () => {
      clearError()
      clearMatchError()
    },
    [clearError, clearMatchError],
  )

  const isHost = Boolean(room && user && room.host_id === user.id)

  /** Hydrate les joueurs depuis les membres du salon puis ouvre la table. */
  function goToTable(game: MatchGame) {
    syncPartyFromRoomMembers()
    setActiveGame(game)
    setScreen('table')
  }

  async function onStart(game: MatchGame) {
    if (await startMatch(game)) {
      autoNavKey = room ? `${room.id}:${game}` : null
      // Les membres peuvent être à jour : on les relit avant de peupler la table
      await refreshMembers()
      goToTable(game)
    }
  }

  // Invités : dès qu'une table apparaît (ou que le salon passe « en jeu »), on les y emmène
  useEffect(() => {
    if (!match) {
      autoNavKey = null
      return
    }
    if (!room || isHost || members.length === 0) return
    const key = `${room.id}:${match.game}`
    if (autoNavKey === key) return
    autoNavKey = key
    goToTable(match.game)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, room, isHost, members.length])

  async function onJoin(e: FormEvent) {
    e.preventDefault()
    if (await joinRoom(code)) setCode('')
  }

  async function copyCode() {
    if (!room) return
    try {
      await navigator.clipboard.writeText(room.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      /* presse-papiers indisponible : le code reste affiché */
    }
  }

  const header = (
    <>
      <button type="button" className={styles.back} onClick={() => setScreen('home')}>
        ← Accueil
      </button>
      <header className={styles.head}>
        <h1>Salon en ligne</h1>
        <p>Retrouve tes amis avec un code. Chacun garde ses GAG$ personnels.</p>
      </header>
    </>
  )

  if (!supabaseConfigured) {
    return (
      <div className={styles.page}>
        {header}
        <p className={styles.notice} role="status">
          Les salons en ligne nécessitent Supabase, qui n’est pas configuré ici. Va dans{' '}
          <button type="button" className={styles.link} onClick={() => setScreen('auth')}>
            Compte
          </button>{' '}
          et consulte <code>docs/BACKEND.md</code>. Le lobby local reste jouable hors-ligne.
        </p>
        <button type="button" className={styles.btnGhost} onClick={() => setScreen('lobby')}>
          Ouvrir le lobby local
        </button>
      </div>
    )
  }

  if (!session) {
    return (
      <div className={styles.page}>
        {header}
        <p className={styles.notice} role="status">
          Connecte-toi pour créer ou rejoindre un salon en ligne.
        </p>
        <button type="button" className={styles.btn} onClick={() => setScreen('auth')}>
          Aller à Compte
        </button>
      </div>
    )
  }

  const myId = user?.id ?? null
  const onlineCount = members.filter((m) => isMemberOnline(m, now)).length

  return (
    <div className={styles.page}>
      {header}

      {error && (
        <p className={styles.err} role="alert">
          {error}
        </p>
      )}

      {!room ? (
        <div className={styles.table}>
          <button type="button" className={styles.btn} disabled={busy} onClick={() => void createRoom()}>
            {busy ? '…' : 'Créer un salon'}
          </button>
          <p className={styles.or}>ou</p>
          <form className={styles.joinForm} onSubmit={onJoin}>
            <label htmlFor="room-code">Code du salon</label>
            <div className={styles.joinRow}>
              <input
                id="room-code"
                value={code}
                onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
                placeholder="ABC123"
                maxLength={8}
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit" className={styles.btn} disabled={busy || code.length < 4}>
                Rejoindre
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className={styles.table}>
          <div className={styles.roomHead}>
            <div>
              <span className={styles.label}>Code du salon</span>
              <strong className={styles.code}>{room.code}</strong>
            </div>
            <button type="button" className={styles.btnGhost} onClick={() => void copyCode()}>
              {copied ? 'Copié ✓' : 'Copier'}
            </button>
          </div>
          <p className={styles.meta}>
            {onlineCount} en ligne sur {members.length} · statut :{' '}
            {room.status === 'open' ? 'ouvert' : room.status === 'playing' ? 'en jeu' : 'fermé'}
          </p>

          {members.length === 0 ? (
            <p className={styles.muted}>Chargement des joueurs…</p>
          ) : (
            <ul className={styles.members} aria-label="Joueurs du salon">
              {members.map((m) => {
                const online = isMemberOnline(m, now)
                const isMe = m.user_id === myId
                const coins = isMe ? (profile?.coins ?? m.coins) : m.coins
                return (
                  <li key={m.user_id} className={styles.member}>
                    <span
                      className={online ? styles.dotOn : styles.dotOff}
                      role="img"
                      aria-label={online ? 'En ligne' : 'Hors ligne'}
                    />
                    <span className={styles.name}>
                      {m.display_name}
                      {isMe && <em className={styles.badge}>toi</em>}
                      {m.user_id === room.host_id && <em className={styles.badgeHost}>hôte</em>}
                    </span>
                    <span className={styles.wallet} title="GAG$ personnels du joueur">
                      {coins === null ? '—' : coins} {CURRENCY}
                    </span>
                    <span className={styles.chips} title="Jetons de table dans ce salon">
                      {m.chips} jetons
                    </span>
                  </li>
                )
              })}
            </ul>
          )}

          <section className={styles.tableZone} aria-label="Table partagée">
            <span className={styles.label}>Table partagée</span>
            {matchError && (
              <p className={styles.err} role="alert">
                {matchError}
              </p>
            )}
            {match ? (
              <>
                <p className={styles.meta}>
                  Table en cours : <strong>{GAME_LABELS[match.game]}</strong>
                </p>
                <div className={styles.gameRow}>
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={members.length === 0}
                    onClick={() => goToTable(match.game)}
                  >
                    Rejoindre la table
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      className={styles.btnGhost}
                      disabled={matchBusy}
                      onClick={() => void endMatch()}
                    >
                      Retour salon
                    </button>
                  )}
                </div>
              </>
            ) : isHost ? (
              <>
                <p className={styles.muted}>Choisis un jeu : tous les joueurs du salon seront à la table.</p>
                <div className={styles.gameRow}>
                  {GAME_ORDER.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={styles.btn}
                      disabled={matchBusy || members.length === 0}
                      onClick={() => void onStart(g)}
                    >
                      {GAME_LABELS[g]}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className={styles.muted}>En attente du lancement d’une table par l’hôte…</p>
            )}
          </section>

          <button type="button" className={styles.btnDanger} onClick={() => void leaveRoom()}>
            {room.host_id === myId ? 'Fermer le salon' : 'Quitter le salon'}
          </button>
        </div>
      )}
    </div>
  )
}
