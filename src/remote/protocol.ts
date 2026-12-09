/**
 * Protocole TV ⇄ téléphones (manettes).
 *
 * La TV est l'autorité : elle fait tourner les moteurs de jeu. Les téléphones
 * n'envoient que des « boutons pressés » et reçoivent une vue personnelle
 * (chiffrée de bout en bout, voir `crypto.ts`) : leurs cartes privées et les
 * actions possibles.
 */

export interface PhoneCard {
  rank: string
  suit: string
}

export interface PhoneButton {
  id: string
  label: string
  disabled?: boolean
  tone?: 'primary' | 'danger' | 'chip' | 'red' | 'black' | 'green'
  /** Bouton sélectionné (ex. mise choisie). */
  active?: boolean
}

/** Ce qu'affiche un téléphone. Calculé par la TV pour chaque joueur. */
export interface PhoneView {
  title: string
  /** Ligne d'état sous le titre (ex. « Mise : 3 gorgées »). */
  status?: string
  /** Cartes visibles uniquement sur ce téléphone (ou sa propre main). */
  cards?: PhoneCard[]
  cardsLabel?: string
  /** Plusieurs mains (split) : toutes affichées, celle en cours mise en avant. */
  hands?: PhoneHand[]
  /** Petites lignes d'info (board, pot, résultat…). */
  info?: string[]
  buttons: PhoneButton[]
  /** `grid` : boutons en grille serrée (numéros de roulette…). */
  layout?: 'stack' | 'grid'
  /** Vrai quand c'est au joueur d'agir (vibre + surligne). */
  yourTurn?: boolean
  /** Moment fort (ex. « BLACKJACK ! ») : grand panneau + vibration. */
  celebrate?: string
}

export interface PhoneHand {
  label: string
  cards: PhoneCard[]
  active?: boolean
  /** Ex. « Gagné », « Perdu ». */
  note?: string
}

export interface PhoneMate {
  id: string
  name: string
  color: string
  /** Gorgées à boire pour cette manche (mise perdue + reçues). */
  toDrink: number
  /** Total bu sur la soirée. */
  drunk: number
}

/** Demande de rachat de jetons (attente de validation du chef). */
export interface PhoneRebuy {
  sips: number
  shots: number
  /** Jetons demandés. */
  n: number
}

export interface PhoneApproval extends PhoneRebuy {
  pid: string
  name: string
  color: string
}

/** Vue envoyée au téléphone : vue de table + compteurs de gorgées. */
export interface PhoneEnvelope {
  seq: number
  name: string
  color: string
  drunk: number
  given: number
  /** Gorgées gagnées à distribuer (boutons « give:<id> »). */
  toGive: number
  /** Jetons qu'il reste à miser (0 = rachat obligatoire). */
  stock: number
  /** Les autres joueurs (pour distribuer). */
  mates: PhoneMate[]
  /** Ma demande de rachat en attente. */
  rebuy?: PhoneRebuy
  /** Chef du salon : demandes de rachat à valider. */
  approvals?: PhoneApproval[]
  /** Vrai sur le téléphone du chef 👑. */
  host?: boolean
  game: string | null
  view: PhoneView
  /** Dernières gorgées reçues d'un autre joueur (pop-up sur le téléphone). */
  inbox?: PhoneInbox
}

export interface PhoneInbox {
  /** Identifiant croissant : une nouvelle valeur = une nouvelle pop-up. */
  id: number
  from: string
  color: string
  n: number
}

/** Préfixe des actions « donner une gorgée à … », gérées par la TV hors des tables. */
export const GIVE_PREFIX = 'give:'
/** Rachat de jetons : « rebuy:<gorgées>:<shots> », ou « rebuy:cancel ». */
export const REBUY_PREFIX = 'rebuy:'
/** Chef du salon : « approve:<pid> » / « deny:<pid> ». */
export const APPROVE_PREFIX = 'approve:'
export const DENY_PREFIX = 'deny:'

/** Clé publique ECDH au format JWK (P-256). */
export type PublicJwk = JsonWebKey

export type PhoneToTv =
  | { t: 'hello'; pid: string; name: string; pub: PublicJwk }
  | { t: 'act'; pid: string; iv: string; ct: string }
  | { t: 'ping'; pid: string }
  | { t: 'bye'; pid: string }

export type TvToPhone =
  | { t: 'tv'; pub: PublicJwk }
  | { t: 'welcome'; to: string; ok: boolean; reason?: string; pub?: PublicJwk; playerId?: string }
  | { t: 'view'; to: string; iv: string; ct: string }

export type LinkMessage = PhoneToTv | TvToPhone

/** Contenu chiffré d'une action téléphone. `n` croissant = anti-rejeu. */
export interface ActionPayload {
  a: string
  n: number
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v)

const str = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length > 0 && v.length <= max

/** Valide un message reçu sur le canal (tout le monde peut y écrire). */
export function parseLinkMessage(raw: unknown): LinkMessage | null {
  if (!isObj(raw) || typeof raw.t !== 'string') return null
  switch (raw.t) {
    case 'hello':
      return str(raw.pid, 40) && str(raw.name, 40) && isObj(raw.pub)
        ? { t: 'hello', pid: raw.pid, name: raw.name, pub: raw.pub as PublicJwk }
        : null
    case 'act':
      return str(raw.pid, 40) && str(raw.iv, 64) && str(raw.ct, 4000)
        ? { t: 'act', pid: raw.pid, iv: raw.iv, ct: raw.ct }
        : null
    case 'ping':
    case 'bye':
      return str(raw.pid, 40) ? { t: raw.t, pid: raw.pid } : null
    case 'tv':
      return isObj(raw.pub) ? { t: 'tv', pub: raw.pub as PublicJwk } : null
    case 'welcome':
      return str(raw.to, 40) && typeof raw.ok === 'boolean'
        ? {
            t: 'welcome',
            to: raw.to,
            ok: raw.ok,
            reason: typeof raw.reason === 'string' ? raw.reason.slice(0, 200) : undefined,
            pub: isObj(raw.pub) ? (raw.pub as PublicJwk) : undefined,
            playerId: typeof raw.playerId === 'string' ? raw.playerId : undefined,
          }
        : null
    case 'view':
      return str(raw.to, 40) && str(raw.iv, 64) && str(raw.ct, 60_000)
        ? { t: 'view', to: raw.to, iv: raw.iv, ct: raw.ct }
        : null
    default:
      return null
  }
}

/** Nettoie un pseudo saisi sur téléphone. */
export function cleanName(raw: string): string {
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16)
}

/** Vue par défaut quand l'écran de la TV ne pilote pas ce téléphone. */
export function idleView(game: string | null): PhoneView {
  return {
    title: game ? 'Partie en cours' : 'Tu es dans le salon',
    status: game ? 'Tu joueras à la prochaine manche.' : 'La télé va lancer une table.',
    buttons: [],
  }
}

/** Lien à scanner : même page, avec ?join=CODE. */
export function joinUrl(code: string, loc: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  return `${loc.origin}${loc.pathname}?join=${encodeURIComponent(code)}`
}

export function readJoinCode(search: string = window.location.search): string | null {
  const q = new URLSearchParams(search).get('join')
  if (!q) return null
  const code = q.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
  return code.length >= 4 ? code : null
}
