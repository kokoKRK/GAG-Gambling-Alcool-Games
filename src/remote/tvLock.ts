/**
 * Une seule télé par salon. Deux onglets « télé » dans le même navigateur partagent
 * le même code et les mêmes clés : chacun ferait tourner sa propre partie (cartes
 * différentes, joueurs en double). Le dernier onglet ouvert prend la main ; l'ancien
 * se met en pause.
 */
export interface LockManagerLike {
  request(name: string, options: { steal?: boolean }, cb: () => Promise<void>): Promise<unknown>
}

export const TV_LOCK = 'gag-tv-host'

/** Prend la main (en la volant à un autre onglet). `onLost` : un onglet plus récent l'a prise. Renvoie une fonction pour la rendre. */
export function claimTv(onLost: () => void, locks: LockManagerLike | undefined = globalThis.navigator?.locks as LockManagerLike | undefined): () => void {
  if (!locks) return () => {}
  let release: () => void = () => {}
  let released = false
  locks
    .request(TV_LOCK, { steal: true }, () => new Promise<void>((resolve) => (release = resolve)))
    .catch(() => {
      if (!released) onLost()
    })
  return () => {
    released = true
    release()
  }
}
