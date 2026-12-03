/**
 * GAG - Gambling Alcool Games (18+, AUCUN argent réel)
 *
 * Catalogue de la boutique. Monnaie : GAG$ (virtuelle, non convertible).
 * Données pures, sans UI : les skins exposent des jetons de style et une classe CSS.
 */

import type {
  BetBoost,
  CardSkin,
  CurrencyCode,
  CurrencyWallet,
  ShopItem,
  SideBet,
  SipPack,
} from './types'

// ---------------------------------------------------------------------------
// Monnaie
// ---------------------------------------------------------------------------

export const CURRENCY_NAME: CurrencyCode = 'GAG$'
export const CURRENCY_LABEL = 'GAG$ (monnaie virtuelle, sans valeur réelle)'
/** Alias court utilisé par l'UI (`{CURRENCY}`). */
export const CURRENCY: CurrencyCode = CURRENCY_NAME
/** Solde quotidien (reset minuit local) — aussi solde de départ. */
export const STARTING_BALANCE = 2026
/** Alias utilisé par `partyStore`. */
export const STARTING_COINS = STARTING_BALANCE
export const DEFAULT_SKIN_ID = 'felt-classic'

export const EMPTY_WALLET: CurrencyWallet = {
  currency: CURRENCY_NAME,
  balance: STARTING_BALANCE,
  lifetimeEarned: STARTING_BALANCE,
  lifetimeSpent: 0,
}

// ---------------------------------------------------------------------------
// Skins de cartes
// ---------------------------------------------------------------------------

