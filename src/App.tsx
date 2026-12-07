import { useEffect, useState } from 'react'
import { AgeGate } from './components/AgeGate'
import { AuthPanel } from './components/AuthPanel'
import { Home } from './components/Home'
import { MuteToggle } from './components/MuteToggle'
import { OnlineLobby } from './components/OnlineLobby'
import { RulesDrawer } from './components/RulesDrawer'
import { Shop } from './components/Shop'
import { SipToast } from './components/SipToast'
import { TvParty } from './components/TvParty'
import { BlackjackTable } from './components/games/BlackjackTable'
import { PokerTable } from './components/games/PokerTable'
import { RouletteTable } from './components/games/RouletteTable'
import { useTvRemote } from './hooks/useTvRemote'
import { applyTvModeClass, isTvMode, setTvMode } from './lib/tvMode'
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
  const setScreen = usePartyStore((s) => s.setScreen)
  const session = useAuthStore((s) => s.session)
  const profile = useAuthStore((s) => s.profile)
  const hydrateAuth = useAuthStore((s) => s.hydrate)
  const [tv, setTv] = useState(() => applyTvModeClass())

  useTvRemote(tv)

  useEffect(() => {
    const onTv = (e: Event) => {
      const on = Boolean((e as CustomEvent<boolean>).detail)
      setTv(on)
      applyTvModeClass()
    }
    window.addEventListener('gag-tv-mode', onTv)
    return () => window.removeEventListener('gag-tv-mode', onTv)
  }, [])

  useEffect(() => {
    ensureDailyResets()
    void hydrateAuth()
    const id = window.setInterval(() => ensureDailyResets(), 60_000)
    return () => window.clearInterval(id)
  }, [ensureDailyResets, hydrateAuth])

  useEffect(() => {
    if (!focusPlayerId && players[0]) setFocusPlayer(players[0].id)
  }, [players, focusPlayerId, setFocusPlayer])

  // Aligne le joueur focus sur le profil cloud (sauf salon TV local / table)
  useEffect(() => {
    if (!profile || !session) return
    const party = usePartyStore.getState()
    if (party.screen === 'table' || party.screen === 'tv-party' || isTvMode()) return
    const existing = party.players.find((p) => p.id === profile.id)
    if (!existing) {
      if (party.players.length >= 8) return
      usePartyStore.setState({
        players: [
          ...party.players,
          {
            id: profile.id,
            name: profile.display_name.slice(0, 16),
            chips: profile.coins,
            totalSips: 0,
            color: '#c9a227',
            coins: profile.coins,
            sipBank: 0,
            ownedSkins: (profile.owned_skins.length
              ? profile.owned_skins
              : ['felt-classic']) as import('./shop/types').SkinId[],
            activeSkin: (profile.active_skin || 'felt-classic') as import('./shop/types').SkinId,
            chipSkin: 'classic',
            ownedChipSkins: ['classic'],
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
              chips: profile.coins,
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

  function toggleTv() {
    const next = !tv
    setTvMode(next)
    setTv(next)
    if (next) setScreen('tv-party')
  }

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
            onClick={() => setScreen(tv ? 'tv-party' : 'home')}
          >
            GAG
          </button>
          <span className={styles.tag}>18+</span>
          {tv ? (
            <span className={styles.wallet} title="Mode télé">
              <span className={styles.walletName}>Mode TV</span>
              <span className={styles.walletBal}>
                {players.length} joueur{players.length > 1 ? 's' : ''}
              </span>
            </span>
          ) : session && profile ? (
            <span className={styles.wallet} title="Ton solde personnel">
              <span className={styles.walletName}>{profile.display_name}</span>
              <span className={styles.walletBal}>
                {(players.find((p) => p.id === profile.id)?.coins ?? profile.coins).toLocaleString(
                  'fr-FR',
                )}{' '}
                {CURRENCY}
              </span>
            </span>
          ) : (
            <span className={styles.walletMuted}>Connecte-toi</span>
          )}
          <nav className={styles.nav} aria-label="Principal">
            <MuteToggle />
            {!tv && <RulesDrawer />}
            <button type="button" onClick={() => setScreen(tv ? 'tv-party' : 'home')}>
              {tv ? 'Salon TV' : 'Accueil'}
            </button>
            {!tv && (
              <button type="button" className="tv-hide" onClick={() => setScreen('online')}>
                Salon
              </button>
            )}
            {!tv && (
              <button type="button" className="tv-hide" onClick={() => usePartyStore.getState().setActiveGame('shop')}>
                Boutique
              </button>
            )}
            {!tv && (
              <button type="button" className="tv-hide" onClick={() => setScreen('auth')}>
                {session ? 'Compte' : 'Connexion'}
              </button>
            )}
            <button type="button" onClick={toggleTv} title="UI grande + télécommande">
              {tv ? 'Quitter TV' : 'Mode TV'}
            </button>
          </nav>
        </header>
        <main id="main" className={styles.main}>
          {screen === 'home' && <Home />}
          {screen === 'tv-party' && <TvParty />}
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
        {tv
          ? 'GAG TV — passe la télécommande à chaque tour · 18+ · aucun argent réel'
          : `GAG — 18+. GAG$ personnels (${DAILY_HINT}). Aucun argent réel.`}
      </footer>
    </div>
  )
}

const DAILY_HINT = '500 / jour · reset minuit'
