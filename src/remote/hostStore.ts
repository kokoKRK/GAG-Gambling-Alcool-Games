/**
 * Côté TV : salon « manettes ». Ouvre le canal, accepte les téléphones,
 * les assoit comme joueurs, leur envoie leur vue (chiffrée) et transmet
 * leurs boutons à la table en cours.
 */
import { create } from 'zustand'
import { generateRoomCode } from '../core/roomCode'
import { usePartyStore } from '../core/party'
import { boardRows, requestTokens, stockOf, type SipEvent } from '../core/sips'
import { deriveSharedKey, generateKeyPair, open, samePublicKey, seal, type KeyPairJwk } from './crypto'
import { openLink, type Link, type LinkStatus } from './link'
import { decideSeat } from './seating'
import { claimTv } from './tvLock'
import {
  type PhoneInbox,
  APPROVE_PREFIX,
  cleanName,
  DENY_PREFIX,
  GIVE_PREFIX,
  REBUY_PREFIX,
  idleView,
  type ActionPayload,
  type LinkMessage,
  type PhoneEnvelope,
  type PhoneView,
  type PublicJwk,
} from './protocol'

const STORAGE_KEY = 'gag-tv-host-v1'
export const PHONE_STALE_MS = 30_000

export interface PhoneSeat {
  pid: string
  name: string
  online: boolean
  lastSeen: number
}

type ActionHandler = (playerId: string, actionId: string) => void

interface Saved {
  code: string
  keys: KeyPairJwk
  phones: Record<string, { name: string; pub: PublicJwk }>
}

interface HostState {
  code: string | null
  status: LinkStatus | 'idle'
  linkKind: 'supabase' | 'local' | null
  phones: PhoneSeat[]
  /** Page servie en http (hors localhost) : chiffrement indisponible. */
  unsupported: boolean
  /** Un autre onglet a pris la télé : celui-ci est en pause. */
  displaced: boolean
  start: () => Promise<void>
  stop: () => void
  /** Nouveau code : déconnecte tous les téléphones. */
  newCode: () => Promise<void>
  /** Appelé par l'écran actif (salon ou table). `null` = rien ne pilote les téléphones. */
  setTableViews: (game: string | null, views: Record<string, PhoneView> | null, handler: ActionHandler | null) => void
  isPhonePlayer: (playerId: string) => boolean
}

// --- état non réactif (clés, canal) ---
let link: Link | null = null
let saved: Saved | null = null
const sharedKeys = new Map<string, CryptoKey>()
const lastAction = new Map<string, number>()
const lastSent = new Map<string, string>()
let seq = 0
let tableGame: string | null = null
let tableViews: Record<string, PhoneView> | null = null
let tableHandler: ActionHandler | null = null
let pushQueued = false
let unsubParty: (() => void) | null = null
let tick: ReturnType<typeof setInterval> | null = null
let starting: Promise<void> | null = null
let releaseTv: (() => void) | null = null

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Saved
    if (typeof v.code !== 'string' || !v.keys?.publicKey || !v.keys?.privateKey) return null
    return { code: v.code, keys: v.keys, phones: v.phones && typeof v.phones === 'object' ? v.phones : {} }
  } catch {
    return null
  }
}

function persist() {
  if (!saved) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  } catch {
    /* quota : tant pis */
  }
}

function send(msg: LinkMessage) {
  link?.send(msg)
}

/** Assoit (ou retrouve) le joueur d'un téléphone. Renvoie une raison de refus sinon. */
function seatPlayer(pid: string, wanted: string): string | null {
  return usePartyStore.getState().addPlayer(pid, wanted)
}

function refreshPhones() {
  const party = usePartyStore.getState()
  const now = Date.now()
  const prev = useRemoteHost.getState().phones
  const phones: PhoneSeat[] = Object.keys(saved?.phones ?? {})
    .map((pid) => {
      const p = party.players.find((x) => x.id === pid)
      const before = prev.find((x) => x.pid === pid)
      const lastSeen = before?.lastSeen ?? 0
      return {
        pid,
        name: p?.name ?? saved!.phones[pid].name,
        lastSeen,
        online: Boolean(p) && now - lastSeen < PHONE_STALE_MS,
      }
    })
  useRemoteHost.setState({ phones })
  schedulePush() // le chef 👑 peut changer quand un téléphone se déconnecte
}

function touch(pid: string) {
  const phones = useRemoteHost.getState().phones.map((p) =>
    p.pid === pid ? { ...p, lastSeen: Date.now(), online: true } : p,
  )
  useRemoteHost.setState({ phones })
}

function schedulePush() {
  if (pushQueued) return
  pushQueued = true
  queueMicrotask(() => {
    pushQueued = false
    void pushViews()
  })
}

/** Chef du salon : premier joueur dont le téléphone est connecté (comme `hostId` côté TV). */
function currentHost(players: { id: string }[]): string | null {
  const phones = useRemoteHost.getState().phones
  return (players.find((p) => phones.some((ph) => ph.pid === p.id && ph.online)) ?? players[0])?.id ?? null
}

