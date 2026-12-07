import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { applyDailyReset, todayLocalISO } from '../lib/economy'
import { PLAYER_COLORS } from '../lib/playerColors'
import type { RoomPlayerInput } from '../lib/roomParty'
import { CARD_SKINS, STARTING_COINS } from '../shop/catalog'
import type { ChipSkinId, SkinId } from '../shop/types'
import { notifyWalletChange } from '../lib/walletSync'
import { isTvMode } from '../lib/tvMode'

export type GameId = 'lobby' | 'blackjack' | 'roulette' | 'poker' | 'shop'

export interface Player {
  id: string
  name: string
  chips: number
  totalSips: number
  color: string
  /** Monnaie boutique virtuelle / mises */
  coins: number
  /** Gorgées à redistribuer (ex. blackjack naturel) */
  sipBank: number
  ownedSkins: SkinId[]
  activeSkin: SkinId
  /** Style de jeton casino */
  chipSkin: ChipSkinId
  ownedChipSkins: ChipSkinId[]
  /** Date ISO locale YYYY-MM-DD du dernier reset GAG$ */
  lastDailyReset: string
}

export interface SipEvent {
  id: string
  at: number
  playerId: string
  sips: number
  reason: string
}

export interface ActiveSideBet {
  offerId: string
  playerId: string
  stake: number
  payout: number
}

export type Screen = 'age-gate' | 'home' | 'table' | 'shop' | 'auth' | 'online' | 'tv-party'

interface PartyState {
  ageVerified: boolean
  screen: Screen
  activeGame: GameId
  players: Player[]
  startingChips: number
  chipsPerSip: number
  lastPenalty: { playerId: string; sips: number; reason: string } | null
  penaltyQueue: { playerId: string; sips: number; reason: string }[]
  sipHistory: SipEvent[]
  activeBets: ActiveSideBet[]
  turnPlayerId: string | null
  /** Joueur dont on affiche le portefeuille perso dans la barre */
  focusPlayerId: string | null
  /** Table en ligne : `players` vient des membres du salon (non persisté). */
  onlineMode: boolean
  /** Joueurs locaux mis de côté pendant une table en ligne. */
  offlineBackup: Player[] | null
  /** Remplace les joueurs par ceux du salon (idempotent : garde jetons/gorgées déjà en jeu). */
  enterOnlineParty: (players: RoomPlayerInput[], focusId: string | null) => void
  /** Restaure les joueurs locaux. */
  exitOnlineParty: () => void
  verifyAge: () => void
  setScreen: (screen: Screen) => void
  setActiveGame: (game: GameId) => void
  setTurnPlayer: (id: string | null) => void
  setFocusPlayer: (id: string | null) => void
  ensureDailyResets: () => void
  /** Renvoie l'id du joueur ajouté, ou null (nom vide, doublon, table pleine). */
  addPlayer: (name: string, id?: string) => string | null
  removePlayer: (id: string) => void
  resetBankrolls: () => void
  applyChipDelta: (
    playerId: string,
    delta: number,
    reason?: string,
    /** Si true, une perte de N unités = N gorgées à boire (mode TV). */
    drinkFullLoss?: boolean,
    /** Pas de toast SipToast (récap UI à la place). */
    silent?: boolean,
  ) => void
  clearPenalty: () => void
  setStartingChips: (n: number) => void
  setChipsPerSip: (n: number) => void
  clearSipHistory: () => void
  grantCoins: (playerId: string, amount: number) => void
  spendCoins: (playerId: string, amount: number) => boolean
  buySkin: (playerId: string, skinId: SkinId, price: number) => boolean
  setActiveSkin: (playerId: string, skinId: SkinId) => void
  buySipPack: (playerId: string, sips: number, price: number) => boolean
  syncCloudProfile: (
    playerId: string,
    profile: {
      coins: number
      sip_bank: number
      owned_skins: string[]
      active_skin: string
    },
  ) => void
  giftSip: (fromId: string, toId: string, sips?: number) => boolean
  /** Crédite des gorgées à redistribuer (ex. blackjack naturel). */
  grantSipBank: (playerId: string, sips: number, reason?: string) => void
  setChipSkin: (playerId: string, skin: ChipSkinId) => void
  buyChipSkin: (playerId: string, skin: ChipSkinId, price: number) => boolean
  placeSideBet: (playerId: string, offerId: string, stake: number, payout: number) => boolean
  resolveSideBets: (predicate: (bet: ActiveSideBet) => boolean, won: boolean) => void
  clearSideBets: (offerId?: string) => void
}

