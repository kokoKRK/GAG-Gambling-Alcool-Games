import { useState, type CSSProperties, type FormEvent } from 'react'
import { REBUY_LABEL, sipLabel, START_STOCK } from '../core/sips'
import { usePhoneStore } from '../remote/phoneStore'
import { GIVE_PREFIX, readJoinCode, REBUY_PREFIX, type PhoneButton } from '../remote/protocol'
import { Celebration } from '../ui/Celebration'
import { CardRow } from '../ui/PlayingCard'
import { Skyline } from '../ui/Skyline'
import styles from './phone.module.css'

/** Le téléphone = manette. Rejoint la télé avec un code (QR), sans compte. */
export function PhoneApp() {
  const status = usePhoneStore((s) => s.status)
  const envelope = usePhoneStore((s) => s.envelope)

  return (
    <>
      <Skyline />
      {status === 'idle' || status === 'refused' ? <JoinForm /> : status === 'joining' || !envelope ? <Connecting /> : <Controller />}
    </>
  )
}

function JoinForm() {
  const error = usePhoneStore((s) => s.error)
  const savedCode = usePhoneStore((s) => s.code)
  const savedName = usePhoneStore((s) => s.name)
  const join = usePhoneStore((s) => s.join)
  const [code, setCode] = useState(() => readJoinCode() ?? savedCode)
  const [name, setName] = useState(savedName)
  const [adult, setAdult] = useState(false)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (adult) void join(code, name)
  }

  return (
    <main className={styles.page}>
      <p className={styles.brand}><span>GAG</span> casino</p>
      <h1 className={styles.title}>Rejoindre la partie</h1>
      <p className={styles.lead}>Ton téléphone devient ta manette : tes mises, tes cartes, tes gorgées.</p>
      <form className={styles.form} onSubmit={submit}>
        <label>
          Code affiché sur la télé
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={8}
            placeholder="ex. K7RM2X"
          />
        </label>
        <label>
          Ton pseudo
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="nickname" placeholder="Ton prénom" />
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          J’ai 18 ans ou plus et je bois de façon responsable.
        </label>
        {error && <p className={styles.error}>{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={!adult || !name.trim() || code.trim().length < 4}>
          Rejoindre
        </button>
      </form>
      <p className={styles.foot}>
        Aucun argent réel · aucun compte · <a href="?tv">c’est la télé ? ouvrir le mode TV</a>
      </p>
    </main>
  )
}

function Connecting() {
  const code = usePhoneStore((s) => s.code)
  const link = usePhoneStore((s) => s.link)
  const leave = usePhoneStore((s) => s.leave)
  return (
    <main className={styles.page}>
      <p className={styles.brand}><span>GAG</span> casino</p>
      <h1 className={styles.title}>Connexion à la télé…</h1>
      <p className={styles.lead}>
        Salon <strong>{code}</strong>
        {link === 'error' ? ' · réseau indisponible, nouvel essai…' : ''}
      </p>
      <p className={styles.lead}>Vérifie que GAG est ouvert sur la télé avec ce code.</p>
      <button type="button" className="btn" onClick={leave}>
        Annuler
      </button>
    </main>
  )
}

function buttonClass(b: PhoneButton): string {
  const tone = b.tone ? styles[`tone_${b.tone}`] : ''
  return `${styles.btn} ${tone} ${b.active ? styles.activeBtn : ''}`
}

function Controller() {
  const envelope = usePhoneStore((s) => s.envelope)!
  const code = usePhoneStore((s) => s.code)
  const press = usePhoneStore((s) => s.press)
  const leave = usePhoneStore((s) => s.leave)
  const { view } = envelope

  return (
    <main className={`${styles.page} ${styles.controller} ${view.yourTurn ? styles.turn : ''}`} aria-live="polite">
      <header className={styles.bar} style={{ '--seat': envelope.color } as CSSProperties}>
        <span className={styles.dot} style={{ background: envelope.color }} />
        <strong className={styles.me}>{envelope.name}</strong>
        <span className={`${styles.counter} ${envelope.stock === 0 ? styles.counterEmpty : ''}`} title="Réserve : gorgées qu'il te reste à miser">
          <small>RÉSERVE</small>
          {envelope.stock}
        </span>
        <span className={styles.counter} title="Gorgées bues">
          <small>BU</small>
          {envelope.drunk}
        </span>
        <span className={styles.counter} title="Gorgées distribuées">
          <small>DONNÉ</small>
          {envelope.given}
        </span>
      </header>

      {envelope.toGive > 0 && (
        <section className={styles.give} aria-labelledby="give-title">
          <h2 id="give-title">Tu as {sipLabel(envelope.toGive)} à distribuer</h2>
          <p>Touche un joueur pour lui faire boire une gorgée.</p>
          <div className={styles.mates}>
            {envelope.mates.map((m) => (
              <button key={m.id} type="button" className={styles.mate} style={{ '--seat': m.color } as CSSProperties} onClick={() => void press(`${GIVE_PREFIX}${m.id}`)}>
                <span className={styles.dot} style={{ background: m.color }} /> {m.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {view.yourTurn && <div key={view.title} className={styles.turnFlash} aria-hidden />}
      {view.celebrate && <Celebration key={view.celebrate} title={view.celebrate} />}
      <ReceivedPopup />
      {envelope.stock === 0 && <RebuyPanel onPick={(how) => void press(`${REBUY_PREFIX}${how}`)} />}

      <h1 className={styles.viewTitle}>{view.title}</h1>
      {view.status && <p className={styles.status}>{view.status}</p>}

      {view.cards && view.cards.length > 0 && (
        <div className={styles.hand}>
          {view.cardsLabel && <p className={styles.cardsLabel}>{view.cardsLabel}</p>}
          <div className="felt cut" style={{ border: 0, padding: '1rem 0.8rem', width: '100%', display: 'grid', justifyItems: 'center' }}>
            <CardRow cards={view.cards} size="lg" />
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

      <div className={view.layout === 'grid' ? styles.grid : styles.buttons}>
        {view.buttons.map((b) => (
          <button key={b.id} type="button" disabled={b.disabled} className={buttonClass(b)} aria-pressed={b.active} onClick={() => void press(b.id)}>
            {b.label}
          </button>
        ))}
      </div>

      <footer className={styles.footer}>
        <span>Salon {code}</span>
        <button type="button" className={styles.link} onClick={leave}>
          Quitter
        </button>
      </footer>
    </main>
  )
}

/** « Léa te fait boire 2 gorgées ! » : s'affiche chez celui qui reçoit, jusqu'à ce qu'il valide. */
function ReceivedPopup() {
  const received = usePhoneStore((s) => s.received)
  const dismiss = usePhoneStore((s) => s.dismissReceived)
  if (!received) return null
  return (
    <div className={styles.popupBackdrop} role="alertdialog" aria-modal="true" aria-labelledby="received-title">
      <div key={received.id} className={styles.popup} style={{ '--seat': received.color } as CSSProperties}>
        <p className={styles.popupKicker}>Cadeau empoisonné</p>
        <h2 id="received-title" className={styles.popupTitle}>
          <span style={{ color: received.color }}>{received.from}</span> te fait boire
        </h2>
        <p className={`${styles.popupCount} num`}>{received.n}</p>
        <p className={styles.popupUnit}>{received.n > 1 ? 'gorgées' : 'gorgée'}</p>
        <button type="button" className="btn btn-primary" onClick={dismiss} autoFocus>
          Santé !
        </button>
      </div>
    </div>
  )
}

/** Réserve vide : on la recharge contre 5 shots ou un cul sec, au choix. */
function RebuyPanel({ onPick }: { onPick: (how: 'shots' | 'culsec') => void }) {
  return (
    <div className={styles.popupBackdrop} role="alertdialog" aria-modal="true" aria-labelledby="rebuy-title">
      <div className={`${styles.popup} ${styles.rebuy}`}>
        <p className={styles.popupKicker}>Réserve à sec</p>
        <h2 id="rebuy-title" className={styles.popupTitle}>Tu as perdu toutes tes gorgées</h2>
        <p className={styles.rebuyLead}>
          Pour récupérer <strong className="num">{START_STOCK}</strong> gorgées, choisis ton prix :
        </p>
        <button type="button" className="btn btn-primary" onClick={() => onPick('shots')}>
          🥃 {REBUY_LABEL.shots}
        </button>
        <button type="button" className="btn btn-danger" onClick={() => onPick('culsec')}>
          🍺 {REBUY_LABEL.culsec}
        </button>
        <p className={styles.rebuyNote}>Toute la table le verra sur la télé. On boit, puis on rejoue.</p>
      </div>
    </div>
  )
}