const RAW_CARD_SKINS: readonly Omit<CardSkin, 'blurb'>[] = [
  {
    id: 'felt-classic',
    kind: 'skin',
    name: 'Tapis Classique',
    description: 'Le vert casino historique. Sobre, efficace, offert à tous.',
    price: 0,
    rarity: 'commun',
    isDefault: true,
    cssClass: 'skin-felt-classic',
    tokens: {
      feltColor: '#0B3D2E',
      feltEdge: '#C9A227',
      feltBackground: 'radial-gradient(ellipse at 50% 35%, #12553F 0%, #0B3D2E 55%, #072A20 100%)',
      backBackground: 'linear-gradient(145deg, #6B1E2A 0%, #4A141D 100%)',
      backAccent: '#C9A227',
      backPattern: 'losanges',
      faceBackground: '#F2E8D5',
      faceAccent: '#C9A227',
      faceRed: '#B3262E',
      faceBlack: '#0A0A0B',
    },
  },
  {
    id: 'oxblood-noir',
    kind: 'skin',
    name: 'Sang de Bœuf Noir',
    description: 'Tapis bordeaux profond, dos noir laqué et liseré cuivre. Ambiance fumoir.',
    price: 400,
    rarity: 'rare',
    isDefault: false,
    cssClass: 'skin-oxblood-noir',
    tokens: {
      feltColor: '#4A141D',
      feltEdge: '#B8733F',
      feltBackground: 'radial-gradient(ellipse at 50% 30%, #6B1E2A 0%, #4A141D 55%, #260A0F 100%)',
      backBackground: 'linear-gradient(160deg, #1A1A1C 0%, #0A0A0B 100%)',
      backAccent: '#B8733F',
      backPattern: 'rayures',
      faceBackground: '#EFE4D0',
      faceAccent: '#6B1E2A',
      faceRed: '#8E1B2B',
      faceBlack: '#0A0A0B',
    },
  },
  {
    id: 'brass-luxe',
    kind: 'skin',
    name: 'Laiton Luxe',
    description: 'Tapis vert bouteille, dos doré martelé et faces ivoire. Le grand salon.',
    price: 900,
    rarity: 'epique',
    isDefault: false,
    cssClass: 'skin-brass-luxe',
    tokens: {
      feltColor: '#08332A',
      feltEdge: '#E0B93C',
      feltBackground: 'radial-gradient(ellipse at 50% 30%, #0F4A3A 0%, #08332A 60%, #04201A 100%)',
      backBackground: 'linear-gradient(135deg, #E0B93C 0%, #C9A227 45%, #8F7016 100%)',
      backAccent: '#4A3A08',
      backPattern: 'filigrane',
      faceBackground: '#FBF4E2',
      faceAccent: '#C9A227',
      faceRed: '#A52129',
      faceBlack: '#16130A',
      glow: '0 0 18px rgba(224, 185, 60, 0.35)',
    },
  },
  {
    id: 'smoke-neon',
    kind: 'skin',
    name: 'Fumée Néon',
    description: 'Tapis anthracite enfumé, néon sarcelle et ambre. Fin de soirée en club.',
    price: 1500,
    rarity: 'legendaire',
    isDefault: false,
    cssClass: 'skin-smoke-neon',
    tokens: {
      feltColor: '#1A1F1C',
      feltEdge: '#2EC4B6',
      feltBackground: 'radial-gradient(ellipse at 50% 25%, #26302B 0%, #1A1F1C 55%, #0C0F0D 100%)',
      backBackground: 'linear-gradient(150deg, #121715 0%, #0A0D0C 100%)',
      backAccent: '#2EC4B6',
      backPattern: 'grille',
      faceBackground: '#E9EEE9',
      faceAccent: '#2EC4B6',
      faceRed: '#E0553A',
      faceBlack: '#0A0D0C',
      glow: '0 0 20px rgba(46, 196, 182, 0.45)',
    },
  },
  {
    id: 'ivory-vintage',
    kind: 'skin',
    name: 'Ivoire Vintage',
    description: 'Papier jauni, encre sépia et tapis olive. Comme sorti d’un tiroir de grand-père.',
    price: 650,
    rarity: 'rare',
    isDefault: false,
    cssClass: 'skin-ivory-vintage',
    tokens: {
      feltColor: '#3F4A2C',
      feltEdge: '#D9C79A',
      feltBackground: 'radial-gradient(ellipse at 50% 35%, #55623B 0%, #3F4A2C 60%, #2A331C 100%)',
      backBackground: 'linear-gradient(145deg, #E9DDBD 0%, #CDBB8E 100%)',
      backAccent: '#6B1E2A',
      backPattern: 'points',
      faceBackground: '#F4EAD0',
      faceAccent: '#8A6D3B',
      faceRed: '#9A2A2A',
      faceBlack: '#2B2417',
    },
  },
  {
    id: 'croupier-ink',
    kind: 'skin',
    name: 'Encre du Croupier',
    description: 'Tout en noir et laiton : dos encre, faces crème. Le croupier ne sourit jamais.',
    price: 1100,
    rarity: 'epique',
    isDefault: false,
    cssClass: 'skin-croupier-ink',
    tokens: {
      feltColor: '#0A0A0B',
      feltEdge: '#C9A227',
      feltBackground: 'radial-gradient(ellipse at 50% 30%, #1C1C1F 0%, #0A0A0B 65%, #000000 100%)',
      backBackground: 'linear-gradient(150deg, #101012 0%, #000000 100%)',
      backAccent: '#C9A227',
      backPattern: 'filigrane',
      faceBackground: '#F6EFDC',
      faceAccent: '#0A0A0B',
      faceRed: '#9C1F28',
      faceBlack: '#0A0A0B',
      glow: '0 0 14px rgba(201, 162, 39, 0.25)',
    },
  },
  {
    id: 'emerald-velvet',
    kind: 'skin',
    name: 'Velours Émeraude',
    description: 'Feutre émeraude saturé, dos sapin et liseré champagne. Table VIP.',
    price: 700,
    rarity: 'rare',
    isDefault: false,
    cssClass: 'skin-emerald-velvet',
    tokens: {
      feltColor: '#0E4D3A',
      feltEdge: '#E8D5A3',
      feltBackground: 'radial-gradient(ellipse at 50% 30%, #1A6B52 0%, #0E4D3A 55%, #083528 100%)',
      backBackground: 'linear-gradient(150deg, #1B4D3E 0%, #0C2E24 100%)',
      backAccent: '#E8D5A3',
      backPattern: 'losanges',
      faceBackground: '#F7F0E0',
      faceAccent: '#0E4D3A',
      faceRed: '#A52129',
      faceBlack: '#0A0A0B',
    },
  },
  {
    id: 'midnight-gold',
    kind: 'skin',
    name: 'Minuit Doré',
    description: 'Nuit bleutée, dorures mates et faces ivoire froid. Afterhours.',
    price: 1300,
    rarity: 'legendaire',
    isDefault: false,
    cssClass: 'skin-midnight-gold',
    tokens: {
      feltColor: '#0F1A2E',
      feltEdge: '#D4AF37',
      feltBackground: 'radial-gradient(ellipse at 50% 28%, #1A2A48 0%, #0F1A2E 55%, #070D18 100%)',
      backBackground: 'linear-gradient(145deg, #1A2744 0%, #0A1020 100%)',
      backAccent: '#D4AF37',
      backPattern: 'filigrane',
      faceBackground: '#F3EFE6',
      faceAccent: '#D4AF37',
      faceRed: '#B3262E',
      faceBlack: '#0A0A0B',
      glow: '0 0 20px rgba(212, 175, 55, 0.3)',
    },
  },
]

