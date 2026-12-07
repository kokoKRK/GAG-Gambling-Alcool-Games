import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { isTvMode } from '../lib/tvMode'
import { usePartyStore } from '../store/partyStore'
import styles from './AgeGate.module.css'

export function AgeGate() {
  const verifyAge = usePartyStore((s) => s.verifyAge)
  const setScreen = usePartyStore((s) => s.setScreen)
  const enterRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isTvMode()) return
    enterRef.current?.focus()
  }, [])

  function enter() {
    verifyAge()
    if (isTvMode()) setScreen('tv-party')
  }

  return (
    <section className={styles.gate} aria-labelledby="age-title">
      <motion.div
        className={styles.panel}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        <p className={styles.brand}>GAG</p>
        <h1 id="age-title" className={styles.title}>
          Gambling Alcool Games
        </h1>
        <p className={styles.lead}>
          Soirée casino + gorgées. Aucun argent réel. Réservé aux personnes majeures.
        </p>
        <div className={styles.badge} role="note">
          18+ obligatoire
        </div>
        <p className={styles.legal}>
          En continuant, tu confirmes avoir <strong>18 ans ou plus</strong>, boire de façon
          responsable, et comprendre que GAG est un jeu de société — pas un casino en ligne.
        </p>
        <div className={styles.actions}>
          <button ref={enterRef} type="button" className={styles.enter} onClick={enter} autoFocus>
            J&apos;ai 18 ans ou plus — entrer
          </button>
          <a className={styles.exit} href="https://www.joueurs-info-service.fr/" rel="noreferrer">
            J&apos;ai moins de 18 ans
          </a>
          <p className={styles.help}>
            Aide :{' '}
            <a href="https://www.alcool-info-service.fr/" rel="noreferrer">
              Alcool Info Service
            </a>
          </p>
        </div>
      </motion.div>
    </section>
  )
}
