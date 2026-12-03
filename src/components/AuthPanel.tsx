import { useState, type FormEvent } from 'react'
import { supabaseConfigured, useAuthStore } from '../store/authStore'
import { usePartyStore } from '../store/partyStore'
import { CURRENCY } from '../shop/catalog'
import { DAILY_COINS } from '../lib/economy'
import styles from './AuthPanel.module.css'

export function AuthPanel() {
  const setScreen = usePartyStore((s) => s.setScreen)
  const session = useAuthStore((s) => s.session)
  const profile = useAuthStore((s) => s.profile)
  const error = useAuthStore((s) => s.error)
  const pendingEmailConfirm = useAuthStore((s) => s.pendingEmailConfirm)
  const signIn = useAuthStore((s) => s.signIn)
  const signUp = useAuthStore((s) => s.signUp)
  const signOut = useAuthStore((s) => s.signOut)
  const resetPassword = useAuthStore((s) => s.resetPassword)

  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setResetSent(false)
    const ok = mode === 'in' ? await signIn(email, password) : await signUp(email, password, name)
    if (ok) setPassword('')
    setBusy(false)
  }

  async function onReset() {
    if (!email.trim()) return
    setBusy(true)
    setResetSent(false)
    const ok = await resetPassword(email)
    if (ok) setResetSent(true)
    setBusy(false)
  }

  return (
    <div className={styles.page}>
      <button type="button" className={styles.back} onClick={() => setScreen('home')}>
        ← Accueil
      </button>
      <header className={styles.head}>
        <h1>Compte salon</h1>
        <p>
          Compte en ligne (Supabase) · {DAILY_COINS} {CURRENCY} / jour · reset minuit · 18+
        </p>
      </header>

      {!supabaseConfigured && (
        <p className={styles.warn}>
          Mode local : configure <code>VITE_SUPABASE_URL</code> et{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> (voir docs/BACKEND.md). Le lobby hors-ligne reste
          jouable.
        </p>
      )}

      {session && profile ? (
        <div className={styles.card}>
          <p>
            Connecté : <strong>{profile.display_name}</strong>
          </p>
          <p>
            Solde perso : <strong>{profile.coins} {CURRENCY}</strong>
          </p>
          <p className={styles.muted}>Dernier reset : {profile.last_daily_reset}</p>
          <button type="button" className={styles.btn} onClick={() => void signOut()}>
            Se déconnecter
          </button>
        </div>
      ) : (
        <form className={styles.card} onSubmit={onSubmit}>
          <div className={styles.tabs}>
            <button type="button" className={mode === 'in' ? styles.on : ''} onClick={() => setMode('in')}>
              Connexion
            </button>
            <button type="button" className={mode === 'up' ? styles.on : ''} onClick={() => setMode('up')}>
              Créer un compte
            </button>
          </div>
          {mode === 'up' && (
            <label>
              Pseudo
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} required />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <label>
            Mot de passe
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            />
          </label>
          {pendingEmailConfirm && (
            <p className={styles.muted} role="status">
              Compte créé : vérifie ton e-mail pour confirmer, puis reconnecte-toi.
            </p>
          )}
          {resetSent && (
            <p className={styles.muted} role="status">
              Si un compte existe, un e-mail de réinitialisation a été envoyé.
            </p>
          )}
          {error && <p className={styles.err}>{error}</p>}
          <button type="submit" className={styles.btn} disabled={busy || !supabaseConfigured}>
            {busy ? '…' : mode === 'in' ? 'Entrer au salon' : 'Créer le compte'}
          </button>
          {mode === 'in' && (
            <button
              type="button"
              className={styles.link}
              disabled={busy || !supabaseConfigured || !email.trim()}
              onClick={() => void onReset()}
            >
              Mot de passe oublié
            </button>
          )}
        </form>
      )}
    </div>
  )
}
