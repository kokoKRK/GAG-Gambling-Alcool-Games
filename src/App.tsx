import { useEffect, useState } from 'react'
import { AgeGate } from './components/AgeGate'
import { MuteToggle } from './components/MuteToggle'
import { SipToast } from './components/SipToast'
import { TvOnlyGate } from './components/TvOnlyGate'
import { TvParty } from './components/TvParty'
import { TvSoftRemote } from './components/TvSoftRemote'
import { BlackjackTable } from './components/games/BlackjackTable'
import { PokerTable } from './components/games/PokerTable'
import { RouletteTable } from './components/games/RouletteTable'
import { useTvRemote } from './hooks/useTvRemote'
import { applyTvModeClass, isTvAccessAllowed } from './lib/tvMode'
import { usePartyStore } from './store/partyStore'
import styles from './App.module.css'

export default function App() {
  const ageVerified = usePartyStore((s) => s.ageVerified)
  const screen = usePartyStore((s) => s.screen)
  const activeGame = usePartyStore((s) => s.activeGame)
  const players = usePartyStore((s) => s.players)
  const focusPlayerId = usePartyStore((s) => s.focusPlayerId)
  const ensureDailyResets = usePartyStore((s) => s.ensureDailyResets)
  const setFocusPlayer = usePartyStore((s) => s.setFocusPlayer)
  const setScreen = usePartyStore((s) => s.setScreen)
  const [allowed] = useState(() => {
    applyTvModeClass()
    return isTvAccessAllowed()
  })

  useTvRemote(allowed)

  useEffect(() => {
    ensureDailyResets()
    const id = window.setInterval(() => ensureDailyResets(), 60_000)
    return () => window.clearInterval(id)
  }, [ensureDailyResets])

  useEffect(() => {
    if (!focusPlayerId && players[0]) setFocusPlayer(players[0].id)
  }, [players, focusPlayerId, setFocusPlayer])

  // Produit TV-only : après 18+, toujours le salon TV (pas l’accueil web)
  useEffect(() => {
    if (!allowed || !ageVerified) return
    if (screen === 'home' || screen === 'online' || screen === 'shop' || screen === 'auth') {
      setScreen('tv-party')
    }
  }, [allowed, ageVerified, screen, setScreen])

  if (!allowed) {
    return (
      <div className={styles.casinoRoot}>
        <TvOnlyGate />
        <footer className={styles.footer}>GAG · 18+ · réservé à la télé · pas d&apos;argent réel</footer>
      </div>
    )
  }

  if (!ageVerified || screen === 'age-gate') {
    return (
      <div className={styles.casinoRoot}>
        <AgeGate />
        <TvSoftRemote />
        <footer className={styles.footer}>GAG · 18+ · jeu de société · pas d&apos;argent réel</footer>
      </div>
    )
  }

  const immersiveTable = screen === 'table'

  return (
    <div className={`${styles.casinoRoot} ${immersiveTable ? styles.immersive : ''}`}>
      <a className={styles.skip} href="#main">
        Aller au contenu
      </a>
      <div className={styles.shell}>
        {!immersiveTable && (
          <header className={styles.bar}>
            <button type="button" className={styles.logo} onClick={() => setScreen('tv-party')}>
              GAG
            </button>
            <span className={styles.tag}>18+</span>
            <span className={styles.wallet} title="Mode télé">
              <span className={styles.walletName}>Mode TV</span>
              <span className={styles.walletBal}>
                {players.length} joueur{players.length > 1 ? 's' : ''}
              </span>
            </span>
            <nav className={styles.nav} aria-label="Principal">
              <MuteToggle />
              <button type="button" onClick={() => setScreen('tv-party')}>
                Salon TV
              </button>
            </nav>
          </header>
        )}
        <main id="main" className={styles.main}>
          {(screen === 'tv-party' || screen === 'home') && <TvParty />}
          {screen === 'table' && activeGame === 'blackjack' && <BlackjackTable />}
          {screen === 'table' && activeGame === 'roulette' && <RouletteTable />}
          {screen === 'table' && activeGame === 'poker' && <PokerTable />}
        </main>
      </div>
      <SipToast />
      {allowed && <TvSoftRemote />}
      {!immersiveTable && (
        <footer className={styles.footer}>
          GAG TV — passe la télécommande à chaque tour · 18+ · aucun argent réel
        </footer>
      )}
    </div>
  )
}
