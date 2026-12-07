import { useState, type FormEvent } from 'react'
import type { Card } from '../games/cards'
import { readJoinCode } from '../remote/protocol'
import { usePhoneStore } from '../remote/phoneStore'
import { gorgeLabel } from '../lib/tvEconomy'
import { CardView } from './CardView'
import styles from './PhoneController.module.css'

/** Téléphone = manette. Rejoint la TV avec un code (QR), sans compte. */
export function PhoneController() {
  const status = usePhoneStore((s) => s.status)
  const envelope = usePhoneStore((s) => s.envelope)
  const link = usePhoneStore((s) => s.link)
  const error = usePhoneStore((s) => s.error)
  const savedCode = usePhoneStore((s) => s.code)
  const savedName = usePhoneStore((s) => s.name)
  const join = usePhoneStore((s) => s.join)
  const leave = usePhoneStore((s) => s.leave)
  const press = usePhoneStore((s) => s.press)

  const [code, setCode] = useState(() => readJoinCode() ?? savedCode)
  const [name, setName] = useState(savedName)
  const [adult, setAdult] = useState(false)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!adult) return
    void join(code, name)
  }

  if (status === 'idle' || status === 'refused') {
    return (
      <section className={styles.page} aria-labelledby="join-title">
        <p className={styles.brand}>GAG</p>
        <h1 id="join-title" className={styles.title}>
          Rejoindre la télé
        </h1>
        <p className={styles.lead}>Ton téléphone devient ta manette : tes mises, tes cartes, tes gorgées.</p>
        <form className={styles.form} onSubmit={submit}>
          <label>
            Code du salon
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={8}
              placeholder="ex. K7RM2X"
            />
          </label>
          <label>
            Pseudo
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={16}
              autoComplete="nickname"
              placeholder="Ton prénom"
            />
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
            J’ai 18 ans ou plus. Je bois de façon responsable.
          </label>
          {error && <p className={styles.error}>{error}</p>}
          <button type="submit" className={styles.primary} disabled={!adult || !name.trim() || code.length < 4}>
            Rejoindre
          </button>
        </form>
        <p className={styles.foot}>
          Pas d’argent réel · aucun compte requis ·{' '}
          <a href="?tv=1">c’est la télé ? ouvrir le mode TV</a>
        </p>
      </section>
    )
  }

  if (status === 'joining' || !envelope) {
    return (
      <section className={styles.page}>
        <p className={styles.brand}>GAG</p>
        <h1 className={styles.title}>Connexion à la télé…</h1>
        <p className={styles.lead}>
          Salon <strong>{savedCode}</strong>
          {link === 'error' ? ' · réseau indisponible, nouvel essai…' : ''}
        </p>
        <p className={styles.lead}>Vérifie que GAG est bien ouvert sur la télé.</p>
        <button type="button" className={styles.ghost} onClick={leave}>
          Annuler
        </button>
      </section>
    )
  }

  const { view } = envelope
  return (
    <section className={`${styles.page} ${view.yourTurn ? styles.turn : ''}`} aria-live="polite">
      <header className={styles.bar}>
        <span className={styles.dot} style={{ background: envelope.color }} aria-hidden />
        <strong>{envelope.name}</strong>
        <span className={styles.wallet}>{gorgeLabel(envelope.wallet)}</span>
        <span className={styles.drunk} title="Gorgées bues">
          🍺 {envelope.drunk}
        </span>
      </header>

      <h1 className={styles.viewTitle}>{view.title}</h1>
      {view.status && <p className={styles.status}>{view.status}</p>}

      {view.cards && view.cards.length > 0 && (
        <div className={styles.hand}>
          {view.cardsLabel && <p className={styles.cardsLabel}>{view.cardsLabel}</p>}
          <div className={styles.cards}>
            {view.cards.map((c, i) => (
              <CardView key={`${i}-${c.rank}${c.suit}`} card={c as Card} dealIndex={i} />
            ))}
          </div>
        </div>
      )}

      {view.info && view.info.length > 0 && (
        <ul className={styles.info}>
          {view.info.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}

      <div className={styles.buttons}>
        {view.buttons.map((b) => (
          <button
            key={b.id}
            type="button"
            disabled={b.disabled}
            className={b.tone === 'primary' ? styles.primary : b.tone === 'danger' ? styles.danger : b.tone === 'chip' ? styles.chip : styles.btn}
            onClick={() => void press(b.id)}
          >
            {b.label}
          </button>
        ))}
      </div>

      <footer className={styles.footer}>
        <span>Salon {savedCode}</span>
        <button type="button" className={styles.link} onClick={leave}>
          Quitter
        </button>
      </footer>
    </section>
  )
}
