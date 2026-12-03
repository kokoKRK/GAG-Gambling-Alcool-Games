import { AnimatePresence, motion } from 'framer-motion'
import { useEffect } from 'react'
import { playSip } from '../lib/sound'
import { usePartyStore } from '../store/partyStore'
import styles from './SipToast.module.css'

export function SipToast() {
  const lastPenalty = usePartyStore((s) => s.lastPenalty)
  const players = usePartyStore((s) => s.players)
  const clearPenalty = usePartyStore((s) => s.clearPenalty)
  const player = players.find((p) => p.id === lastPenalty?.playerId)

  useEffect(() => {
    if (!lastPenalty) return
    playSip()
    const t = window.setTimeout(() => clearPenalty(), 6000)
    return () => window.clearTimeout(t)
  }, [lastPenalty, clearPenalty])

  return (
    <AnimatePresence>
      {lastPenalty && player && (
        <motion.aside
          className={styles.toast}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 40, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.35 }}
        >
          <div className={styles.shot} aria-hidden>
            <span className={styles.liquid} />
          </div>
          <div>
            <p className={styles.title}>
              {player.name} — {lastPenalty.sips} gorgée{lastPenalty.sips > 1 ? 's' : ''}
            </p>
            <p className={styles.reason}>{lastPenalty.reason}</p>
          </div>
          <button type="button" onClick={clearPenalty} className={styles.ok}>
            Bu !
          </button>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
