import { create } from 'zustand'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from '../lib/supabase'
import {
  HEARTBEAT_MS,
  generateRoomCode,
  isRoomCodeValid,
  normalizeRoomCode,
} from '../lib/roomPresence'
import { roomMembersToPlayers } from '../lib/roomParty'
import { useAuthStore } from './authStore'
import { usePartyStore } from './partyStore'

export type RoomStatus = 'open' | 'playing' | 'closed'

export interface Room {
  id: string
  code: string
  host_id: string
  status: RoomStatus
}

export interface RoomMember {
  user_id: string
  display_name: string
  /** GAG$ personnels du profil (jamais additionnés). */
  coins: number | null
  /** Jetons de table dans ce salon. */
  chips: number
  is_online: boolean
  last_seen: string | null
  /** Cosmétiques / banque de gorgées du profil (lecture seule, via RLS salon). */
  active_skin: string | null
  owned_skins: string[]
  sip_bank: number
}

interface RoomState {
  room: Room | null
  members: RoomMember[]
  busy: boolean
  error: string | null
  createRoom: () => Promise<boolean>
  joinRoom: (code: string) => Promise<boolean>
  leaveRoom: () => Promise<void>
  /** Marque ma présence (et démarre / arrête le heartbeat). */
  setOnline: (online: boolean) => Promise<void>
  /** Retrouve un salon actif après rechargement de la page. */
  resume: () => Promise<void>
  refreshMembers: () => Promise<void>
  clearError: () => void
}

const NOT_CONFIGURED =
  'Salon en ligne indisponible : Supabase n’est pas configuré. Voir Compte / docs/BACKEND.md.'
const NEED_LOGIN = 'Connecte-toi (Compte) pour utiliser les salons en ligne.'

let channel: RealtimeChannel | null = null
let heartbeatTimer: ReturnType<typeof setInterval> | null = null
let visibilityBound = false

function asString(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback
}

function asNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' ? v : fallback
}

function toRoom(row: Record<string, unknown>): Room {
  const status = row.status
  return {
    id: asString(row.id, ''),
    code: asString(row.code, ''),
    host_id: asString(row.host_id, ''),
    status: status === 'playing' || status === 'closed' ? status : 'open',
  }
}

function toMember(row: Record<string, unknown>): RoomMember {
  const raw = row.profiles
  const profile = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null | undefined
  const coins = profile && typeof profile.coins === 'number' ? profile.coins : null
  return {
    user_id: asString(row.user_id, ''),
    display_name: profile ? asString(profile.display_name, 'Joueur') : 'Joueur',
    coins,
    // Alias technique : la ligne room_members.chips n'est plus une seconde cagnotte.
    chips: coins ?? asNumber(row.chips, 0),
    is_online: row.is_online === true,
    last_seen: typeof row.last_seen === 'string' ? row.last_seen : null,
    active_skin: profile && typeof profile.active_skin === 'string' ? profile.active_skin : null,
    owned_skins:
      profile && Array.isArray(profile.owned_skins)
        ? profile.owned_skins.filter((s): s is string => typeof s === 'string')
        : [],
    sip_bank: profile && typeof profile.sip_bank === 'number' ? profile.sip_bank : 0,
  }
}

/** Vrai si l'utilisateur connecté est l'hôte du salon courant. */
export function isCurrentUserHost(): boolean {
  const room = useRoomStore.getState().room
  const uid = currentUserId()
  return Boolean(room && uid && room.host_id === uid)
}

/** Met à jour localement le salon courant (ex. statut après start/end match). */
export function patchRoomLocal(patch: Partial<Pick<Room, 'status'>>): void {
  const room = useRoomStore.getState().room
  if (room) useRoomStore.setState({ room: { ...room, ...patch } })
}

/**
 * Remplit le partyStore avec les membres du salon (user_id → Player),
 * pour jouer à une table partagée. L'ancienne liste locale est sauvegardée.
 */
export function syncPartyFromRoomMembers(): void {
  const { members } = useRoomStore.getState()
  if (!members.length) return
  const auth = useAuthStore.getState()
  const myId = auth.user?.id ?? null
  const party = usePartyStore.getState()
  const players = roomMembersToPlayers(members, {
    myId,
    myCoins: auth.profile?.coins ?? null,
    fallbackChips: party.startingChips,
  })
  party.enterOnlineParty(players, myId)
}

