import { useEffect } from 'react'
import { AgeGate } from './components/AgeGate'
import { AuthPanel } from './components/AuthPanel'
import { Home } from './components/Home'
import { Lobby } from './components/Lobby'
import { MuteToggle } from './components/MuteToggle'
import { OnlineLobby } from './components/OnlineLobby'
import { RulesDrawer } from './components/RulesDrawer'
import { Shop } from './components/Shop'
import { SipToast } from './components/SipToast'
import { BlackjackTable } from './components/games/BlackjackTable'
import { PokerTable } from './components/games/PokerTable'
import { RouletteTable } from './components/games/RouletteTable'
import { CURRENCY } from './shop/catalog'
import { usePartyStore } from './store/partyStore'
import { useAuthStore } from './store/authStore'
import styles from './App.module.css'

export default function App() {
  const ageVerified = usePartyStore((s) => s.ageVerified)
  const screen = usePartyStore((s) => s.screen)
  const activeGame = usePartyStore((s) => s.activeGame)
  const players = usePartyStore((s) => s.players)
  const focusPlayerId = usePartyStore((s) => s.focusPlayerId)
  const ensureDailyResets = usePartyStore((s) => s.ensureDailyResets)
  const setFocusPlayer = usePartyStore((s) => s.setFocusPlayer)
  const session = useAuthStore((s) => s.session)
  const profile = useAuthStore((s) => s.profile)
  const hydrateAuth = useAuthStore((s) => s.hydrate)

  const focus =
    players.find((p) => p.id === focusPlayerId) ?? players[0] ?? null

  useEffect(() => {
    ensureDailyResets()
    void hydrateAuth()
    const id = window.setInterval(() => ensureDailyResets(), 60_000)
    return () => window.clearInterval(id)
  }, [ensureDailyResets, hydrateAuth])

  useEffect(() => {
    if (!focusPlayerId && players[0]) setFocusPlayer(players[0].id)
  }, [players, focusPlayerId, setFocusPlayer])

  // Aligne le joueur focus sur le profil cloud (GAG$ / skins) sans écraser une table online
  useEffect(() => {
    if (!profile || !session) return
    const party = usePartyStore.getState()
    if (party.screen === 'table') return
    const existing = party.players.find((p) => p.id === profile.id)
    if (!existing) {
      if (party.players.length >= 8) return
      usePartyStore.setState({
        players: [
          ...party.players,
          {
            id: profile.id,
            name: profile.display_name.slice(0, 16),
            chips: party.startingChips,
            totalSips: 0,
            color: '#c9a227',
            coins: profile.coins,
            sipBank: profile.sip_bank,
            ownedSkins: (profile.owned_skins.length
              ? profile.owned_skins
              : ['felt-classic']) as import('./shop/types').SkinId[],
            activeSkin: (profile.active_skin || 'felt-classic') as import('./shop/types').SkinId,
            lastDailyReset: profile.last_daily_reset,
          },
        ],
        focusPlayerId: profile.id,
      })
      return
    }
    usePartyStore.setState({
      players: party.players.map((p) =>
        p.id === profile.id
          ? {
              ...p,
              name: profile.display_name.slice(0, 16),
              coins: profile.coins,
              sipBank: profile.sip_bank,
              ownedSkins: (profile.owned_skins.length
                ? profile.owned_skins
                : p.ownedSkins) as import('./shop/types').SkinId[],
              activeSkin: (profile.active_skin || p.activeSkin) as import('./shop/types').SkinId,
              lastDailyReset: profile.last_daily_reset,
            }
          : p,
      ),
      focusPlayerId: party.focusPlayerId || profile.id,
    })
  }, [profile, session])

  if (!ageVerified || screen === 'age-gate') {
    return (
      <div className={styles.casinoRoot}>
        <AgeGate />
        <footer className={styles.footer}>GAG · 18+ · jeu de société · pas d&apos;argent réel</footer>
      </div>
    )
  }

  return (
    <div className={styles.casinoRoot}>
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
          {focus ? (
            <label className={styles.wallet}>
              <span className={styles.walletName}>{focus.name}</span>
              <select
                aria-label="Joueur portefeuille"
                value={focus.id}
                onChange={(e) => setFocusPlayer(e.target.value)}
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.coins} {CURRENCY}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className={styles.walletMuted}>Aucun joueur</span>
          )}
          <nav className={styles.nav} aria-label="Principal">
            <MuteToggle />
            <RulesDrawer />
            <button type="button" onClick={() => usePartyStore.getState().setScreen('home')}>
              Accueil
            </button>
            <button type="button" onClick={() => usePartyStore.getState().setScreen('lobby')}>
              Lobby
            </button>
            <button type="button" onClick={() => usePartyStore.getState().setScreen('online')}>
              Salon en ligne
            </button>
            <button type="button" onClick={() => usePartyStore.getState().setActiveGame('shop')}>
              Boutique
            </button>
            <button type="button" onClick={() => usePartyStore.getState().setScreen('auth')}>
              {session ? 'Compte' : 'Connexion'}
            </button>
          </nav>
        </header>
        <main id="main" className={styles.main}>
          {screen === 'home' && <Home />}
          {screen === 'lobby' && <Lobby />}
          {screen === 'online' && <OnlineLobby />}
          {screen === 'shop' && <Shop />}
          {screen === 'auth' && <AuthPanel />}
          {screen === 'table' && activeGame === 'blackjack' && <BlackjackTable />}
          {screen === 'table' && activeGame === 'roulette' && <RouletteTable />}
          {screen === 'table' && activeGame === 'poker' && <PokerTable />}
        </main>
      </div>
      <SipToast />
      <footer className={styles.footer}>
        GAG — 18+. GAG$ personnels ({DAILY_HINT}). Aucun argent réel.
      </footer>
    </div>
  )
}

const DAILY_HINT = '2026 / jour · reset minuit'
