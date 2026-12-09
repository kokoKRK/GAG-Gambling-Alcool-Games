import { useEffect } from 'react'
import { GAMES, usePartyStore } from '../core/party'
import { useRemoteHost } from '../remote/hostStore'
import { BlackjackTv } from './games/BlackjackTv'
import { PokerTv } from './games/PokerTv'
import { RouletteTv } from './games/RouletteTv'
import { Lobby } from './Lobby'
import { Recap } from './Recap'
import { RebuyBanner } from './RebuyBanner'
import { Skyline } from '../ui/Skyline'
import { Scoreboard } from './Scoreboard'
import { SipFeed } from './SipFeed'
import { TopBar } from './TopBar'
import { useTvRemote } from './useTvRemote'
import { Welcome } from './Welcome'
import styles from './tv.module.css'

/** La télé : table de casino, autorité de la partie. */
export function TvApp() {
  const ageOk = usePartyStore((s) => s.ageOk)
  const screen = usePartyStore((s) => s.screen)
  const start = useRemoteHost((s) => s.start)
  const displaced = useRemoteHost((s) => s.displaced)
  useTvRemote(true)

  useEffect(() => {
    if (ageOk) void start()
  }, [ageOk, start])

  useEffect(() => {
    document.title = screen in GAMES ? `GAG · ${GAMES[screen as keyof typeof GAMES].name}` : 'GAG · Gambling Alcool Games'
  }, [screen])

  if (!ageOk) return <Welcome />
  // Un onglet plus récent a pris la télé : on ne fait plus rien tourner ici
  if (displaced)
    return (
      <>
        <Skyline />
        <main className={styles.displaced}>
          <div className="panel">
            <p className="kicker">Télé en pause</p>
            <h1>GAG est ouvert ailleurs</h1>
            <p className="muted">La partie continue dans l’autre onglet ou l’autre fenêtre. Une seule télé à la fois, sinon les cartes se mélangent.</p>
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              Reprendre la partie ici
            </button>
          </div>
        </main>
      </>
    )

  return (
    <>
    <Skyline />
    <div className={styles.shell}>
      <TopBar />
      <main className={styles.main}>
        {screen === 'lobby' && <Lobby />}
        {screen === 'blackjack' && <BlackjackTv />}
        {screen === 'roulette' && <RouletteTv />}
        {screen === 'poker' && <PokerTv />}
        {screen === 'recap' && <Recap />}
        {screen !== 'lobby' && screen !== 'recap' && <Scoreboard />}
        <RebuyBanner />
      </main>
      <SipFeed />
    </div>
    </>
  )
}
