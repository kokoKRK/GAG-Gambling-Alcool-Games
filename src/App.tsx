import { AgeGate } from './components/AgeGate'
import { Home } from './components/Home'
import { Lobby } from './components/Lobby'
import { MuteToggle } from './components/MuteToggle'
import { RulesDrawer } from './components/RulesDrawer'
import { Shop } from './components/Shop'
import { SipToast } from './components/SipToast'
import { BlackjackTable } from './components/games/BlackjackTable'
import { PokerTable } from './components/games/PokerTable'
import { RouletteTable } from './components/games/RouletteTable'
import { CURRENCY } from './shop/catalog'
import { usePartyStore } from './store/partyStore'
import styles from './App.module.css'

export default function App() {
  const ageVerified = usePartyStore((s) => s.ageVerified)
  const screen = usePartyStore((s) => s.screen)
  const activeGame = usePartyStore((s) => s.activeGame)
  const players = usePartyStore((s) => s.players)
  const wallet = players.reduce((s, p) => s + p.coins, 0)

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
          <span className={styles.wallet} title="Cagnotte boutique virtuelle">
            {wallet} {CURRENCY}
          </span>
          <nav className={styles.nav} aria-label="Principal">
            <MuteToggle />
            <RulesDrawer />
            <button type="button" onClick={() => usePartyStore.getState().setScreen('home')}>
              Accueil
            </button>
            <button type="button" onClick={() => usePartyStore.getState().setScreen('lobby')}>
              Lobby
            </button>
            <button type="button" onClick={() => usePartyStore.getState().setActiveGame('shop')}>
              Boutique
            </button>
          </nav>
        </header>
        <main id="main">
          {screen === 'home' && <Home />}
          {screen === 'lobby' && <Lobby />}
          {screen === 'shop' && <Shop />}
          {screen === 'table' && activeGame === 'blackjack' && <BlackjackTable />}
          {screen === 'table' && activeGame === 'roulette' && <RouletteTable />}
          {screen === 'table' && activeGame === 'poker' && <PokerTable />}
        </main>
      </div>
      <SipToast />
      <footer className={styles.footer}>
        GAG — 18+. Jetons et {CURRENCY} virtuels uniquement. Buvez responsablement.
      </footer>
    </>
  )
}
