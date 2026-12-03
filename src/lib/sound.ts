/** Sons légers Web Audio — mute via localStorage `gag-mute`. */

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (localStorage.getItem('gag-mute') === '1') return null
  try {
    ctx ??= new AudioContext()
    return ctx
  } catch {
    return null
  }
}

function beep(freq: number, duration = 0.08, type: OscillatorType = 'triangle', gain = 0.04) {
  const audio = getCtx()
  if (!audio) return
  const osc = audio.createOscillator()
  const g = audio.createGain()
  osc.type = type
  osc.frequency.value = freq
  g.gain.value = gain
  osc.connect(g)
  g.connect(audio.destination)
  const t = audio.currentTime
  osc.start(t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  osc.stop(t + duration)
}

export function playDeal() {
  beep(520, 0.06)
}

export function playSip() {
  beep(180, 0.12, 'sine', 0.05)
  window.setTimeout(() => beep(240, 0.1, 'sine', 0.04), 70)
}

export function playWin() {
  beep(660, 0.07)
  window.setTimeout(() => beep(880, 0.1), 60)
}

export function isMuted(): boolean {
  return localStorage.getItem('gag-mute') === '1'
}

export function setMuted(muted: boolean) {
  localStorage.setItem('gag-mute', muted ? '1' : '0')
}
