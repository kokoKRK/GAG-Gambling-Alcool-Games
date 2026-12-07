import { useEffect } from 'react'
import { mapTvKey, tvBack, tvEnsureFocus, tvMove, tvOk } from '../lib/tvNav'

/**
 * Navigation télécommande Google TV / Android TV (D-pad + keyCodes Android).
 * Flèches / DPAD = focus, OK = activer, Back = [data-tv-back].
 */
export function useTvRemote(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return

    tvEnsureFocus()
    const boot = window.setTimeout(() => tvEnsureFocus(), 150)
    const boot2 = window.setTimeout(() => tvEnsureFocus(), 600)

    const onKey = (e: KeyboardEvent) => {
      const action = mapTvKey(e)
      if (!action) return

      const tag = (e.target as HTMLElement | null)?.tagName
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if (typing && (action === 'ok' || e.key === ' ')) return
      // Dans un champ, flèches = curseur sauf si on force la nav TV
      if (typing && (action === 'left' || action === 'right')) return

      e.preventDefault()
      e.stopPropagation()

      if (action === 'back') {
        tvBack()
        return
      }
      if (action === 'ok') {
        tvOk()
        return
      }
      tvMove(action)
    }

    // capture = true pour passer avant TV Bro / WebView
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      window.clearTimeout(boot)
      window.clearTimeout(boot2)
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [enabled])
}
