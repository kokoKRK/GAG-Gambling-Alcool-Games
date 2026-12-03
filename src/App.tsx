import { AgeGate } from './components/AgeGate'
import { Home } from './components/Home'
import { Lobby } from './components/Lobby'
import { MuteToggle } from './components/MuteToggle'
import { RulesDrawer } from './components/RulesDrawer'
import { SipToast } from './components/SipToast'
import { BlackjackTable } from './components/games/BlackjackTable'
import { PokerTable } from './components/games/PokerTable'
import { RouletteTable } from './components/games/RouletteTable'
import { usePartyStore } from './store/partyStore'
import styles from './App.module.css'

export default function App() {
  const ageVerified = usePartyStore((s) => s.ageVerified)
  const screen = usePartyStore((s) => s.screen)
  const activeGame = usePartyStore((s) => s.activeGame)

  if (!ageVerified || screen === 'age-gate') {
    return (
      <>
        <AgeGate />
        <footer className={styles.footer}>GAG · 18+ · jeu de société · pas d&apos;argent réel</footer>
      </>
    )
  }

  return (
    <>
      <a className={styles.skip} href="#main">
        Aller au contenu
      </a>
      <div className={styles.shell}>
        <header className={styles.bar}>
          <button
            type="button"
            className={styles.logo}
            onClick={() => usePartyStore.getState().setScreen('home')}
          >
            GAG
          </button>
          <span className={styles.tag}>18+</span>
          <nav className={styles.nav} aria-label="Principal">
            <MuteToggle />
            <RulesDrawer />
            <button type="button" onClick={() => usePartyStore.getState().setScreen('home')}>
              Accueil
            </button>
            <button type="button" onClick={() => usePartyStore.getState().setScreen('lobby')}>
              Lobby
            </button>
          </nav>
        </header>
        <main id="main">
          {screen === 'home' && <Home />}
          {screen === 'lobby' && <Lobby />}
          {screen === 'table' && activeGame === 'blackjack' && <BlackjackTable />}
          {screen === 'table' && activeGame === 'roulette' && <RouletteTable />}
          {screen === 'table' && activeGame === 'poker' && <PokerTable />}
          {screen === 'table' &&
            !['blackjack', 'roulette', 'poker'].includes(activeGame) && (
              <p style={{ padding: '2rem', textAlign: 'center' }}>Table inconnue.</p>
            )}
        </main>
      </div>
      <SipToast />
      <footer className={styles.footer}>
        GAG (Gambling Alcool Games) — réservé aux 18 ans et plus. Buvez responsablement. Aucune mise
        d&apos;argent réel.
      </footer>
    </>
  )
}
