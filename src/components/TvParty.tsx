import { useState, type FormEvent } from 'react'
import { usePartyStore, type GameId } from '../store/partyStore'
import { CURRENCY } from '../shop/catalog'
import styles from './TvParty.module.css'

const PRESETS = ['Alex', 'Sam', 'Charlie', 'Jordan', 'Morgan', 'Riley', 'Casey', 'Quinn'] as const

const GAMES: { id: GameId; name: string; tag: string; blurb: string }[] = [
  {
    id: 'blackjack',
    name: 'Blackjack',
    tag: 'Recommandé TV',
    blurb: 'Passe la télécommande à chaque tour.',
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
  const setScreen = usePartyStore((s) => s.setScreen)
  const setActiveGame = usePartyStore((s) => s.setActiveGame)
  const [name, setName] = useState('')

  function addPreset(n: string) {
    addPlayer(n)
  }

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
      <button
        type="button"
        className={styles.back}
        data-tv-back
        onClick={() => setScreen('home')}
      >
        ← Accueil
      </button>

      <h1 className={styles.title}>Salon TV</h1>
      <p className={styles.lead}>
        Tout le monde joue sur le même écran. Ajoute les joueurs du canapé, lance une table, puis
        passe la télécommande à celui dont c’est le tour.
      </p>

      <p className={styles.hint} role="note">
        <span>
          <span className={styles.kbd}>↑</span>
          <span className={styles.kbd}>↓</span>
          <span className={styles.kbd}>←</span>
          <span className={styles.kbd}>→</span> naviguer
        </span>
        <span>
          <span className={styles.kbd}>OK</span> valider
        </span>
        <span>
          <span className={styles.kbd}>Retour</span> écran précédent
        </span>
      </p>

      <section className={styles.section} aria-labelledby="tv-seats">
        <h2 id="tv-seats">Joueurs sur le canapé ({players.length}/8)</h2>
        <div className={styles.seats}>
          {players.map((p) => (
            <div key={p.id} className={styles.seat}>
              <div>
                <div className={styles.seatName}>{p.name}</div>
                <div className={styles.seatMeta}>
                  {p.coins.toLocaleString('fr-FR')} {CURRENCY}
                </div>
              </div>
              <button
                type="button"
                className={styles.remove}
                onClick={() => removePlayer(p.id)}
                aria-label={`Retirer ${p.name}`}
              >
                Retirer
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
              onClick={() => addPreset(n)}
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
            placeholder="Prénom personnalisé"
            aria-label="Prénom du joueur"
          />
          <button type="submit" disabled={players.length >= 8 || !name.trim()}>
            Ajouter
          </button>
        </form>
      </section>

      <section className={styles.section} aria-labelledby="tv-games">
        <h2 id="tv-games">Lancer une table</h2>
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
          <p className={styles.warn}>Ajoute au moins un joueur pour lancer une table.</p>
        )}
      </section>
    </div>
  )
}