function errMessage(e: { message: string } | null | undefined, fallback: string): string {
  return e?.message ? `${fallback} (${e.message})` : fallback
}

function currentUserId(): string | null {
  return useAuthStore.getState().user?.id ?? null
}

function stopRealtime(): void {
  if (channel && supabase) void supabase.removeChannel(channel)
  channel = null
}

function stopHeartbeat(): void {
  if (heartbeatTimer !== null) clearInterval(heartbeatTimer)
  heartbeatTimer = null
}

function onVisibility(): void {
  if (document.visibilityState === 'visible' && useRoomStore.getState().room) {
    void sendHeartbeat()
  }
}

async function sendHeartbeat(): Promise<void> {
  const room = useRoomStore.getState().room
  const uid = currentUserId()
  if (!supabase || !room || !uid) return
  const { error } = await supabase.rpc('bump_presence', { p_room_id: room.id })
  if (error) {
    // Fallback si 003 (bump_presence) absente : simple mise à jour de ma ligne
    await supabase
      .from('room_members')
      .update({ is_online: true })
      .eq('room_id', room.id)
      .eq('user_id', uid)
  }
}

function startHeartbeat(): void {
  stopHeartbeat()
  void sendHeartbeat()
  heartbeatTimer = setInterval(() => void sendHeartbeat(), HEARTBEAT_MS)
  if (!visibilityBound && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility)
    visibilityBound = true
  }
}

function resetLocal(): void {
  stopRealtime()
  stopHeartbeat()
  useRoomStore.setState({ room: null, members: [] })
}

function subscribe(roomId: string): void {
  if (!supabase) return
  stopRealtime()
  channel = supabase
    .channel(`gag-room-${roomId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${roomId}` },
      () => void useRoomStore.getState().refreshMembers(),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
      (payload) => {
        const next = toRoom(payload.new as Record<string, unknown>)
        if (next.status === 'closed') {
          resetLocal()
          useRoomStore.setState({ error: 'Le salon a été fermé par l’hôte.' })
          return
        }
        useRoomStore.setState({ room: next })
      },
    )
    // Banque live : GAG$ des co-membres (policy profiles_select_room_mates)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'profiles' },
      (payload) => {
        const row = payload.new as { id?: string; coins?: number }
        if (!row?.id || typeof row.coins !== 'number') return
        const { members } = useRoomStore.getState()
        if (!members.some((m) => m.user_id === row.id)) return
        const coins = Math.max(0, Math.floor(row.coins))
        useRoomStore.setState({
          members: members.map((m) => (m.user_id === row.id ? { ...m, coins } : m)),
        })
        usePartyStore.setState((s) => ({
          players: s.players.map((p) =>
            p.id === row.id ? { ...p, coins, chips: coins } : p,
          ),
        }))
      },
    )
    .subscribe()
}

function enterRoom(room: Room): void {
  useRoomStore.setState({ room, members: [], error: null })
  subscribe(room.id)
  startHeartbeat()
  void useRoomStore.getState().refreshMembers()
}

