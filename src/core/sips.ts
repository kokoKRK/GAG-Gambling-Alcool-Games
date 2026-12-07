/**
 * Économie de GAG : une seule monnaie, la **gorgée**.
 *
 * - Chacun a une réserve de 10 gorgées à miser (au maximum).
 * - On mise des gorgées prises dans sa réserve.
 * - Perdre : on boit sa mise, et elle sort de la réserve.
 * - Réserve vide : on la recharge (10 gorgées) contre 5 shots ou un cul sec.
 * - Gagner : on **distribue** ses gains aux autres joueurs, depuis son téléphone.
 *
 * Fonctions pures (testées) ; le store `party.ts` les applique.
 */

export interface Player {
  id: string
  name: string
  color: string
  /** Gorgées bues depuis le début de la soirée. */
  drunk: number
  /** Gorgées distribuées aux autres. */
  given: number
  /** Gorgées gagnées pas encore distribuées. */
  toGive: number
  /** Réserve : gorgées qu'il reste à miser (10 au départ, 10 au maximum). */
  stock: number
  /** Recharges payées (shots ou culs secs). */
  rebuys: number
}

/** Réserve de départ (et maximum) de chaque joueur. */
export const START_STOCK = 10

export type RebuyKind = 'shots' | 'culsec'
export const REBUY_LABEL: Record<RebuyKind, string> = { shots: '5 shots', culsec: '1 cul sec (verre plein)' }

/** Résultat d'une manche pour un joueur (déjà converti en gorgées). */
export interface SipResult {
  pid: string
  drink: number
  win: number
  /** Ex. « Blackjack », « Roulette : 17 rouge ». */
  reason: string
}

export type SipEvent =
  | { id: number; at: number; kind: 'drink'; pid: string; n: number; reason: string }
  | { id: number; at: number; kind: 'win'; pid: string; n: number; reason: string }
  | { id: number; at: number; kind: 'give'; pid: string; to: string; n: number }
  | { id: number; at: number; kind: 'rebuy'; pid: string; how: RebuyKind; n: number }

export const PLAYER_COLORS = ['#e0c56a', '#e46a5e', '#5fb3d9', '#7bd88f', '#c792ea', '#f29e4c', '#ef7fb0', '#9fd8cf']

export const MAX_PLAYERS = 8

export function sipLabel(n: number): string {
  return `${n} gorgée${Math.abs(n) > 1 ? 's' : ''}`
}

/** Applique les résultats d'une manche. Seul, on ne peut rien distribuer : le gain est juste pour la gloire. */
export function applyResults(players: Player[], results: SipResult[]): Player[] {
  const solo = players.length < 2
  return players.map((p) => {
    const mine = results.filter((r) => r.pid === p.id)
    if (mine.length === 0) return p
    const drink = mine.reduce((s, r) => s + Math.max(0, Math.floor(r.drink)), 0)
    const win = solo ? 0 : mine.reduce((s, r) => s + Math.max(0, Math.floor(r.win)), 0)
    return { ...p, drunk: p.drunk + drink, toGive: p.toGive + win, stock: Math.max(0, stockOf(p) - drink) }
  })
}

/** Réserve d'un joueur (anciennes sauvegardes sans réserve : pleine). */
export function stockOf(p: Pick<Player, 'stock'>): number {
  return typeof p.stock === 'number' ? Math.max(0, Math.min(START_STOCK, p.stock)) : START_STOCK
}

/** Mise maximale possible : la limite de la table, sans dépasser sa réserve. */
export function betCap(p: Pick<Player, 'stock'> | undefined, maxBet: number): number {
  return p ? Math.min(maxBet, stockOf(p)) : 0
}

/** Recharge la réserve (seulement quand elle est vide). */
export function rebuy(players: Player[], pid: string): Player[] | null {
  const p = players.find((x) => x.id === pid)
  if (!p || stockOf(p) > 0) return null
  return players.map((x) => (x.id === pid ? { ...x, stock: START_STOCK, rebuys: (x.rebuys ?? 0) + 1 } : x))
}

/** `from` donne `n` gorgée(s) à `to`. Renvoie `null` si le don est impossible. */
export function giveSips(players: Player[], from: string, to: string, n = 1): Player[] | null {
  if (from === to || n <= 0) return null
  const giver = players.find((p) => p.id === from)
  const target = players.find((p) => p.id === to)
  if (!giver || !target || giver.toGive < n) return null
  return players.map((p) => {
    if (p.id === from) return { ...p, toGive: p.toGive - n, given: p.given + n }
    if (p.id === to) return { ...p, drunk: p.drunk + n }
    return p
  })
}

/** Couleur libre pour un nouveau joueur. */
export function pickColor(players: Player[]): string {
  const used = new Set(players.map((p) => p.color))
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[players.length % PLAYER_COLORS.length]
}

/** Pseudo unique à la table (« Léa », « Léa 2 »…). */
export function uniqueName(players: Player[], wanted: string): string {
  const taken = new Set(players.map((p) => p.name.toLowerCase()))
  let name = wanted
  for (let i = 2; taken.has(name.toLowerCase()) && i < 50; i++) name = `${wanted.slice(0, 13)} ${i}`
  return name
}

export interface Awards {
  thirstiest: Player | null
  generous: Player | null
  total: number
}

/** Classement du bilan de soirée. */
export function partyAwards(players: Player[]): Awards {
  const byDrunk = [...players].sort((a, b) => b.drunk - a.drunk)
  const byGiven = [...players].sort((a, b) => b.given - a.given)
  return {
    thirstiest: byDrunk[0] && byDrunk[0].drunk > 0 ? byDrunk[0] : null,
    generous: byGiven[0] && byGiven[0].given > 0 ? byGiven[0] : null,
    total: players.reduce((s, p) => s + p.drunk, 0),
  }
}

export interface BoardRow {
  id: string
  name: string
  color: string
  /** À boire pour cette manche : mise perdue + gorgées reçues des autres. */
  toDrink: number
  /** Gagné, encore à distribuer. */
  toGive: number
  /** Total bu sur la soirée. */
  drunk: number
}

/** Tableau des scores d'une manche, à partir des événements postérieurs à `fromEvent`. */
export function boardRows(players: Player[], events: SipEvent[], fromEvent: number): BoardRow[] {
  const toDrink = new Map<string, number>()
  for (const e of events) {
    if (e.id <= fromEvent) continue
    const target = e.kind === 'drink' ? e.pid : e.kind === 'give' ? e.to : null
    if (target) toDrink.set(target, (toDrink.get(target) ?? 0) + e.n)
  }
  return players
    .map((p) => ({ id: p.id, name: p.name, color: p.color, toDrink: toDrink.get(p.id) ?? 0, toGive: p.toGive, drunk: p.drunk }))
    .sort((a, b) => b.toDrink - a.toDrink || b.toGive - a.toGive)
}
