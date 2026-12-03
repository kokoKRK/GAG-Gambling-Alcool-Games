import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { drawChallenge } from '../data/challenges'
import styles from './ChallengeDeck.module.css'

export function ChallengeDeck() {
  const [card, setCard] = useState<string | null>(null)

  return (
    <section className={styles.wrap} aria-label="Défis de soirée">
      <h2>Défi surprise</h2>
      <p>Entre deux mains, tire une carte pour relancer la table.</p>
      <button type="button" className={styles.draw} onClick={() => setCard(drawChallenge())}>
        Tirer un défi
      </button>
      <AnimatePresence mode="wait">
        {card && (
          <motion.p
            key={card}
            className={styles.card}
            initial={{ opacity: 0, rotate: -2, y: 8 }}
            animate={{ opacity: 1, rotate: 0, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {card}
          </motion.p>
        )}
      </AnimatePresence>
    </section>
  )
}