/** État local non fiable — ne jamais l'envoyer comme vérité au backend. */
const HEX = /^#[0-9a-fA-F]{6}$/
const MAX_COINS = 1_000_000
function uid() {
  return crypto.randomUUID().slice(0, 8)
}

function clampInt(n: unknown, min: number, max: number, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, Math.floor(n)))
}

function migratePlayer(p: Partial<Player> & { id: string; name: string }): Player {
  const knownSkins = new Set(CARD_SKINS.map((s) => s.id))
  const owned = (p.ownedSkins ?? []).filter((id) => knownSkins.has(id))
  const ownedSkins = owned.length ? owned : ['felt-classic']
  const active =
    typeof p.activeSkin === 'string' && ownedSkins.includes(p.activeSkin)
      ? p.activeSkin
      : ownedSkins[0]
  const color =
    typeof p.color === 'string' && HEX.test(p.color) ? p.color : PLAYER_COLORS[0]
  const coins = clampInt(p.coins ?? p.chips, 0, MAX_COINS, STARTING_COINS)
  const base: Player = {
    id: typeof p.id === 'string' && p.id ? p.id.slice(0, 36) : uid(),
    name: String(p.name ?? 'Joueur').trim().slice(0, 16) || 'Joueur',
    chips: coins,
    totalSips: clampInt(p.totalSips, 0, 10_000, 0),
    color,
    coins,
    sipBank: clampInt(p.sipBank, 0, 10_000, 0),
    ownedSkins: ownedSkins as Player['ownedSkins'],
    activeSkin: active as Player['activeSkin'],
    chipSkin: (['classic', 'brass', 'neon'].includes(p.chipSkin as string)
      ? p.chipSkin
      : 'classic') as ChipSkinId,
    ownedChipSkins: Array.isArray(p.ownedChipSkins)
      ? (p.ownedChipSkins.filter((id) => ['classic', 'brass', 'neon'].includes(id)) as ChipSkinId[])
      : (['classic'] as ChipSkinId[]),
    lastDailyReset:
      typeof p.lastDailyReset === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.lastDailyReset)
        ? p.lastDailyReset
        : todayLocalISO(),
  }
  const reset = applyDailyReset(base)
  return { ...reset, chips: reset.coins }
}

