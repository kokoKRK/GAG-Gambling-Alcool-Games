/**
 * Côté téléphone : rejoindre la TV avec un code (sans compte), recevoir sa vue
 * chiffrée et envoyer les boutons pressés.
 */
import { create } from 'zustand'
import { deriveSharedKey, generateKeyPair, open, seal, type KeyPairJwk } from './crypto'
import { openLink, type Link, type LinkStatus } from './link'
import { cleanName, type LinkMessage, type PhoneEnvelope, type PhoneInbox } from './protocol'

/**
 * Identité du téléphone : une par appareil (localStorage), pour qu'un nouvel onglet
 * ou un QR rescanné retrouve le même joueur au lieu d'en créer un second.
 * En mode test (`?link=local`), une par onglet : plusieurs « téléphones » dans un seul navigateur.
 */
const STORAGE_KEY = 'gag-phone-v1'
const idStore = (): Storage =>
  new URLSearchParams(window.location.search).get('link') === 'local' ? sessionStorage : localStorage
/** Le pseudo et le dernier code, eux, sont retenus d'une soirée à l'autre. */
const PREFS_KEY = 'gag-phone-prefs-v1'

interface Saved {
  pid: string
  name: string
  code: string
  keys: KeyPairJwk
}

export type PhoneStatus = 'idle' | 'joining' | 'joined' | 'refused'

interface PhoneState {
  status: PhoneStatus
  link: LinkStatus | 'idle'
  code: string
  name: string
  error: string | null
  envelope: PhoneEnvelope | null
  /** Pop-up « X te fait boire N gorgées », jusqu'à ce qu'on la ferme. */
  received: PhoneInbox | null
  dismissReceived: () => void
  join: (code: string, name: string) => Promise<void>
  leave: () => void
  press: (actionId: string) => Promise<void>
}

let link: Link | null = null
let saved: Saved | null = null
let key: CryptoKey | null = null
let lastSeq = 0
let lastN = 0
let ping: ReturnType<typeof setInterval> | null = null
let retry: ReturnType<typeof setInterval> | null = null

export function loadPhone(): Saved | null {
  try {
    const raw = idStore().getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Saved
    return v && typeof v.pid === 'string' && v.keys?.privateKey ? v : null
  } catch {
    return null
  }
}

function persist() {
  try {
    if (!saved) return
    idStore().setItem(STORAGE_KEY, JSON.stringify(saved))
    localStorage.setItem(PREFS_KEY, JSON.stringify({ name: saved.name, code: saved.code }))
  } catch {
    /* ignore */
  }
}

function sayHello() {
  if (!saved || !link) return
  link.send({ t: 'hello', pid: saved.pid, name: saved.name, pub: saved.keys.publicKey })
}

function stopTimers() {
  if (ping) clearInterval(ping)
  if (retry) clearInterval(retry)
  ping = retry = null
}

async function onMessage(msg: LinkMessage) {
  if (!saved) return
  if (msg.t === 'tv') {
    // TV (re)démarrée : sa numérotation repart de zéro, on se ré-annonce
    lastSeq = 0
    sayHello()
    return
  }
  if (msg.t === 'welcome' && msg.to === saved.pid) {
    if (!msg.ok || !msg.pub) {
      key = null
      usePhoneStore.setState({ status: 'refused', error: msg.reason ?? 'Refusé par la télé.', envelope: null })
      stopTimers()
      return
    }
    key = await deriveSharedKey(saved.keys.privateKey, msg.pub)
    lastSeq = 0
    if (retry) clearInterval(retry)
    retry = null
    usePhoneStore.setState({ status: 'joined', error: null })
    return
  }
  if (msg.t === 'view' && msg.to === saved.pid && key) {
    const env = await open<PhoneEnvelope>(key, msg.iv, msg.ct)
    if (!env || typeof env.seq !== 'number' || !env.view) return
    if (env.seq <= lastSeq) return
    const prevEnv = usePhoneStore.getState().envelope
    const prev = prevEnv?.view
    const turnStarted = env.view.yourTurn && !prev?.yourTurn
    const celebrated = !!env.view.celebrate && env.view.celebrate !== prev?.celebrate
    lastSeq = env.seq
    // Pop-up seulement pour une gorgée reçue après l'arrivée (pas au rechargement).
    const inbox = env.inbox
    const gotSips = !!inbox && prevEnv !== null && inbox.id !== prevEnv.inbox?.id
    usePhoneStore.setState(gotSips ? { envelope: env, status: 'joined', received: inbox } : { envelope: env, status: 'joined' })
    if (gotSips) {
      navigator.vibrate?.([300, 120, 300])
      return
    }
    // iOS Safari n'expose pas navigator.vibrate : le flash visuel prend le relais.
    if (celebrated) navigator.vibrate?.([90, 60, 90, 60, 400])
    else if (turnStarted) navigator.vibrate?.([220, 90, 220])
  }
}

function loadPrefs(): { name: string; code: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as { name?: unknown; code?: unknown } | null
    return v ? { name: String(v.name ?? ''), code: String(v.code ?? '') } : null
  } catch {
    return null
  }
}

export const usePhoneStore = create<PhoneState>()((set) => {
  const prev = loadPhone() ?? loadPrefs()
  return {
    status: 'idle',
    link: 'idle',
    code: prev?.code ?? '',
    name: prev?.name ?? '',
    error: null,
    envelope: null,
    received: null,
    dismissReceived: () => set({ received: null }),

    join: async (rawCode, rawName) => {
      const code = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
      const name = cleanName(rawName)
      if (code.length < 4) return set({ error: 'Code de salon invalide.' })
      if (!name) return set({ error: 'Choisis un pseudo.' })
      link?.close()
      stopTimers()
      key = null
      lastSeq = 0
      const old = loadPhone()
      // Même salon : on garde son identité (reprise après rechargement)
      try {
        saved =
          old && old.code === code
            ? { ...old, name }
            : { pid: crypto.randomUUID(), name, code, keys: await generateKeyPair() }
      } catch {
        return set({ error: 'Ce navigateur bloque le chiffrement : ouvre GAG via son adresse https.' })
      }
      persist()
      set({ status: 'joining', code, name, error: null, envelope: null })
      link = openLink(code, {
        onMessage: (m) => void onMessage(m),
        onStatus: (s) => {
          set({ link: s })
          if (s === 'online') sayHello()
        },
      })
      // Pas de réponse ? La TV n'est peut-être pas encore là : on réessaie
      retry = setInterval(() => {
        if (usePhoneStore.getState().status === 'joining') sayHello()
      }, 3_000)
      ping = setInterval(() => {
        if (saved && link && usePhoneStore.getState().status === 'joined') link.send({ t: 'ping', pid: saved.pid })
      }, 10_000)
    },

    leave: () => {
      if (saved && link) link.send({ t: 'bye', pid: saved.pid })
      link?.close()
      link = null
      key = null
      stopTimers()
      set({ status: 'idle', envelope: null, received: null, link: 'idle' })
    },

    press: async (actionId) => {
      if (!saved || !link || !key) return
      lastN = Math.max(Date.now(), lastN + 1)
      const sealed = await seal(key, { a: actionId, n: lastN })
      link.send({ t: 'act', pid: saved.pid, ...sealed })
      navigator.vibrate?.(15)
    },
  }
})
