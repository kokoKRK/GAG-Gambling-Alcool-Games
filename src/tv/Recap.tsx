import { useState } from 'react'
import { usePartyStore } from '../core/party'
import { partyAwards, sipLabel } from '../core/sips'
import type { PhoneView } from '../remote/protocol'
import { usePhoneViews } from '../remote/usePhoneViews'
import { hostId, useSeated } from './players'
import styles from './tv.module.css'

export function Recap() {
  const players = usePartyStore((s) => s.players)
  const go = usePartyStore((s) => s.go)
  const newParty = usePartyStore((s) => s.newParty)
  const ranked = [...players].sort((a, b) => b.drunk - a.drunk)
  const awards = partyAwards(players)
  const host = hostId(useSeated())
  const [confirmReset, setConfirmReset] = useState(false)

  const views: Record<string, PhoneView> = {}
  ranked.forEach((p, i) => {
    views[p.id] = {
      title: `Bilan : ${i + 1}${i === 0 ? 'er' : 'e'} sur ${ranked.length}`,
      status: `Tu as bu ${sipLabel(p.drunk)} et fait boire ${sipLabel(p.given)}.`,
      buttons:
        p.id !== host
          ? []
          : confirmReset
            ? [
                { id: 'reset-yes', label: '👑 Oui, tout remettre à zéro', tone: 'danger' },
                { id: 'reset-no', label: 'Non, annuler' },
              ]
            : [
                { id: 'lobby', label: '👑 Retour au salon', tone: 'primary' },
                { id: 'reset', label: '👑 Nouvelle soirée (remise à zéro)', tone: 'danger' },
              ],
    }
  })
  usePhoneViews('recap', views, (pid, action) => {
    if (pid !== host) return
    if (action === 'lobby') go('lobby')
    if (action === 'reset') setConfirmReset(true)
    if (action === 'reset-no') setConfirmReset(false)
    if (action === 'reset-yes') newParty()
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
      <p className={styles.hostHint}>👑 Le chef revient au salon ou relance une soirée depuis son téléphone.</p>
    </div>
  )
}
