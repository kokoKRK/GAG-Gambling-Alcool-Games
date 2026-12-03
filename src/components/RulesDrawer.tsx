import { useState } from 'react'
import styles from './RulesDrawer.module.css'

export function RulesDrawer() {
  const [open, setOpen] = useState(false)

  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.trigger} onClick={() => setOpen(true)}>
        Règles
      </button>
      {open && (
        <div className={styles.overlay} role="presentation" onClick={() => setOpen(false)}>
          <aside
            className={styles.panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rules-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className={styles.head}>
              <h2 id="rules-title">Règles GAG</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer">
                ×
              </button>
            </header>
            <div className={styles.body}>
              <p>
                <strong>18+ uniquement.</strong> Aucun argent réel. Les jetons sont virtuels. Les
                gorgées sont une mécanique de soirée — buvez responsablement.
              </p>
              <h3>Conversion</h3>
              <p>Par défaut, 25 jetons perdus ≈ 1 gorgée (arrondi au supérieur, minimum 1).</p>
              <h3>Blackjack</h3>
              <p>Battre le croupier sans dépasser 21. Doubler autorisé sur 2 cartes. BJ naturel 3:2.</p>
              <h3>Roulette</h3>
              <p>Européenne (0–36). Rouge/noir, pair/impair, douzaines, plein.</p>
              <h3>Poker</h3>
              <p>Hold&apos;em simplifié, blinds 10/20. Fold, check, call, raise. Showdown ou fold gagne le pot.</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