export const CARD_SKINS: readonly CardSkin[] = RAW_CARD_SKINS.map((s) => ({
  ...s,
  blurb: s.description,
}))

// ---------------------------------------------------------------------------
// Packs de gorgées
// ---------------------------------------------------------------------------

const RAW_SIP_PACKS: readonly Omit<SipPack, 'blurb' | 'sips'>[] = [
  {
    id: 'sip-pack-mini',
    kind: 'sipPack',
    name: 'Mini-Pack',
    description: '3 gorgées à distribuer quand tu veux. Pour un petit règlement de comptes.',
    price: 120,
    sipsGranted: 3,
  },
  {
    id: 'sip-pack-tournee',
    kind: 'sipPack',
    name: 'La Tournée',
    description: '6 gorgées à répartir entre les joueurs de ton choix.',
    price: 220,
    sipsGranted: 6,
  },
  {
    id: 'sip-pack-gros-bonnet',
    kind: 'sipPack',
    name: 'Gros Bonnet',
    description: '12 gorgées : le pouvoir de faire boire toute la table.',
    price: 400,
    sipsGranted: 12,
  },
  {
    id: 'sip-pack-cul-sec',
    kind: 'sipPack',
    name: 'Cul Sec Royal',
    description: '20 gorgées de réserve. Boire de l’eau entre deux, c’est recommandé.',
    price: 650,
    sipsGranted: 20,
  },
]

export const SIP_PACKS: readonly SipPack[] = RAW_SIP_PACKS.map((p) => ({
  ...p,
  blurb: p.description,
  sips: p.sipsGranted,
}))

// ---------------------------------------------------------------------------
// Boosts (cosmétiques / légère économie)
// ---------------------------------------------------------------------------

const RAW_BET_BOOSTS: readonly Omit<BetBoost, 'blurb'>[] = [
  {
    id: 'boost-main-chanceuse',
    kind: 'boost',
    name: 'Main Chanceuse',
    description: 'Tes gains en GAG$ sont multipliés par 1,25 sur les 3 prochaines manches.',
    price: 180,
    effect: { type: 'winMultiplier', factor: 1.25 },
    duration: { kind: 'rounds', count: 3 },
    maxPerSession: 2,
  },
  {
    id: 'boost-refus-double',
    kind: 'boost',
    name: 'Joker du Refus',
    description: 'Refuse un double (règle maison) sans gorgée de pénalité. Usage unique.',
    price: 140,
    effect: { type: 'refuseDouble', charges: 1 },
    duration: { kind: 'uses', count: 1 },
    maxPerSession: 3,
  },
  {
    id: 'boost-gilet-pare-gorgees',
    kind: 'boost',
    name: 'Gilet Pare-Gorgées',
    description: 'Absorbe jusqu’à 2 gorgées de pénalité. Ne protège pas de la honte.',
    price: 260,
    effect: { type: 'sipShield', sipsAbsorbed: 2 },
    duration: { kind: 'uses', count: 1 },
    maxPerSession: 2,
  },
  {
    id: 'boost-emote-sarcasme',
    kind: 'boost',
    name: 'Emote Sarcasme',
    description: 'Affiche un 🥂 moqueur à côté de ton pseudo pour toute la soirée. Purement cosmétique.',
    price: 60,
    effect: { type: 'taunt', emoji: '🥂' },
    duration: { kind: 'session' },
    maxPerSession: 1,
  },
]

