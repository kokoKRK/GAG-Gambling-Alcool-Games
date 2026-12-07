import { usePartyStore } from '../core/party'
import { partyAwards, sipLabel } from '../core/sips'
import type { PhoneView } from '../remote/protocol'
import { usePhoneViews } from '../remote/usePhoneViews'
import styles from './tv.module.css'

export function Recap() {
  const players = usePartyStore((s) => s.players)
  const go = usePartyStore((s) => s.go)
  const newParty = usePartyStore((s) => s.newParty)
  const ranked = [...players].sort((a, b) => b.drunk - a.drunk)
  const awards = partyAwards(players)

  const views: Record<string, PhoneView> = {}
  ranked.forEach((p, i) => {
    views[p.id] = {
      title: `Bilan : ${i + 1}${i === 0 ? 'er' : 'e'} sur ${ranked.length}`,
      status: `Tu as bu ${sipLabel(p.drunk)} et fait boire ${sipLabel(p.given)}.`,
      buttons: [{ id: 'lobby', label: 'Retour au salon', tone: 'primary' }],
    }
  })
  usePhoneViews('recap', views, (_pid, action) => {
    if (action === 'lobby') go('lobby')
  })

  return (
    <div className={styles.recap}>
      <h1 className={styles.recapTitle}>Bilan de soirée</h1>
      <p className="muted">{sipLabel(awards.total)} bues au total. Pensez à boire de l’eau !</p>
      <div className={styles.awards}>
        <div className="panel">
          <p className={styles.awardLabel}>🍺 Le plus assoiffé</p>
          <p className={styles.awardName}>{awards.thirstiest ? `${awards.thirstiest.name} (${awards.thirstiest.drunk})` : '—'}</p>
        </div>
        <div className="panel">
          <p className={styles.awardLabel}>🎁 Le plus généreux</p>
          <p className={styles.awardName}>{awards.generous ? `${awards.generous.name} (${awards.generous.given})` : '—'}</p>
        </div>
      </div>
      <table className={`panel ${styles.table}`}>
        <thead>
          <tr>
            <th>#</th>
            <th>Joueur</th>
            <th>Bues</th>
            <th>Distribuées</th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((p, i) => (
            <tr key={p.id}>
              <td>{i + 1}</td>
              <td>
                <span className={styles.dot} style={{ background: p.color }} /> {p.name}
              </td>
              <td>{p.drunk}</td>
              <td>{p.given}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.actions}>
        <button type="button" className="btn btn-primary" data-tv-back onClick={() => go('lobby')} autoFocus>
          Retour au salon
        </button>
        <button type="button" className="btn btn-danger" onClick={newParty}>
          Nouvelle soirée (remet à zéro)
        </button>
      </div>
    </div>
  )
}