async function pushViews(force = false) {
  if (!saved) return
  const party = usePartyStore.getState()
  const host = currentHost(party.players)
  const rows = boardRows(party.players, party.events, party.board?.fromEvent ?? Number.MAX_SAFE_INTEGER)
  const approvals = party.requests.flatMap((r) => {
    const p = party.players.find((x) => x.id === r.pid)
    return p ? [{ pid: r.pid, name: p.name, color: p.color, sips: r.sips, shots: r.shots, n: requestTokens(r) }] : []
  })
  for (const pid of Object.keys(saved.phones)) {
    const key = sharedKeys.get(pid)
    if (!key) continue
    const player = party.players.find((p) => p.id === pid)
    if (!player) {
      // Retiré depuis la TV : on libère le siège
      delete saved.phones[pid]
      sharedKeys.delete(pid)
      lastSent.delete(pid)
      persist()
      send({ t: 'welcome', to: pid, ok: false, reason: 'La télé t’a retiré de la partie.' })
      refreshPhones()
      continue
    }
    const view = tableViews?.[pid] ?? idleView(tableGame === 'lobby' ? null : tableGame)
    const body = {
      name: player.name,
      color: player.color,
      drunk: player.drunk,
      given: player.given,
      toGive: player.toGive,
      stock: stockOf(player),
      mates: party.players
        .filter((p) => p.id !== pid)
        .map((p) => ({ id: p.id, name: p.name, color: p.color, toDrink: rows.find((r) => r.id === p.id)?.toDrink ?? 0, drunk: p.drunk })),
      rebuy: (() => {
        const r = party.requests.find((x) => x.pid === pid)
        return r ? { sips: r.sips, shots: r.shots, n: requestTokens(r) } : undefined
      })(),
      host: pid === host,
      approvals: pid === host && approvals.length > 0 ? approvals : undefined,
      game: tableGame,
      view,
      inbox: inboxFor(party.events, party.players, pid),
    }
    const json = JSON.stringify(body)
    if (!force && lastSent.get(pid) === json) continue
    lastSent.set(pid, json)
    const envelope: PhoneEnvelope = { seq: ++seq, ...body }
    const sealed = await seal(key, envelope)
    send({ t: 'view', to: pid, ...sealed })
  }
}

/** Gorgées données à `pid` à la suite par le même joueur (regroupées si rapprochées). */
export function inboxFor(events: SipEvent[], players: { id: string; name: string; color: string }[], pid: string): PhoneInbox | undefined {
  const mine = events.filter((e): e is Extract<SipEvent, { kind: 'give' }> => e.kind === 'give' && e.to === pid)
  const last = mine[mine.length - 1]
  if (!last) return undefined
  let n = 0
  for (let i = mine.length - 1; i >= 0; i--) {
    const e = mine[i]
    if (e.pid !== last.pid || last.at - e.at > 8000) break
    n += e.n
  }
  const giver = players.find((p) => p.id === last.pid)
  return { id: last.id, from: giver?.name ?? '?', color: giver?.color ?? '#888', n }
}

