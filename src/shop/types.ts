/**
 * GAG - Gambling Alcool Games (18+, AUCUN argent réel)
 *
 * Types partagés de la boutique. Monnaie 100 % virtuelle : les GAG$ ne
 * s'achètent pas avec de l'argent réel, ils se gagnent uniquement en jouant.
 * Module sans dépendance, sans UI.
 */

/** Nom de la monnaie virtuelle. */
export type CurrencyCode = 'GAG$'

/** Portefeuille virtuel d'un joueur. */
export interface CurrencyWallet {
  readonly currency: CurrencyCode
  /** Solde courant (entier >= 0). */
  readonly balance: number
  /** Total gagné au cours de la vie du portefeuille (stats). */
  readonly lifetimeEarned: number
  /** Total dépensé en boutique (stats). */
  readonly lifetimeSpent: number
}

/** Style cosmétique des jetons casino. */
export type ChipSkinId = 'classic' | 'brass' | 'neon'

/** Identifiants des skins (`smoke-teal` = alias historique de `smoke-neon`). */
export type SkinId =
  | 'felt-classic'
  | 'oxblood-noir'
  | 'brass-luxe'
  | 'smoke-neon'
  | 'smoke-teal'
  | 'ivory-vintage'
  | 'croupier-ink'
  | 'emerald-velvet'
  | 'midnight-gold'

/** Rareté purement cosmétique. */
export type Rarity = 'commun' | 'rare' | 'epique' | 'legendaire'

/** Catégories d'articles de la boutique. */
export type ShopItemKind = 'skin' | 'sipPack' | 'boost' | 'sideBet'

/** Champs communs à tous les articles. */
export interface ShopItemBase {
  readonly id: string
  readonly kind: ShopItemKind
  /** Nom affiché (français). */
  readonly name: string
  /** Description courte (français). */
  readonly description: string
  /** Alias court de `description` (consommé par l'UI boutique). */
  readonly blurb: string
  /** Prix en GAG$ (entier >= 0). */
  readonly price: number
}

/** Jetons de style d'un skin de cartes / de table (aucun composant React). */
export interface CardSkinTokens {
  /** Couleur principale du tapis (hex). */
  readonly feltColor: string
  /** Couleur de bordure / liseré du tapis (hex). */
  readonly feltEdge: string
  /** Dégradé CSS complet du tapis (valeur de `background`). */
  readonly feltBackground: string
  /** Fond du dos des cartes (valeur de `background`). */
  readonly backBackground: string
  /** Couleur du motif / bordure du dos (hex). */
  readonly backAccent: string
  /** Motif du dos de carte. */
  readonly backPattern: 'losanges' | 'rayures' | 'grille' | 'points' | 'filigrane'
  /** Fond de la face des cartes (hex). */
  readonly faceBackground: string
  /** Couleur d'accent de la face (bordure, coins) (hex). */
  readonly faceAccent: string
  /** Couleur des symboles rouges (♥ ♦) (hex). */
  readonly faceRed: string
  /** Couleur des symboles noirs (♠ ♣) (hex). */
  readonly faceBlack: string
  /** Lueur optionnelle (valeur de `box-shadow`). */
  readonly glow?: string
}

/** Skin de cartes + tapis. */
export interface CardSkin extends ShopItemBase {
  readonly kind: 'skin'
  readonly id: SkinId
  readonly rarity: Rarity
  /** Classe CSS à poser sur le conteneur de table (ex. `skin-oxblood-noir`). */
  readonly cssClass: string
  readonly tokens: CardSkinTokens
  /** Skin offert par défaut (prix 0, possédé d'office). */
  readonly isDefault: boolean
}

/** Pack de gorgées achetables, à distribuer plus tard à la table. */
export interface SipPack extends ShopItemBase {
  readonly kind: 'sipPack'
  /** Nombre de gorgées créditées dans la réserve du joueur. */
  readonly sipsGranted: number
  /** Alias de `sipsGranted` (consommé par l'UI boutique). */
  readonly sips: number
}

/** Pari de soirée en GAG$ : le prix est la mise, gain = mise × payout. */
export interface SideBet extends ShopItemBase {
  readonly kind: 'sideBet'
  /** Multiplicateur de gain (mise incluse). */
  readonly payout: number
  /** Table concernée (indicatif). */
  readonly game: 'blackjack' | 'roulette' | 'poker' | 'any'
}

/** Effet d'un boost cosmétique / économique. */
export type BoostEffect =
  | { readonly type: 'winMultiplier'; readonly factor: number }
  | { readonly type: 'refuseDouble'; readonly charges: number }
  | { readonly type: 'sipShield'; readonly sipsAbsorbed: number }
  | { readonly type: 'taunt'; readonly emoji: string }

/** Portée de durée d'un boost. */
export type BoostDuration =
  | { readonly kind: 'rounds'; readonly count: number }
  | { readonly kind: 'uses'; readonly count: number }
  | { readonly kind: 'session' }

/** Boost : léger avantage ou cosmétique de soirée. */
export interface BetBoost extends ShopItemBase {
  readonly kind: 'boost'
  readonly effect: BoostEffect
  readonly duration: BoostDuration
  /** Plafond d'achat par joueur et par soirée (garde-fou). */
  readonly maxPerSession: number
}

/** Union de tout ce que la boutique peut vendre. */
export type ShopItem = CardSkin | SipPack | BetBoost | SideBet

/** Inventaire d'un joueur. */
export interface ShopInventory {
  /** Ids des skins possédés. */
  readonly ownedSkinIds: readonly string[]
  /** Skin actuellement équipé. */
  readonly equippedSkinId: string
  /** Gorgées en réserve (à distribuer). */
  readonly sipReserve: number
  /** Boosts en stock : id -> quantité. */
  readonly boosts: Readonly<Record<string, number>>
}

/** Résultat d'une tentative d'achat. */
export type PurchaseResult =
  | { readonly ok: true; readonly itemId: string; readonly newBalance: number }
  | {
      readonly ok: false
      readonly reason: 'introuvable' | 'solde_insuffisant' | 'deja_possede' | 'limite_atteinte'
      readonly message: string
    }
