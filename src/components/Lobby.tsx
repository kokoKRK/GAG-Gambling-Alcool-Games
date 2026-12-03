import { useState, type FormEvent } from 'react'
import { usePartyStore } from '../store/partyStore'
import { buildPartyReport } from '../lib/partyReport'
import { ChallengeDeck } from './ChallengeDeck'
import { EmptyState } from './EmptyState'
import { Scoreboard } from './Scoreboard'
import { SipHistory } from './SipHistory'
import styles from './Lobby.module.css'

export function Lobby() {
  const [name, setName] = useState('')
  const players = usePartyStore((s) => s.players)
  const addPlayer = usePartyStore((s) => s.addPlayer)
  const removePlayer = usePartyStore((s) => s.removePlayer)
  const resetBankrolls = usePartyStore((s) => s.resetBankrolls)
  const startingChips = usePartyStore((s) => s.startingChips)
  const setStartingChips = usePartyStore((s) => s.setStartingChips)
  const setScreen = usePartyStore((s) => s.setScreen)
  const setActiveGame = usePartyStore((s) => s.setActiveGame)
  const chipsPerSip = usePartyStore((s) => s.chipsPerSip)
  const setChipsPerSip = usePartyStore((s) => s.setChipsPerSip)
  const sipHistory = usePartyStore((s) => s.sipHistory)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    addPlayer(name)
    setName('')
  }

  return (
    <div className={styles.page}>
      <button type="button" className={styles.back} onClick={() => setScreen('home')}>
        ← Accueil
      </button>

      <header className={styles.header}>
        <h1>Lobby de soirée</h1>
        <p>
          Ajoute jusqu&apos;à 8 joueurs. {chipsPerSip} jetons perdus ≈ 1 gorgée. 18+ uniquement.
        </p>
        <p className={styles.passHint}>
          Mode passe-téléphone : un seul appareil, chacun joue son tour à haute voix.
        </p>
      </header>

      <form className={styles.form} onSubmit={onSubmit}>
        <label className={styles.label} htmlFor="player-name">
          Prénom / pseudo
        </label>
        <div className={styles.row}>
          <input
            id="player-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex. Léa"
            maxLength={16}
            autoComplete="off"
          />
          <button type="submit" disabled={players.length >= 8}>
            Ajouter
          </button>
        </div>
      </form>

      <div className={styles.presets} role="group" aria-label="Intensité">
        <button
          type="button"
          onClick={() => {
            setStartingChips(800)
            setChipsPerSip(40)
          }}
        >
          Soft
        </button>
        <button
          type="button"
          onClick={() => {
            setStartingChips(500)
            setChipsPerSip(25)
          }}
        >
          Classique
        </button>
        <button
          type="button"
          onClick={() => {
            setStartingChips(300)
            setChipsPerSip(15)
          }}
        >
          Hardcore
        </button>
      </div>

      <div className={styles.settings}>
        <div>
          <label className={styles.label} htmlFor="chips">
            Jetons de départ
          </label>
          <input
            id="chips"
            className={styles.chips}
            type="number"
            min={50}
            max={5000}
            step={50}
            value={startingChips}
            onChange={(e) => setStartingChips(Number(e.target.value))}
          />
        </div>
        <div>
          <label className={styles.label} htmlFor="cps">
            Jetons / gorgée
          </label>
          <input
            id="cps"
            className={styles.chips}
            type="number"
            min={5}
            max={200}
            step={5}
            value={chipsPerSip}
            onChange={(e) => setChipsPerSip(Number(e.target.value))}
          />
        </div>
      </div>

      <ul className={styles.list}>
        {players.map((p) => (
          <li key={p.id} className={styles.player}>
            <span className={styles.dot} style={{ background: p.color }} aria-hidden />
            <span className={styles.name}>{p.name}</span>
            <span className={styles.meta}>
              {p.chips}✦ · {p.coins} GAG$ · {p.totalSips}g
              {p.sipBank ? ` · stock ${p.sipBank}` : ''}
            </span>
            <button type="button" className={styles.remove} onClick={() => removePlayer(p.id)}>
              Retirer
            </button>
          </li>
        ))}
        {!players.length && (
          <li className={styles.empty}>
            <EmptyState
              title="Table vide"
              body="Ajoute au moins un prénom pour ouvrir blackjack ou roulette. Poker dès 2 joueurs."
            />
          </li>
        )}
      </ul>

      <div className={styles.actions}>
        <button type="button" className={styles.ghost} onClick={resetBankrolls} disabled={!players.length}>
          Reset jetons
        </button>
        <button
          type="button"
          className={styles.ghost}
          disabled={!players.length}
          onClick={async () => {
            const text = buildPartyReport(players, sipHistory)
            try {
              await navigator.clipboard.writeText(text)
            } catch {
              window.prompt('Copie le rapport :', text)
            }
          }}
        >
          Copier le rapport
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={players.length < 1}
          onClick={() => setActiveGame('blackjack')}
        >
          Ouvrir le blackjack
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={players.length < 1}
          onClick={() => setActiveGame('roulette')}
        >
          Roulette
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={players.length < 2}
          onClick={() => setActiveGame('poker')}
        >
          Poker (2+)
        </button>
      </div>

      <ChallengeDeck />
      <Scoreboard />
      <SipHistory />
    </div>
  )
}