export const BET_BOOSTS: readonly BetBoost[] = RAW_BET_BOOSTS.map((b) => ({
  ...b,
  blurb: b.description,
}))

// ---------------------------------------------------------------------------
// Paris de soirée (mise en GAG$, jamais d'argent réel)
// ---------------------------------------------------------------------------

const RAW_SIDE_BETS: readonly Omit<SideBet, 'blurb'>[] = [
  {
    id: 'bet-blackjack',
    kind: 'sideBet',
    name: 'Blackjack Naturel',
    description: 'Parie qu’un joueur sortira un blackjack naturel (As + figure) à la prochaine main.',
    price: 50,
    payout: 4,
    game: 'blackjack',
  },
  {
    id: 'bet-roulette-rouge',
    kind: 'sideBet',
    name: 'Rouge Gagnant',
    description: 'Parie que la prochaine bille s’arrête sur une case rouge.',
    price: 40,
    payout: 2,
    game: 'roulette',
  },
  {
    id: 'bet-poker-paire',
    kind: 'sideBet',
    name: 'Paire d’As',
    description: 'Parie qu’un joueur montrera une paire d’As ou mieux au showdown.',
    price: 60,
    payout: 5,
    game: 'poker',
  },
  {
    id: 'bet-roulette-zero',
    kind: 'sideBet',
    name: 'Zéro Vert',
    description: 'Parie que la bille tombe sur le 0. Gros risque, gros payout.',
    price: 30,
    payout: 12,
    game: 'roulette',
  },
  {
    id: 'bet-blackjack-bust',
    kind: 'sideBet',
    name: 'Bust Collectif',
    description: 'Parie qu’au moins un joueur dépassera 21 sur la prochaine main.',
    price: 45,
    payout: 3,
    game: 'blackjack',
  },
]

export const SIDE_BETS: readonly SideBet[] = RAW_SIDE_BETS.map((b) => ({
  ...b,
  blurb: b.description,
}))

// ---------------------------------------------------------------------------
// Catalogue global + helpers purs
// ---------------------------------------------------------------------------

/** Catalogue affiché (GAG$ uniquement — packs gorgées retirés de la boutique). */
export const SHOP_CATALOG: readonly ShopItem[] = [
  ...CARD_SKINS,
  ...BET_BOOSTS,
  ...SIDE_BETS,
]

export const getShopItem = (id: string): ShopItem | undefined =>
  SHOP_CATALOG.find((item) => item.id === id)

export const getCardSkin = (id: string): CardSkin | undefined =>
  CARD_SKINS.find((skin) => skin.id === id)

/** Skin par défaut (garanti présent dans le catalogue). */
export const getDefaultSkin = (): CardSkin => {
  const skin = getCardSkin(DEFAULT_SKIN_ID)
  if (!skin) throw new Error(`Skin par défaut introuvable : ${DEFAULT_SKIN_ID}`)
  return skin
}

/** Formate un prix : `1 500 GAG$` (gratuit si 0). */
export const formatPrice = (price: number): string =>
  price === 0 ? 'Gratuit' : `${price.toLocaleString('fr-FR')} ${CURRENCY_NAME}`
