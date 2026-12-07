const FOCUSABLE =
  'button:not([disabled]):not([data-tv-soft]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [role="button"]:not([aria-disabled="true"]):not([data-tv-soft]), [data-tv-focus]:not([disabled])'

export type TvDir = 'left' | 'right' | 'up' | 'down'

function visible(el: HTMLElement): boolean {
  if (el.closest('[hidden], [aria-hidden="true"]')) return false
  if (el.closest('[data-tv-soft-root]')) return false
  const r = el.getBoundingClientRect()
  if (r.width < 2 || r.height < 2) return false
  const style = window.getComputedStyle(el)
  return style.visibility !== 'hidden' && style.display !== 'none' && style.pointerEvents !== 'none'
}

export function tvCandidates(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(visible)
}

function center(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

function nearest(from: HTMLElement, dir: TvDir, list: HTMLElement[]): HTMLElement | null {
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

export function tvEnsureFocus(): HTMLElement | null {
  const active = document.activeElement as HTMLElement | null
  if (active && active !== document.body && visible(active) && active.matches(FOCUSABLE)) {
    return active
  }
  const first = tvCandidates()[0]
  first?.focus()
  return first ?? null
}

export function tvMove(dir: TvDir): void {
  const current = tvEnsureFocus()
  if (!current) return
  const next = nearest(current, dir, tvCandidates())
  next?.focus()
}

export function tvOk(): void {
  const el = tvEnsureFocus()
  if (!el) return
  if (
    el.tagName === 'BUTTON' ||
    el.tagName === 'A' ||
    el.getAttribute('role') === 'button' ||
    el.hasAttribute('data-tv-focus')
  ) {
    el.click()
    return
  }
  // Input / select : laisser le focus
}

export function tvBack(): void {
  const back = document.querySelector<HTMLElement>('[data-tv-back]')
  back?.click()
}

/** Mappe key / keyCode Android TV → action. */
export function mapTvKey(e: KeyboardEvent): 'left' | 'right' | 'up' | 'down' | 'ok' | 'back' | null {
  const key = e.key
  const code = e.keyCode || e.which

  if (
    key === 'ArrowLeft' ||
    code === 21 || // DPAD_LEFT
    code === 37
  )
    return 'left'
  if (key === 'ArrowRight' || code === 22 || code === 39) return 'right'
  if (key === 'ArrowUp' || code === 19 || code === 38) return 'up'
  if (key === 'ArrowDown' || code === 20 || code === 40) return 'down'

  if (
    key === 'Enter' ||
    key === ' ' ||
    key === 'Select' ||
    key === 'MediaPlayPause' ||
    code === 23 || // DPAD_CENTER
    code === 66 || // ENTER
    code === 160
  )
    return 'ok'

  if (
    key === 'Escape' ||
    key === 'Backspace' ||
    key === 'BrowserBack' ||
    key === 'GoBack' ||
    code === 4 || // BACK
    code === 27
  )
    return 'back'

  return null
}
