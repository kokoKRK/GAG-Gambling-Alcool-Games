const STORAGE_KEY = 'gag-tv-mode'

/** Mode TV / Google TV : UI 10 pieds + télécommande D-pad. */
export function readTvModeFromUrl(): boolean | null {
  if (typeof window === 'undefined') return null
  const q = new URLSearchParams(window.location.search)
  if (q.get('tv') === '1' || q.get('tv') === 'true') return true
  if (q.get('tv') === '0' || q.get('tv') === 'false') return false
  return null
}

export function isTvMode(): boolean {
  if (typeof window === 'undefined') return false
  const fromUrl = readTvModeFromUrl()
  if (fromUrl !== null) {
    try {
      localStorage.setItem(STORAGE_KEY, fromUrl ? '1' : '0')
    } catch {
      /* ignore */
    }
    return fromUrl
  }
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setTvMode(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, on ? '1' : '0')
  } catch {
    /* ignore */
  }
  const url = new URL(window.location.href)
  if (on) url.searchParams.set('tv', '1')
  else url.searchParams.delete('tv')
  window.history.replaceState({}, '', url.toString())
  document.documentElement.classList.toggle('tv-mode', on)
  document.documentElement.dataset.tv = on ? '1' : '0'
}

export function applyTvModeClass(): boolean {
  const on = isTvMode()
  document.documentElement.classList.toggle('tv-mode', on)
  document.documentElement.dataset.tv = on ? '1' : '0'
  return on
}
