import { useState, type CSSProperties, type FormEvent } from 'react'
import { rebuyLabel, sipLabel, START_STOCK, TOKENS_PER_SHOT, TOKENS_PER_SIP, tokenLabel } from '../core/sips'
import { usePhoneStore } from '../remote/phoneStore'
import {
  APPROVE_PREFIX,
  DENY_PREFIX,
  GIVE_PREFIX,
  readJoinCode,
  REBUY_PREFIX,
  type PhoneApproval,
  type PhoneButton,
  type PhoneEnvelope,
} from '../remote/protocol'
import { Celebration } from '../ui/Celebration'
import { ChipIcon } from '../ui/ChipIcon'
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
  const [buying, setBuying] = useState(false)
  const { view } = envelope
  const showBuy = !envelope.rebuy && (envelope.stock === 0 || buying) && envelope.stock < START_STOCK

  return (
    <main className={`${styles.page} ${styles.controller} ${view.yourTurn ? styles.turn : ''}`} aria-live="polite">
      <header className={styles.bar} style={{ '--seat': envelope.color } as CSSProperties}>
        <span className={styles.dot} style={{ background: envelope.color }} />
        <strong className={styles.me}>{envelope.name}</strong>
        <span className={`${styles.counter} ${envelope.stock === 0 ? styles.counterEmpty : ''}`} title="Jetons : gorgées qu'il te reste à miser">
          <small>JETONS</small>
          <span className={styles.counterVal}>
            <ChipIcon size="0.85em" /> {envelope.stock}
          </span>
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

      {envelope.toGive > 0 && <GiveTable envelope={envelope} onGive={(id) => void press(`${GIVE_PREFIX}${id}`)} />}

      {envelope.stock > 0 && envelope.stock < START_STOCK && !envelope.rebuy && (
        <button type="button" className={styles.buyLink} onClick={() => setBuying(true)}>
          <ChipIcon size="1.1em" /> Racheter des jetons ({envelope.stock}/{START_STOCK})
        </button>
      )}
      {envelope.rebuy && (
        <div className={styles.pending} role="status">
          <span>
            ⏳ Demande au chef 👑 : <strong>+{tokenLabel(envelope.rebuy.n)}</strong> contre {rebuyLabel(envelope.rebuy)}
          </span>
          <button type="button" className={styles.link} onClick={() => void press(`${REBUY_PREFIX}cancel`)}>
            Annuler
          </button>
        </div>
      )}

      {view.yourTurn && <div key={view.title} className={styles.turnFlash} aria-hidden />}
      {view.celebrate && <Celebration key={view.celebrate} title={view.celebrate} short={/^(DOUBLE|SPLIT|21)/.test(view.celebrate)} />}
      <ReceivedPopup />
      {showBuy && (
        <RebuyPanel
          stock={envelope.stock}
          onSend={(sips, shots) => {
            setBuying(false)
            void press(`${REBUY_PREFIX}${sips}:${shots}`)
          }}
          onClose={envelope.stock > 0 ? () => setBuying(false) : undefined}
        />
      )}
      {envelope.approvals && envelope.approvals.length > 0 && (
        <ApprovalPanel
          req={envelope.approvals[0]}
          more={envelope.approvals.length - 1}
          onApprove={(pid) => void press(`${APPROVE_PREFIX}${pid}`)}
          onDeny={(pid) => void press(`${DENY_PREFIX}${pid}`)}
        />
      )}

      <h1 className={styles.viewTitle}>{view.title}</h1>
      {view.status && <p className={styles.status}>{view.status}</p>}

      {view.hands && view.hands.length > 0 && (
        <div className={styles.hands}>
          {view.hands.map((h, i) => (
            <div key={i} className={`${styles.splitHand} ${h.active ? styles.splitActive : ''}`}>
              <p className={styles.cardsLabel}>
                {h.label}
                {h.note && <strong className={styles.handNote}> · {h.note}</strong>}
              </p>
              <div className="felt cut" style={{ border: 0, padding: '0.6rem', width: '100%', display: 'grid', justifyItems: 'center' }}>
                <CardRow cards={h.cards} size={h.active ? 'md' : 'sm'} />
              </div>
            </div>
          ))}
        </div>
      )}

      {!view.hands?.length && view.cards && view.cards.length > 0 && (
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

/** Tableau des joueurs : touche une ligne pour faire boire une gorgée. */
function GiveTable({ envelope, onGive }: { envelope: PhoneEnvelope; onGive: (id: string) => void }) {
  return (
    <section className={styles.give} aria-labelledby="give-title">
      <h2 id="give-title">Tu as {sipLabel(envelope.toGive)} à distribuer</h2>
      <p>Touche un joueur : il boit 1 gorgée. Le tableau de la télé suit en direct.</p>
      <div className={styles.giveTable} role="table">
        <div className={`${styles.giveRow} ${styles.giveHead}`} role="row">
          <span role="columnheader">Joueur</span>
          <span role="columnheader">À boire</span>
          <span role="columnheader">Total bu</span>
        </div>
        {envelope.mates.map((m) => (
          <button
            key={m.id}
            type="button"
            role="row"
            className={`${styles.giveRow} ${styles.mate}`}
            style={{ '--seat': m.color } as CSSProperties}
            onClick={() => onGive(m.id)}
          >
            <span role="cell" className={styles.mateName}>
              <span className={styles.dot} style={{ background: m.color }} /> {m.name}
            </span>
            <b role="cell" key={m.toDrink} className={`num ${styles.mateDrink}`}>
              {m.toDrink}
            </b>
            <span role="cell" className="num">
              {m.drunk}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

/** Racheter des jetons : 1 gorgée = 1 jeton, 1 shot = 3 jetons. Le chef valide. */
function RebuyPanel({ stock, onSend, onClose }: { stock: number; onSend: (sips: number, shots: number) => void; onClose?: () => void }) {
  const [sips, setSips] = useState(0)
  const [shots, setShots] = useState(0)
  const n = sips * TOKENS_PER_SIP + shots * TOKENS_PER_SHOT
  const room = START_STOCK - stock - n
  return (
    <div className={styles.popupBackdrop} role="alertdialog" aria-modal="true" aria-labelledby="rebuy-title">
      <div className={`${styles.popup} ${styles.rebuy}`}>
        <p className={styles.popupKicker}>{stock === 0 ? 'Plus de jetons' : 'Racheter des jetons'}</p>
        <h2 id="rebuy-title" className={styles.popupTitle}>
          {stock === 0 ? 'Tu as perdu tous tes jetons' : `Tu as ${tokenLabel(stock)}`}
        </h2>
        <p className={styles.rebuyLead}>
          1 gorgée = <strong className="num">1</strong> jeton · 1 shot = <strong className="num">3</strong> jetons
          <br />
          <span className={styles.rebuyNote}>Maximum {START_STOCK} jetons en tout.</span>
        </p>
        <div className={styles.rebuyPick}>
          <button type="button" className="btn" disabled={room < TOKENS_PER_SIP} onClick={() => setSips(sips + 1)}>
            🍺 + 1 gorgée
          </button>
          <button type="button" className="btn" disabled={room < TOKENS_PER_SHOT} onClick={() => setShots(shots + 1)}>
            🥃 + 1 shot
          </button>
        </div>
        <p className={styles.rebuyTotal}>
          <ChipIcon size="1.2em" /> <span className="num">+{n}</span> {n > 1 ? 'jetons' : 'jeton'}
          {n > 0 && <small> · {rebuyLabel({ sips, shots })}</small>}
        </p>
        <button type="button" className="btn btn-primary" disabled={n === 0} onClick={() => onSend(sips, shots)}>
          Demander au chef 👑
        </button>
        {n > 0 && (
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              setSips(0)
              setShots(0)
            }}
          >
            Remettre à zéro
          </button>
        )}
        {onClose && (
          <button type="button" className={styles.link} onClick={onClose}>
            Fermer
          </button>
        )}
        <p className={styles.rebuyNote}>Tu bois, le chef du salon vérifie et valide sur son téléphone.</p>
      </div>
    </div>
  )
}

/** Téléphone du chef : il a vu le joueur boire, il valide (ou refuse) le rachat. */
function ApprovalPanel({ req, more, onApprove, onDeny }: { req: PhoneApproval; more: number; onApprove: (pid: string) => void; onDeny: (pid: string) => void }) {
  return (
    <div className={`${styles.popupBackdrop} ${styles.top}`} role="alertdialog" aria-modal="true" aria-labelledby="approve-title">
      <div key={req.pid} className={`${styles.popup} ${styles.rebuy}`} style={{ '--seat': req.color } as CSSProperties}>
        <p className={styles.popupKicker}>👑 Validation du chef</p>
        <h2 id="approve-title" className={styles.popupTitle}>
          <span style={{ color: req.color }}>{req.name}</span> rachète des jetons
        </h2>
        <p className={styles.rebuyTotal}>
          <ChipIcon size="1.2em" /> <span className="num">+{req.n}</span> {req.n > 1 ? 'jetons' : 'jeton'}
        </p>
        <p className={styles.rebuyLead}>
          À boire devant toi : <strong>{rebuyLabel(req)}</strong>
        </p>
        <button type="button" className="btn btn-primary" onClick={() => onApprove(req.pid)}>
          ✓ C'est bu, je valide
        </button>
        <button type="button" className="btn btn-danger" onClick={() => onDeny(req.pid)}>
          ✕ Refuser
        </button>
        {more > 0 && <p className={styles.rebuyNote}>Encore {more} demande{more > 1 ? 's' : ''} après celle-ci.</p>}
      </div>
    </div>
  )
}
