import { usePartyStore } from '../store/partyStore'
import { useAuthStore } from '../store/authStore'
import styles from './SipGiftBar.module.css'

/** Distribue les gorgées gagnées (ex. blackjack naturel) aux autres joueurs du salon. */
export function SipGiftBar() {
  const players = usePartyStore((s) => s.players)
  const giftSip = usePartyStore((s) => s.giftSip)
  const meId = useAuthStore((s) => s.user?.id) ?? usePartyStore((s) => s.focusPlayerId)
  const me = players.find((p) => p.id === meId)
  if (!me || me.sipBank <= 0) return null

  const others = players.filter((p) => p.id !== me.id)
  if (others.length === 0) {
    return (
      <div className={styles.bar} role="status">
        Tu as <strong>{me.sipBank}</strong> gorgée{me.sipBank > 1 ? 's' : ''} à distribuer — attends
        d’autres joueurs au salon.
      </div>
    )
  }

  return (
    <div className={styles.bar} role="region" aria-label="Distribuer des gorgées">
      <p>
        <strong>{me.sipBank}</strong> gorgée{me.sipBank > 1 ? 's' : ''} à offrir :
      </p>
      <div className={styles.row}>
        {others.map((p) => (
          <button
            key={p.id}
            type="button"
            className={styles.btn}
            onClick={() => giftSip(me.id, p.id, 1)}
          >
            → {p.name}
          </button>
        ))}
      </div>
    </div>
  )
}
