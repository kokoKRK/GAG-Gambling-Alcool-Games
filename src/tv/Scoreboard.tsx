import { useEffect, useState, type CSSProperties } from 'react'
import { usePartyStore } from '../core/party'
import { boardRows, stockOf } from '../core/sips'
import { hostId, nameOf, useSeated } from './players'
import styles from './Scoreboard.module.css'

/**
 * Tableau des scores de fin de manche, en grand sur la télé. Il apparaît quelques
 * secondes après la fin de la manche et suit en direct les gorgées distribuées.
 */
export function Scoreboard() {
  const board = usePartyStore((s) => s.board)
  const events = usePartyStore((s) => s.events)
  const players = useSeated()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!board || now >= board.showAt) return
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, board.showAt - Date.now()) + 20)
    return () => clearTimeout(t)
  }, [board, now])

  if (!board || now < board.showAt || players.length === 0) return null
  const rows = boardRows(players, events, board.fromEvent)
  const lastGive = [...events].reverse().find((e) => e.kind === 'give' && e.id > board.fromEvent)
  const pending = rows.reduce((s, r) => s + r.toGive, 0)
  const host = hostId(players)
  const reserve = (id: string) => stockOf(players.find((p) => p.id === id) ?? { stock: 0 })

  return (
    <div className={styles.overlay} role="region" aria-label="Tableau des scores">
      <div className={`panel ${styles.board}`}>
        <header className={styles.head}>
          <p className="kicker">Fin de manche</p>
          <h2>Tableau des scores</h2>
        </header>
        <div className={styles.table} role="table">
          <div className={`${styles.row} ${styles.th}`} role="row">
            <span role="columnheader">Joueur</span>
            <span role="columnheader">À boire</span>
            <span role="columnheader">À distribuer</span>
            <span role="columnheader">Réserve</span>
            <span role="columnheader">Total bu</span>
          </div>
          {rows.map((r) => (
            <div key={r.id} className={styles.row} role="row" style={{ '--seat': r.color } as CSSProperties}>
              <span className={styles.name} role="cell">
                <i className={styles.dot} />
                {r.name}
                {r.id === host && ' 👑'}
              </span>
              <span role="cell" className={styles.drinkCell}>
                <b key={r.toDrink} className={`num ${styles.big} ${r.toDrink > 0 ? styles.drink : styles.zero}`}>
                  {r.toDrink}
                </b>
              </span>
              <span role="cell" className={styles.giveCell}>
                <b key={r.toGive} className={`num ${styles.big} ${r.toGive > 0 ? styles.give : styles.zero}`}>
                  {r.toGive}
                </b>
              </span>
              <span role="cell" className={`num ${styles.total} ${reserve(r.id) === 0 ? styles.drink : ''}`}>
                {reserve(r.id) === 0 ? 'À SEC' : reserve(r.id)}
              </span>
              <span role="cell" className={`num ${styles.total}`}>
                {r.drunk}
              </span>
            </div>
          ))}
        </div>
        <footer className={styles.foot}>
          {lastGive && lastGive.kind === 'give' && (
            <p key={lastGive.id} className={styles.last}>
              <strong>{nameOf(players, lastGive.pid)}</strong> fait boire <strong>{nameOf(players, lastGive.to)}</strong>
            </p>
          )}
          <p className="muted">
            {pending > 0
              ? 'Gagnants : touchez un joueur sur votre téléphone pour lui faire boire vos gorgées.'
              : `Tout le monde boit ! ${nameOf(players, host ?? '')} lance la suite depuis son téléphone.`}
          </p>
        </footer>
      </div>
    </div>
  )
}
