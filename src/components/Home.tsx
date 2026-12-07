import { motion } from 'framer-motion'
import { setTvMode } from '../lib/tvMode'
import { usePartyStore } from '../store/partyStore'
import styles from './Home.module.css'

const TABLES = [
  {
    id: 'blackjack' as const,
    name: 'Blackjack',
    tag: 'Objectif 21',
    blurb: 'Tire, reste ou double ta mise en GAG$.',
  },
  {
    id: 'roulette' as const,
    name: 'Roulette',
    tag: 'La bille décide',
    blurb: 'Mise tes GAG$ sur rouge, noir ou un numéro.',
  },
  {
    id: 'poker' as const,
    name: 'Poker',
    tag: 'Hold\'em maison',
    blurb: 'Bluff, relance et remporte le pot en GAG$.',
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
          Casino de soirée en ligne · GAG$ virtuels · 18+
        </p>
        <div className={styles.ctaRow}>
          <button type="button" className={styles.primary} onClick={() => setScreen('online')}>
            Créer ou rejoindre un salon
          </button>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => {
              setTvMode(true)
              window.dispatchEvent(new CustomEvent('gag-tv-mode', { detail: true }))
              setScreen('tv-party')
            }}
          >
            Mode TV (télécommande)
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
                setScreen('online')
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
          Tu confirmes avoir 18 ans. En ligne : un salon avec code, chacun sur son appareil. Sur
          Google TV : mode TV, un seul écran, la télécommande passe de main en main.
        </p>
      </section>
    </div>
  )
}
