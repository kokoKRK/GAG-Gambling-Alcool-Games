import { motion } from 'framer-motion'
import { usePartyStore } from '../store/partyStore'
import styles from './Home.module.css'

const TABLES = [
  {
    id: 'blackjack' as const,
    name: 'Blackjack',
    tag: '21 ou gorgée',
    blurb: 'Tire, reste, double. Bust = tu bois.',
  },
  {
    id: 'roulette' as const,
    name: 'Roulette',
    tag: 'La bille décide',
    blurb: 'Mise sur rouge, noir, numéros. Perdu = shot virtuel.',
  },
  {
    id: 'poker' as const,
    name: 'Poker',
    tag: 'Hold\'em maison',
    blurb: 'Bluff, relance, showdown. Le tapis devient gorgées.',
  },
]

export function Home() {
  const setScreen = usePartyStore((s) => s.setScreen)
  const setActiveGame = usePartyStore((s) => s.setActiveGame)
  const players = usePartyStore((s) => s.players)

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.room} aria-hidden>
          <span className={styles.lamp} />
          <span className={`${styles.lamp} ${styles.lampB}`} />
          <span className={styles.felt} />
          <span className={`${styles.chip} ${styles.chipA}`} />
          <span className={`${styles.chip} ${styles.chipB}`} />
          <span className={`${styles.chip} ${styles.chipC}`} />        </div>
        <motion.p
          className={styles.brand}
          initial={{ opacity: 0, letterSpacing: '0.4em' }}
          animate={{ opacity: 1, letterSpacing: '-0.04em' }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        >
          GAG
        </motion.p>
        <p className={styles.expanded}>Gambling · Alcool · Games</p>
        <h1 className={styles.headline}>La table tourne. Le verre aussi.</h1>
        <p className={styles.sub}>
          Casino de soirée · jetons virtuels · gorgées réelles · 18+
        </p>
        <div className={styles.ctaRow}>
          <button type="button" className={styles.primary} onClick={() => setScreen('lobby')}>
            {players.length ? `Lobby (${players.length})` : 'Préparer la soirée'}
          </button>
          <button type="button" className={styles.secondary} onClick={() => setScreen('online')}>
            Salon en ligne
          </button>
          <button type="button" className={styles.secondary} onClick={() => setActiveGame('shop')}>
            Boutique GAG$
          </button>
          <span className={styles.pill}>Aucun argent réel</span>
        </div>
      </header>

      <section className={styles.tables} aria-label="Tables disponibles">
        {TABLES.map((table, i) => (
          <motion.button
            key={table.id}
            type="button"
            className={styles.table}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 + i * 0.08, duration: 0.45 }}
            onClick={() => {
              if (players.length < 1) {
                setScreen('lobby')
                return
              }
              setActiveGame(table.id)
            }}
          >
            <span className={styles.tableTag}>{table.tag}</span>
            <span className={styles.tableName}>{table.name}</span>
            <span className={styles.tableBlurb}>{table.blurb}</span>
          </motion.button>
        ))}
      </section>

      <section className={styles.how} aria-labelledby="how-title">
        <h2 id="how-title">Comment ça marche</h2>
        <p>
          Tu confirmes avoir 18 ans, tu ajoutes la table, tu mises des jetons virtuels. Quand tu
          perds, GAG convertit la perte en gorgées. Un seul téléphone suffit : chacun joue son tour.
        </p>
      </section>
    </div>
  )
}
