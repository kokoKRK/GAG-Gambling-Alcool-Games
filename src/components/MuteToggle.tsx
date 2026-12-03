import { useState } from 'react'
import { isMuted, setMuted } from '../lib/sound'
import styles from './MuteToggle.module.css'

export function MuteToggle() {
  const [muted, setMuteState] = useState(isMuted)

  return (
    <button
      type="button"
      className={styles.btn}
      aria-pressed={muted}
      onClick={() => {
        const next = !muted
        setMuted(next)
        setMuteState(next)
      }}
    >
      {muted ? 'Son off' : 'Son on'}
    </button>
  )
}
