import { useEffect } from 'react'

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [role="button"]:not([aria-disabled="true"]), [data-tv-focus]:not([disabled])'

function visible(el: HTMLElement): boolean {
  if (el.closest('[hidden], [aria-hidden="true"]')) return false
  const r = el.getBoundingClientRect()
  if (r.width < 2 || r.height < 2) return false
  const style = window.getComputedStyle(el)
  return style.visibility !== 'hidden' && style.display !== 'none' && style.pointerEvents !== 'none'
}

function candidates(root: ParentNode = document): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(visible)
}

function center(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, r }
}

type Dir = 'left' | 'right' | 'up' | 'down'

function nearest(from: HTMLElement, dir: Dir, list: HTMLElement[]): HTMLElement | null {
  const a = center(from)
  let best: HTMLElement | null = null
  let bestScore = Infinity

  for (const el of list) {
    if (el === from) continue
    const b = center(el)
    const dx = b.x - a.x
    const dy = b.y - a.y
    const ax = Math.abs(dx)
    const ay = Math.abs(dy)

    let ok = false
    if (dir === 'left') ok = dx < -8 && ax >= ay * 0.55
    if (dir === 'right') ok = dx > 8 && ax >= ay * 0.55
    if (dir === 'up') ok = dy < -8 && ay >= ax * 0.55
    if (dir === 'down') ok = dy > 8 && ay >= ax * 0.55
    if (!ok) continue

    // Priorité : alignement + distance
    const primary = dir === 'left' || dir === 'right' ? ax : ay
    const secondary = dir === 'left' || dir === 'right' ? ay : ax
    const score = primary + secondary * 2.2
    if (score < bestScore) {
      bestScore = score
      best = el
    }
  }
  return best
}

function ensureFocus() {
  const active = document.activeElement as HTMLElement | null
  if (active && active !== document.body && visible(active) && active.matches(FOCUSABLE)) return
  const first = candidates()[0]
  first?.focus()
}

/**
 * Navigation télécommande Google TV / Android TV (D-pad).
 * Flèches = déplacer le focus, Enter/Select = activer, Escape/Back = bouton [data-tv-back].
 */
export function useTvRemote(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return

    ensureFocus()
    const boot = window.setTimeout(ensureFocus, 120)

    const onKey = (e: KeyboardEvent) => {
      const key = e.key
      const isArrow =
        key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown'
      const isOk = key === 'Enter' || key === ' ' || key === 'Select' || key === 'MediaPlayPause'
      const isBack = key === 'Escape' || key === 'Backspace' || key === 'BrowserBack' || key === 'GoBack'

      if (!isArrow && !isOk && !isBack) return

      // Ne pas voler la saisie texte sauf flèches hors champ
      const tag = (e.target as HTMLElement | null)?.tagName
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if (typing && (key === ' ' || isOk)) return

      if (isBack) {
        const back = document.querySelector<HTMLElement>('[data-tv-back]')
        if (back) {
          e.preventDefault()
          back.click()
        }
        return
      }

      if (isArrow) {
        e.preventDefault()
        ensureFocus()
        const current = document.activeElement as HTMLElement
        const list = candidates()
        const dir =
          key === 'ArrowLeft'
            ? 'left'
            : key === 'ArrowRight'
              ? 'right'
              : key === 'ArrowUp'
                ? 'up'
                : 'down'
        const next = nearest(current, dir, list)
        next?.focus()
        return
      }

      if (isOk) {
        const el = document.activeElement as HTMLElement | null
        if (!el || el === document.body) {
          ensureFocus()
          return
        }
        if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button' || el.hasAttribute('data-tv-focus')) {
          e.preventDefault()
          el.click()
        }
      }
    }

    window.addEventListener('keydown', onKey, true)
    return () => {
      window.clearTimeout(boot)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [enabled])
}