export const usePartyStore = create<PartyState>()(
  persist(
    (set, get) => ({
      ageVerified: false,
      screen: 'age-gate',
      activeGame: 'lobby',
      players: [],
      startingChips: 500,
      chipsPerSip: 25,
      lastPenalty: null,
      penaltyQueue: [],
      sipHistory: [],
      activeBets: [],
      turnPlayerId: null,
      focusPlayerId: null,
      onlineMode: false,
      offlineBackup: null,

      enterOnlineParty: (inputs, focusId) => {
        const state = get()
        const previous = state.onlineMode ? state.players : []
        const backup = state.onlineMode ? state.offlineBackup : state.players
        const today = todayLocalISO()
        const players = inputs.map((inp) => {
          const prev = previous.find((p) => p.id === inp.id)
          if (prev) {
            // Resynchronisation en cours de partie : l'état de table local prime
            return migratePlayer({
              ...prev,
              name: inp.name,
              color: inp.color,
              ownedSkins: inp.ownedSkins as Player['ownedSkins'],
              activeSkin: inp.activeSkin as Player['activeSkin'],
              lastDailyReset: today,
            })
          }
          return migratePlayer({
            ...inp,
            ownedSkins: inp.ownedSkins as Player['ownedSkins'],
            activeSkin: inp.activeSkin as Player['activeSkin'],
            totalSips: 0,
            lastDailyReset: today,
          })
        })
        set({
          onlineMode: true,
          offlineBackup: backup,
          players,
          focusPlayerId: focusId && players.some((p) => p.id === focusId) ? focusId : (players[0]?.id ?? null),
          turnPlayerId: null,
          lastPenalty: state.onlineMode ? state.lastPenalty : null,
          penaltyQueue: state.onlineMode ? state.penaltyQueue : [],
          activeBets: state.onlineMode ? state.activeBets : [],
        })
      },

      exitOnlineParty: () => {
        const state = get()
        if (!state.onlineMode) return
        const players = state.offlineBackup ?? []
        set({
          onlineMode: false,
          offlineBackup: null,
          players,
          focusPlayerId: players[0]?.id ?? null,
          turnPlayerId: null,
          lastPenalty: null,
          penaltyQueue: [],
          activeBets: [],
        })
      },

      verifyAge: () => set({ ageVerified: true, screen: 'home' }),
      setScreen: (screen) =>
        // Compat : l'ancien écran « lobby » n'existe plus → salon en ligne
        set({ screen: (screen as string) === 'lobby' ? 'online' : screen }),
      setActiveGame: (game) =>
        set({
          activeGame: game,
          screen: game === 'lobby' ? 'online' : game === 'shop' ? 'shop' : 'table',
        }),
      setTurnPlayer: (id) => set({ turnPlayerId: id }),
      setFocusPlayer: (id) => set({ focusPlayerId: id }),

      ensureDailyResets: () => {
        // Mode TV : on mise des gorgées, pas des GAG$. Un reset à minuit remettrait
        // tout le monde à 500 « gorgées » en pleine soirée.
        if (isTvMode()) return
        const players = get().players.map((p) => {
          const reset = applyDailyReset(p)
          return { ...reset, chips: reset.coins }
        })
        set({ players })
      },

      addPlayer: (name, id) => {
        const trimmed = name.trim().slice(0, 16)
        if (!trimmed) return null
        const { players, startingChips, focusPlayerId } = get()
        if (players.length >= 8) return null
        if (players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) return null
        if (id && players.some((p) => p.id === id)) return null
        // Couleur libre (après un retrait, deux joueurs pouvaient partager la même)
        const usedColors = new Set(players.map((p) => p.color))
        const color =
          PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[players.length % PLAYER_COLORS.length]
        const np = migratePlayer({
          id: id ?? uid(),
          name: trimmed,
          chips: startingChips,
          totalSips: 0,
          color,
          coins: startingChips,
          sipBank: 0,
          ownedSkins: ['felt-classic'],
          activeSkin: 'felt-classic',
          chipSkin: 'classic',
          ownedChipSkins: ['classic'],
          lastDailyReset: todayLocalISO(),
        })
        set({
          players: [...players, np],
          focusPlayerId: focusPlayerId ?? np.id,
        })
        return np.id
      },

      removePlayer: (id) =>
        set({
          players: get().players.filter((p) => p.id !== id),
          activeBets: get().activeBets.filter((b) => b.playerId !== id),
        }),

      resetBankrolls: () => {
        const { startingChips } = get()
        set({
          players: get().players.map((p) => ({
            ...p,
            chips: startingChips,
            totalSips: 0,
            coins: startingChips,
            sipBank: 0,
            lastDailyReset: todayLocalISO(),
          })),
          lastPenalty: null,
          penaltyQueue: [],
          sipHistory: [],
          activeBets: [],
        })
      },

      applyChipDelta: (
        playerId,
        delta,
        reason = 'Résultat de manche',
        drinkFullLoss = false,
        silent = false,
      ) => {
        const state = get()
        let penalty: { playerId: string; sips: number; reason: string } | undefined
        let changed = false
        const players = state.players.map((p) => {
          if (p.id !== playerId) return p
          const applied = delta < 0 ? -Math.min(p.coins, -delta) : delta
          if (applied === 0 && delta !== 0) return p
          changed = true
          const coins = Math.max(0, p.coins + applied)
          const drink = applied < 0 ? (drinkFullLoss ? Math.abs(applied) : 1) : 0
          if (drink > 0) penalty = { playerId, sips: drink, reason }
          return {
            ...p,
            coins,
            // Alias de compatibilité pour les moteurs de jeu.
            chips: coins,
            totalSips: p.totalSips + drink,
          }
        })

        if (!penalty) {
          set({ players })
          if (changed) notifyWalletChange()
          return
        }

        const historyEntry: SipEvent = {
          id: uid(),
          at: Date.now(),
          playerId: penalty.playerId,
          sips: penalty.sips,
          reason: penalty.reason,
        }
        const sipHistory = [historyEntry, ...state.sipHistory].slice(0, 40)

        // silent : historique OK, pas de toast qui disparaît (récap de manche)
        if (silent) {
          set({ players, sipHistory })
        } else if (!state.lastPenalty) {
          set({ players, lastPenalty: penalty, penaltyQueue: state.penaltyQueue, sipHistory })
        } else {
          set({ players, penaltyQueue: [...state.penaltyQueue, penalty], sipHistory })
        }
        if (changed) notifyWalletChange()
      },

      clearPenalty: () => {
        const queue = [...get().penaltyQueue]
        const next = queue.shift() ?? null
        set({ lastPenalty: next, penaltyQueue: queue })
      },

      setStartingChips: (n) => set({ startingChips: Math.max(1, Math.min(5000, n)) }),
      setChipsPerSip: (n) => set({ chipsPerSip: Math.max(5, Math.min(200, Math.floor(n) || 25)) }),
      clearSipHistory: () => set({ sipHistory: [] }),

      grantCoins: (playerId, amount) => {
        if (!Number.isFinite(amount) || amount <= 0) return
        const n = Math.floor(amount)
        set({
          players: get().players.map((p) =>
            p.id === playerId ? { ...p, coins: p.coins + n, chips: p.coins + n } : p,
          ),
        })
      },

      spendCoins: (playerId, amount) => {
        if (!Number.isFinite(amount) || amount <= 0) return false
        const n = Math.floor(amount)
        const p = get().players.find((x) => x.id === playerId)
        if (!p || p.coins < n) return false
        const next = p.coins - n
        set({
          players: get().players.map((x) =>
            x.id === playerId ? { ...x, coins: next, chips: next } : x,
          ),
        })
        notifyWalletChange()
        return true
      },

      buySkin: (playerId, skinId, price) => {
        if (!Number.isFinite(price) || price < 0) return false
        const p = get().players.find((x) => x.id === playerId)
        if (!p || p.ownedSkins.includes(skinId)) return false
        if (price > 0 && p.coins < price) return false
        set({
          players: get().players.map((x) => {
            if (x.id !== playerId) return x
            return {
              ...x,
              coins: x.coins - price,
              chips: x.coins - price,
              ownedSkins: [...x.ownedSkins, skinId],
              activeSkin: skinId,
            }
          }),
        })
        return true
      },

      setActiveSkin: (playerId, skinId) => {
        set({
          players: get().players.map((p) => {
            if (p.id !== playerId || !p.ownedSkins.includes(skinId)) return p
            return { ...p, activeSkin: skinId }
          }),
        })
      },

      buySipPack: (playerId, sips, price) => {
        if (!Number.isFinite(sips) || sips <= 0 || !Number.isFinite(price) || price < 0) return false
        const pack = Math.floor(sips)
        const ok = get().spendCoins(playerId, price)
        if (!ok) return false
        set({
          players: get().players.map((p) =>
            p.id === playerId ? { ...p, sipBank: p.sipBank + pack } : p,
          ),
        })
        return true
      },

      syncCloudProfile: (playerId, profile) => {
        const knownSkins = new Set(CARD_SKINS.map((skin) => skin.id))
        const ownedSkins = profile.owned_skins.filter((id): id is SkinId =>
          knownSkins.has(id as SkinId),
        )
        const activeSkin = knownSkins.has(profile.active_skin as SkinId)
          ? (profile.active_skin as SkinId)
          : ownedSkins[0] ?? 'felt-classic'
        set({
          players: get().players.map((player) =>
            player.id === playerId
              ? {
                  ...player,
                  coins: clampInt(profile.coins, 0, MAX_COINS, player.coins),
                  chips: clampInt(profile.coins, 0, MAX_COINS, player.coins),
                  sipBank: clampInt(profile.sip_bank, 0, 10_000, player.sipBank),
                  ownedSkins: ownedSkins.length ? ownedSkins : ['felt-classic'],
                  activeSkin,
                }
              : player,
          ),
        })
      },

      giftSip: (fromId, toId, sips = 1) => {
        if (!Number.isFinite(sips) || sips <= 0) return false
        const n = Math.floor(sips)
        const from = get().players.find((p) => p.id === fromId)
        const to = get().players.find((p) => p.id === toId)
        if (!from || !to || from.sipBank < n || fromId === toId) return false
        set({
          players: get().players.map((p) => {
            if (p.id === fromId) return { ...p, sipBank: p.sipBank - n }
            if (p.id === toId) return { ...p, totalSips: p.totalSips + n }
            return p
          }),
          lastPenalty: {
            playerId: toId,
            sips: n,
            reason: `${from.name} t’offre ${n} gorgée${n > 1 ? 's' : ''} (boutique)`,
          },
          sipHistory: [
            {
              id: uid(),
              at: Date.now(),
              playerId: toId,
              sips: n,
              reason: `Cadeau de ${from.name}`,
            },
            ...get().sipHistory,
          ].slice(0, 40),
        })
        return true
      },

      grantSipBank: (playerId, sips, reason = 'Gorgées à distribuer') => {
        if (!Number.isFinite(sips) || sips <= 0) return
        const n = Math.floor(sips)
        set({
          players: get().players.map((p) =>
            p.id === playerId ? { ...p, sipBank: p.sipBank + n } : p,
          ),
          sipHistory: [
            { id: uid(), at: Date.now(), playerId, sips: n, reason },
            ...get().sipHistory,
          ].slice(0, 40),
        })
      },

      setChipSkin: (playerId, skin) => {
        set({
          players: get().players.map((p) => {
            if (p.id !== playerId) return p
            const owned = p.ownedChipSkins?.includes(skin) || skin === 'classic'
            if (!owned) return p
            const ownedChipSkins = p.ownedChipSkins?.includes(skin)
              ? p.ownedChipSkins
              : [...(p.ownedChipSkins ?? ['classic']), skin]
            return { ...p, chipSkin: skin, ownedChipSkins }
          }),
        })
      },

      buyChipSkin: (playerId, skin, price) => {
        if (!Number.isFinite(price) || price < 0) return false
        const p = get().players.find((x) => x.id === playerId)
        if (!p) return false
        if (p.ownedChipSkins?.includes(skin)) {
          get().setChipSkin(playerId, skin)
          return true
        }
        if (price > 0 && !get().spendCoins(playerId, price)) return false
        set({
          players: get().players.map((x) =>
            x.id === playerId
              ? {
                  ...x,
                  ownedChipSkins: [...new Set([...(x.ownedChipSkins ?? ['classic']), skin])],
                  chipSkin: skin,
                }
              : x,
          ),
        })
        return true
      },

      placeSideBet: (playerId, offerId, stake, payout) => {
        if (!Number.isFinite(stake) || stake <= 0 || !Number.isFinite(payout) || payout <= 0) return false
        if (!get().spendCoins(playerId, stake)) return false
        set({
          activeBets: [
            ...get().activeBets.filter((b) => !(b.playerId === playerId && b.offerId === offerId)),
            { offerId, playerId, stake, payout },
          ],
        })
        return true
      },

      resolveSideBets: (predicate, won) => {
        const { activeBets, players } = get()
        const matched = activeBets.filter(predicate)
        if (!matched.length) return
        let nextPlayers = players
        if (won) {
          nextPlayers = players.map((p) => {
            const gain = matched
              .filter((b) => b.playerId === p.id)
              .reduce((sum, b) => sum + b.stake * b.payout, 0)
            return gain ? { ...p, coins: p.coins + gain, chips: p.coins + gain } : p
          })
        }
        const remain = activeBets.filter((b) => !predicate(b))
        set({ players: nextPlayers, activeBets: remain })
      },

      clearSideBets: (offerId) =>
        set({
          activeBets: offerId
            ? get().activeBets.filter((b) => b.offerId !== offerId)
            : [],
        }),
    }),
    {
      name: 'gag-party-v2',
      partialize: (s) => ({
        ageVerified: s.ageVerified,
        // Ne jamais persister les joueurs d'un salon en ligne : les joueurs locaux restent intacts
        players: s.onlineMode && s.offlineBackup ? s.offlineBackup : s.players,
        startingChips: s.startingChips,
        chipsPerSip: s.chipsPerSip,
        sipHistory: s.sipHistory,
        activeBets: s.onlineMode ? [] : s.activeBets,
      }),
      merge: (persisted, current) => {
        const p = persisted as Partial<PartyState> | undefined
        return {
          ...current,
          ...p,
          players: (p?.players ?? current.players).map((pl) => migratePlayer(pl)),
        }
      },
    },
  ),
)