async function onMessage(msg: LinkMessage) {
  if (!saved) return
  switch (msg.t) {
    case 'hello': {
      const known = saved.phones[msg.pid]
      if (known && !samePublicKey(known.pub, msg.pub)) {
        send({ t: 'welcome', to: msg.pid, ok: false, reason: 'Ce siège appartient déjà à un autre téléphone.' })
        return
      }
      const name = cleanName(msg.name)
      if (!name) {
        send({ t: 'welcome', to: msg.pid, ok: false, reason: 'Choisis un pseudo.' })
        return
      }
      // Un joueur par téléphone : pseudo déjà assis → refus, ou reprise de sa place
      const phones = useRemoteHost.getState().phones
      const decision = decideSeat(usePartyStore.getState().players, (id) => phones.some((ph) => ph.pid === id && ph.online), msg.pid, name)
      if (decision.kind === 'refuse') {
        send({ t: 'welcome', to: msg.pid, ok: false, reason: decision.reason })
        return
      }
      if (decision.kind === 'takeover') {
        const from = decision.from
        delete saved.phones[from]
        sharedKeys.delete(from)
        lastSent.delete(from)
        lastAction.delete(from)
        usePartyStore.getState().replacePlayerId(from, msg.pid)
        send({ t: 'welcome', to: from, ok: false, reason: 'Ta place a été reprise par un autre téléphone.' })
      }
      const refused = seatPlayer(msg.pid, name)
      if (refused) {
        send({ t: 'welcome', to: msg.pid, ok: false, reason: refused })
        return
      }
      let key: CryptoKey
      try {
        key = await deriveSharedKey(saved.keys.privateKey, msg.pub)
      } catch {
        send({ t: 'welcome', to: msg.pid, ok: false, reason: 'Clé invalide.' })
        return
      }
      sharedKeys.set(msg.pid, key)
      lastSent.delete(msg.pid)
      saved.phones[msg.pid] = { name, pub: msg.pub }
      persist()
      refreshPhones()
      touch(msg.pid)
      send({ t: 'welcome', to: msg.pid, ok: true, pub: saved.keys.publicKey, playerId: msg.pid })
      await pushViews()
      return
    }
    case 'act': {
      const key = sharedKeys.get(msg.pid)
      if (!key) return
      const payload = await open<ActionPayload>(key, msg.iv, msg.ct)
      if (!payload || typeof payload.a !== 'string' || typeof payload.n !== 'number') return
      if (payload.n <= (lastAction.get(msg.pid) ?? 0)) return // rejeu
      lastAction.set(msg.pid, payload.n)
      touch(msg.pid)
      const action = payload.a.slice(0, 60)
      if (action.startsWith(GIVE_PREFIX)) {
        usePartyStore.getState().give(msg.pid, action.slice(GIVE_PREFIX.length))
        return
      }
      if (action.startsWith(REBUY_PREFIX)) {
        const rest = action.slice(REBUY_PREFIX.length)
        const party = usePartyStore.getState()
        if (rest === 'cancel') party.cancelRebuy(msg.pid)
        else {
          const m = /^(\d{1,2}):(\d{1,2})$/.exec(rest)
          if (m) party.requestRebuy(msg.pid, Number(m[1]), Number(m[2]))
        }
        return
      }
      if (action.startsWith(APPROVE_PREFIX) || action.startsWith(DENY_PREFIX)) {
        // Seul le chef du salon valide (il a vu le joueur boire)
        const party = usePartyStore.getState()
        if (msg.pid !== currentHost(party.players)) return
        if (action.startsWith(APPROVE_PREFIX)) party.approveRebuy(action.slice(APPROVE_PREFIX.length))
        else party.denyRebuy(action.slice(DENY_PREFIX.length))
        return
      }
      tableHandler?.(msg.pid, action)
      return
    }
    case 'ping':
      if (sharedKeys.has(msg.pid)) touch(msg.pid)
      return
    case 'bye':
      useRemoteHost.setState((s) => ({
        phones: s.phones.map((p) => (p.pid === msg.pid ? { ...p, online: false, lastSeen: 0 } : p)),
      }))
      return
    default:
      return
  }
}

async function boot(fresh: boolean) {
  saved = fresh ? null : load()
  if (!saved) {
    saved = { code: generateRoomCode(), keys: await generateKeyPair(), phones: {} }
    persist()
  }
  sharedKeys.clear()
  lastAction.clear()
  lastSent.clear()
  // Re-dérive les clés des téléphones connus (reprise après rechargement de la TV)
  for (const [pid, ph] of Object.entries(saved.phones)) {
    try {
      sharedKeys.set(pid, await deriveSharedKey(saved.keys.privateKey, ph.pub))
    } catch {
      delete saved.phones[pid]
    }
  }
  const code = saved.code
  useRemoteHost.setState({ code, status: 'connecting', phones: [] })
  link = openLink(code, {
    onMessage: (m) => void onMessage(m),
    onStatus: (status) => {
      useRemoteHost.setState({ status })
      if (status === 'online' && saved) {
        // Prévient les téléphones déjà là (TV rechargée) qu'ils doivent se ré-annoncer
        send({ t: 'tv', pub: saved.keys.publicKey })
        void pushViews(true)
      }
    },
  })
  useRemoteHost.setState({ linkKind: link.kind })
  refreshPhones()
  unsubParty?.()
  unsubParty = usePartyStore.subscribe(() => {
    refreshPhones()
    schedulePush()
  })
  if (tick) clearInterval(tick)
  tick = setInterval(refreshPhones, 5_000)
}

function teardown() {
  link?.close()
  link = null
  unsubParty?.()
  unsubParty = null
  if (tick) clearInterval(tick)
  tick = null
  sharedKeys.clear()
}

export const useRemoteHost = create<HostState>()((set) => ({
  code: null,
  status: 'idle',
  linkKind: null,
  phones: [],
  unsupported: false,
  displaced: false,

  start: async () => {
    if (link || starting) return starting ?? undefined
    // Une seule télé par navigateur : sinon deux parties tournent sur le même code
    releaseTv ??= claimTv(() => {
      releaseTv = null
      teardown()
      useRemoteHost.setState({ status: 'idle', displaced: true })
    })
    starting = boot(false)
      .catch(() => {
        // Web Crypto exige HTTPS (ou localhost) : en http sur le réseau local, pas de manettes
        useRemoteHost.setState({ status: 'error', unsupported: true })
      })
      .finally(() => {
        starting = null
      })
    return starting
  },

  stop: () => {
    teardown()
    set({ status: 'idle' })
  },

  newCode: async () => {
    teardown()
    // Les joueurs-téléphones restent assis (la TV peut les retirer avec ✕)
    await boot(true)
  },

  setTableViews: (game, views, handler) => {
    tableGame = game
    tableViews = views
    tableHandler = handler
    schedulePush()
  },

  isPhonePlayer: (playerId) => Boolean(saved?.phones[playerId]),
}))
