import { PhoneApp } from './phone/PhoneApp'
import { readJoinCode } from './remote/protocol'
import { TvApp } from './tv/TvApp'

export type Mode = 'tv' | 'phone'

/**
 * Une seule appli, deux rôles :
 * - `?join=CODE` (QR code) ou petit écran tactile → téléphone-manette ;
 * - `?tv` ou grand écran → la télé (table de casino).
 */
export function detectMode(search = window.location.search): Mode {
  const q = new URLSearchParams(search)
  if (q.has('tv')) return 'tv'
  if (q.has('phone') || readJoinCode(search)) return 'phone'
  const touchOnly = window.matchMedia?.('(pointer: coarse)').matches && !window.matchMedia?.('(pointer: fine)').matches
  return touchOnly && window.innerWidth < 900 ? 'phone' : 'tv'
}

export function App({ mode }: { mode: Mode }) {
  return mode === 'tv' ? <TvApp /> : <PhoneApp />
}
