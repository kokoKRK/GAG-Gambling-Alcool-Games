const STORAGE_KEY = 'gag-tv-mode'

const TV_UA =
  /Android.*(TV|AFT|SHIELD)|Google.?TV|SMART-?TV|HbbTV|BRAVIA|Web0S|Tizen|AppleTV|CrKey|FireTV|sdk_google_atv|Leanback|TV Bro|TVWeebrowser|PhilipsTV|Viera/i

/** Bypass dév : localhost / 127.0.0.1 / ?dev=1 */
export function isDevBypass(): boolean {
  if (typeof window === 'undefined') return false
  const q = new URLSearchParams(window.location.search)
  if (q.get('dev') === '1' || q.get('dev') === 'true') return true
  const host = window.location.hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '10.0.2.2'
}

export function readTvModeFromUrl(): boolean | null {
  if (typeof window === 'undefined') return null
  const q = new URLSearchParams(window.location.search)
  if (q.get('tv') === '1' || q.get('tv') === 'true') return true
  if (q.get('tv') === '0' || q.get('tv') === 'false') return false
  return null
}

/** Détection client TV (UA, écran salon, ou ?tv=1). */
export function isTvClient(): boolean {
  if (typeof window === 'undefined') return false
  if (readTvModeFromUrl() === true) return true
  try {
    if (localStorage.getItem(STORAGE_KEY) === '1') return true
  } catch {
    /* ignore */
  }
  const ua = navigator.userAgent || ''
  if (TV_UA.test(ua)) return true

  // Grand écran type salon + pas de souris fine (télécommande)
  const wide = window.matchMedia('(min-width: 960px) and (min-height: 540px)').matches
  const noHover = window.matchMedia('(hover: none)').matches
  const coarse = window.matchMedia('(pointer: coarse)').matches
  return wide && noHover && coarse
}

/**
 * GAG n’est jouable que sur TV (ou bypass dév).
 * Phone / PC → écran « réservé à la télé ».
 */
export function isTvAccessAllowed(): boolean {
  return isTvClient() || isDevBypass()
}

/** Toujours vrai dès que l’accès est autorisé (produit = TV only). */
export function isTvMode(): boolean {
  return isTvAccessAllowed()
}

export function setTvMode(on: boolean): void {
  // Produit TV-only : on ne désactive pas le mode TV sur un client autorisé
  const forceOn = on || isTvAccessAllowed()
  try {
    localStorage.setItem(STORAGE_KEY, forceOn ? '1' : '0')
  } catch {
    /* ignore */
  }
  const url = new URL(window.location.href)
  if (forceOn) url.searchParams.set('tv', '1')
  else url.searchParams.delete('tv')
  window.history.replaceState({}, '', url.toString())
  document.documentElement.classList.toggle('tv-mode', forceOn)
  document.documentElement.dataset.tv = forceOn ? '1' : '0'
}

export function applyTvModeClass(): boolean {
  const allowed = isTvAccessAllowed()
  if (allowed) {
    try {
      localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      /* ignore */
    }
  }
  document.documentElement.classList.toggle('tv-mode', allowed)
  document.documentElement.dataset.tv = allowed ? '1' : '0'
  return allowed
}
