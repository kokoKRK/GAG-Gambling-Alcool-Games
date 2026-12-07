import { useEffect, useState, type FormEvent } from 'react'
import { TV_START_GORGES, gorgeLabel } from '../lib/tvEconomy'
import { usePartyStore, type GameId } from '../store/partyStore'
import { usePhonePlayerIds } from '../remote/usePhoneViews'
import { PhoneInvite } from './PhoneInvite'
import styles from './TvParty.module.css'

const PRESETS = [
  'Ugo',
  'Korto',
  'Matis',
  'Gabi',
  'Albin',
  'Jade',
  'Adele',
  'Dylan',
  'Maxime',
  'Nathan',
  'Kevin',
] as const

const GAMES: { id: GameId; name: string; tag: string; blurb: string }[] = [
  {
    id: 'blackjack',
    name: 'Blackjack',
    tag: 'Recommandé TV',
    blurb: 'Mise des gorgées · passe la télécommande.',
  },
  {
    id: 'roulette',
    name: 'Roulette',
    tag: 'La bille',
    blurb: 'Mises à tour de rôle sur le tapis.',
  },
  {
    id: 'poker',
    name: 'Poker',
    tag: 'Hold’em',
    blurb: 'Une télécommande, un tour chacun.',
  },
]

export function TvParty() {
  const players = usePartyStore((s) => s.players)
  const addPlayer = usePartyStore((s) => s.addPlayer)
  const removePlayer = usePartyStore((s) => s.removePlayer)
  const setActiveGame = usePartyStore((s) => s.setActiveGame)
  const setStartingChips = usePartyStore((s) => s.setStartingChips)
  const [name, setName] = useState('')
  const phoneIds = usePhonePlayerIds()

  // Banque TV = 15 gorgées
  useEffect(() => {
    setStartingChips(TV_START_GORGES)
    usePartyStore.setState((s) => ({
      startingChips: TV_START_GORGES,
      players: s.players.map((p) => ({
        ...p,
        coins: TV_START_GORGES,
        chips: TV_START_GORGES,
      })),
    }))
  }, [setStartingChips])

  function onCustom(e: FormEvent) {
    e.preventDefault()
    addPlayer(name)
    setName('')
  }

  function start(game: GameId) {
    if (players.length < 1) return
    setActiveGame(game)
  }

  const used = new Set(players.map((p) => p.name.toLowerCase()))

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Salon TV</h1>
          <p className={styles.lead}>
            {gorgeLabel(TV_START_GORGES)} chacun · perdu = à boire · gagné = à distribuer
          </p>
        </div>
        <p className={styles.hint} role="note">
          <span>
            <span className={styles.kbd}>↑↓←→</span> naviguer
          </span>
          <span>
            <span className={styles.kbd}>OK</span> valider
          </span>
          <span>
            <span className={styles.kbd}>Retour</span> salon
          </span>
        </p>
      </div>

      <div className={styles.body}>
        <section className={styles.section} aria-labelledby="tv-seats">
          <h2 id="tv-seats">Joueurs ({players.length}/8)</h2>
          <PhoneInvite />
          <div className={styles.seats}>
            {players.map((p) => (
              <div key={p.id} className={styles.seat}>
                <div>
                  <div className={styles.seatName}>
                    {phoneIds.has(p.id) && <span aria-label="joue sur téléphone">📱 </span>}
                    {p.name}
                  </div>
                  <div className={styles.seatMeta}>{gorgeLabel(p.coins)}</div>
                </div>
                <button
                  type="button"
                  className={styles.remove}
                  onClick={() => removePlayer(p.id)}
                  aria-label={`Retirer ${p.name}`}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div className={styles.presets}>
            {PRESETS.filter((n) => !used.has(n.toLowerCase())).map((n) => (
              <button
                key={n}
                type="button"
                className={styles.preset}
                disabled={players.length >= 8}
                onClick={() => addPlayer(n)}
              >
                + {n}
              </button>
            ))}
          </div>

          <form className={styles.custom} onSubmit={onCustom}>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={16}
              placeholder="Prénom"
              aria-label="Prénom du joueur"
            />
            <button type="submit" disabled={players.length >= 8 || !name.trim()}>
              Ajouter
            </button>
          </form>
        </section>

        <section className={styles.section} aria-labelledby="tv-games">
          <h2 id="tv-games">Tables</h2>
          <div className={styles.games}>
            {GAMES.map((g) => (
              <button
                key={g.id}
                type="button"
                className={styles.game}
                disabled={players.length < 1}
                onClick={() => start(g.id)}
              >
                <span className={styles.gameTag}>{g.tag}</span>
                <span className={styles.gameName}>{g.name}</span>
                <span className={styles.gameBlurb}>{g.blurb}</span>
              </button>
            ))}
          </div>
          {players.length < 1 && (
            <p className={styles.warn}>Ajoute au moins un joueur.</p>
          )}
        </section>
      </div>
    </div>
  )
}
