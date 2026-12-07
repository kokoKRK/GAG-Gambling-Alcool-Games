import { isTvMode } from '../lib/tvMode'
import { gorgeLabel } from '../lib/tvEconomy'
import { usePartyStore } from '../store/partyStore'
import { useAuthStore } from '../store/authStore'
import styles from './SipGiftBar.module.css'

/** Distribue les gorgées gagnées aux autres joueurs (pénalité). */
export function SipGiftBar() {
  const players = usePartyStore((s) => s.players)
  const giftSip = usePartyStore((s) => s.giftSip)
  const focusId = usePartyStore((s) => s.focusPlayerId)
  const meId = useAuthStore((s) => s.user?.id) ?? focusId
  const tv = isTvMode()

  const donors = tv
    ? players.filter((p) => p.sipBank > 0)
    : players.filter((p) => p.id === meId && p.sipBank > 0)

  if (donors.length === 0) return null

  return (
    <div className={styles.bar} role="region" aria-label="Distribuer des gorgées">
      {donors.map((donor) => {
        const others = players.filter((p) => p.id !== donor.id)
        if (others.length === 0) {
          return (
            <p key={donor.id}>
              <strong>{donor.name}</strong> a {gorgeLabel(donor.sipBank)} à distribuer — ajoute des
              joueurs.
            </p>
          )
        }
        return (
          <div key={donor.id} className={styles.block}>
            <p>
              <strong>{donor.name}</strong> : {gorgeLabel(donor.sipBank)} à offrir (pénalité) :
            </p>
            <div className={styles.row}>
              {others.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={styles.btn}
                  onClick={() => giftSip(donor.id, p.id, 1)}
                >
                  → {p.name}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
