import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useRemoteHost } from '../remote/hostStore'
import { joinUrl } from '../remote/protocol'
import styles from './PhoneInvite.module.css'

/** Sur la TV : QR code + code à taper pour que les téléphones rejoignent. */
export function PhoneInvite() {
  const code = useRemoteHost((s) => s.code)
  const status = useRemoteHost((s) => s.status)
  const linkKind = useRemoteHost((s) => s.linkKind)
  const phones = useRemoteHost((s) => s.phones)
  const start = useRemoteHost((s) => s.start)
  const newCode = useRemoteHost((s) => s.newCode)
  const unsupported = useRemoteHost((s) => s.unsupported)
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    void start()
  }, [start])

  const url = code ? joinUrl(code) : ''

  useEffect(() => {
    if (!url) return
    let alive = true
    QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: '#0a0a0b', light: '#f2e8d5' } })
      .then((data) => alive && setQr(data))
      .catch(() => alive && setQr(null))
    return () => {
      alive = false
    }
  }, [url])

  const online = phones.filter((p) => p.online).length

  if (unsupported) {
    return (
      <div className={styles.invite}>
        <p className={styles.meta}>
          📱 Les téléphones ne peuvent rejoindre que si la télé ouvre GAG en <strong>https</strong> (version en
          ligne). Ici la page est en http.
        </p>
      </div>
    )
  }

  return (
    <div className={styles.invite} aria-labelledby="invite-title">
      <div className={styles.qrBox}>
        {qr ? <img src={qr} alt={`QR code pour rejoindre : ${url}`} className={styles.qr} /> : <div className={styles.qr} />}
      </div>
      <div className={styles.text}>
        <h2 id="invite-title" className={styles.h}>
          Jouer avec son téléphone
        </h2>
        <p className={styles.lead}>Scanne le QR code, ou ouvre GAG sur ton téléphone et tape le code :</p>
        <p className={styles.code} aria-label={`Code ${code ?? ''}`}>
          {code ?? '······'}
        </p>
        <p className={styles.meta}>
          {status === 'online'
            ? `${online} téléphone${online > 1 ? 's' : ''} connecté${online > 1 ? 's' : ''}`
            : status === 'error'
              ? 'Connexion temps réel en échec, nouvel essai…'
              : 'Connexion…'}
          {linkKind === 'local' ? ' · mode local (même navigateur)' : ''}
        </p>
        <button type="button" className={styles.reset} onClick={() => void newCode()}>
          Nouveau code
        </button>
      </div>
    </div>
  )
}