export const useRoomStore = create<RoomState>((set, get) => ({
  room: null,
  members: [],
  busy: false,
  error: null,

  clearError: () => set({ error: null }),

  createRoom: async () => {
    if (!supabaseConfigured || !supabase) {
      set({ error: NOT_CONFIGURED })
      return false
    }
    const uid = currentUserId()
    if (!uid) {
      set({ error: NEED_LOGIN })
      return false
    }
    if (get().room) {
      set({ error: 'Quitte d’abord ton salon actuel.' })
      return false
    }
    set({ busy: true, error: null })
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = generateRoomCode()
        const { data, error } = await supabase
          .from('rooms')
          .insert({ code, host_id: uid })
          .select('id, code, host_id, status')
          .single()
        if (error) {
          if (error.code === '23505') continue // code déjà pris → on retente
          set({ error: errMessage(error, 'Création du salon impossible') })
          return false
        }
        const room = toRoom(data as Record<string, unknown>)
        const { error: memberErr } = await supabase
          .from('room_members')
          .insert({ room_id: room.id, user_id: uid })
        if (memberErr) {
          await supabase.from('rooms').delete().eq('id', room.id)
          set({ error: errMessage(memberErr, 'Impossible de rejoindre le salon créé') })
          return false
        }
        enterRoom(room)
        return true
      }
      set({ error: 'Impossible de générer un code libre, réessaie.' })
      return false
    } finally {
      set({ busy: false })
    }
  },

  joinRoom: async (rawCode) => {
    if (!supabaseConfigured || !supabase) {
      set({ error: NOT_CONFIGURED })
      return false
    }
    const uid = currentUserId()
    if (!uid) {
      set({ error: NEED_LOGIN })
      return false
    }
    if (get().room) {
      set({ error: 'Quitte d’abord ton salon actuel.' })
      return false
    }
    const code = normalizeRoomCode(rawCode)
    if (!isRoomCodeValid(code)) {
      set({ error: 'Code invalide (4 à 8 caractères).' })
      return false
    }
    set({ busy: true, error: null })
    try {
      const { data, error } = await supabase
        .from('rooms')
        .select('id, code, host_id, status')
        .eq('code', code)
        .maybeSingle()
      if (error) {
        set({ error: errMessage(error, 'Recherche du salon impossible') })
        return false
      }
      if (!data) {
        set({ error: `Aucun salon avec le code ${code}.` })
        return false
      }
      const room = toRoom(data as Record<string, unknown>)
      if (room.status === 'closed') {
        set({ error: 'Ce salon est fermé.' })
        return false
      }
      // upsert sans `chips` : conserve les jetons si je reviens dans le salon
      const { error: joinErr } = await supabase
        .from('room_members')
        .upsert(
          { room_id: room.id, user_id: uid, is_online: true },
          { onConflict: 'room_id,user_id' },
        )
      if (joinErr) {
        set({ error: errMessage(joinErr, 'Impossible de rejoindre le salon') })
        return false
      }
      enterRoom(room)
      return true
    } finally {
      set({ busy: false })
    }
  },

  leaveRoom: async () => {
    const { room } = get()
    const uid = currentUserId()
    if (!room) return
    if (supabase && uid) {
      if (room.host_id === uid) {
        // L'hôte part : le salon est fermé pour tout le monde
        await supabase.from('rooms').update({ status: 'closed' }).eq('id', room.id)
      }
      await supabase.from('room_members').delete().eq('room_id', room.id).eq('user_id', uid)
    }
    resetLocal()
    set({ error: null })
  },

  setOnline: async (online) => {
    const { room } = get()
    const uid = currentUserId()
    if (!supabase || !room || !uid) return
    if (online) {
      startHeartbeat()
      return
    }
    stopHeartbeat()
    await supabase
      .from('room_members')
      .update({ is_online: false })
      .eq('room_id', room.id)
      .eq('user_id', uid)
  },

  resume: async () => {
    const uid = currentUserId()
    if (!supabase || !uid || get().room) return
    const { data, error } = await supabase
      .from('room_members')
      .select('rooms(id, code, host_id, status)')
      .eq('user_id', uid)
      .order('joined_at', { ascending: false })
      .limit(5)
    if (error || !Array.isArray(data)) return
    for (const row of data as Array<Record<string, unknown>>) {
      const raw = row.rooms
      const r = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null | undefined
      if (!r) continue
      const room = toRoom(r)
      if (room.status !== 'closed') {
        enterRoom(room)
        return
      }
    }
  },

  refreshMembers: async () => {
    const { room } = get()
    if (!supabase || !room) return
    const { data, error } = await supabase
      .from('room_members')
      .select('user_id, chips, is_online, last_seen, joined_at, profiles(display_name, coins, active_skin, owned_skins, sip_bank)')
      .eq('room_id', room.id)
      .order('joined_at', { ascending: true })
    if (error || !Array.isArray(data)) {
      if (error) set({ error: errMessage(error, 'Liste des joueurs indisponible') })
      return
    }
    // Ignorer une réponse tardive d'un salon quitté entre-temps
    if (get().room?.id !== room.id) return
    const members = (data as Array<Record<string, unknown>>).map(toMember)
    set({ members })
    // Aligne les soldes GAG$ des joueurs déjà à table
    const byId = Object.fromEntries(
      members.filter((m) => typeof m.coins === 'number').map((m) => [m.user_id, m.coins as number]),
    )
    if (Object.keys(byId).length) {
      usePartyStore.setState((s) => ({
        players: s.players.map((p) =>
          byId[p.id] !== undefined ? { ...p, coins: byId[p.id], chips: byId[p.id] } : p,
        ),
      }))
    }
  },
}))

// Déconnexion → on quitte proprement l'état local du salon
useAuthStore.subscribe((state, prev) => {
  if (prev.user && !state.user) resetLocal()
})
