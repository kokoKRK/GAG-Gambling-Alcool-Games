# Architecture GAG

## Couches

1. **UI React** (`src/components`) — écrans, tables, toasts
2. **État soirée** (`src/store/partyStore.ts`) — joueurs, jetons, gorgées, navigation, âge
3. **Moteurs purs** (`src/games`) — blackjack, roulette, poker, cartes (sans React)

## Flux typique

```
AgeGate → Home → Lobby → Table
                ↓
         applyChipDelta()
                ↓
         SipToast (+ file d’attente)
```

## Conversion alcool

`chipsPerSip` (défaut 25) vit dans le store. Les moteurs peuvent aussi calculer des `sips` pour l’affichage ; la vérité bankroll reste le store.

## Persistance

Zustand `persist` garde : `ageVerified`, `players`, `startingChips`, `chipsPerSip` (localStorage `gag-party-v1`).

## Hors scope v1

- Multijoueur réseau / WebSocket
- Comptes utilisateurs
- Argent réel (volontairement absent)

## Téléphones = manettes (`src/remote/`)

- La **TV** reste l'autorité : elle fait tourner les moteurs et affiche la table publique.
- Le salon TV affiche un **QR code** + un code à 6 caractères (`PhoneInvite`). Le téléphone ouvre `?join=CODE`, choisit un pseudo, confirme 18+ : **aucun compte**.
- Transport : Supabase Realtime **Broadcast** sur le canal `gag-tv-<CODE>` (aucune table, aucune migration, clé anon). Sans Supabase ou avec `?link=local` : `BroadcastChannel` (tests dans des onglets du même navigateur).
- Chaque téléphone échange une clé **ECDH P-256** avec la TV ; vues et actions sont chiffrées en **AES-GCM**. Personne d'autre sur le canal ne peut lire les cartes privées du poker ni jouer à la place d'un autre (anti-rejeu par compteur).
- Une table publie une `PhoneView` par joueur (titre, cartes, infos, boutons) via `usePhoneViews(game, views, onAction)` ; le téléphone n'est qu'un afficheur de boutons générique (`PhoneController`).
- Web Crypto exige **HTTPS** (ou localhost) : en http sur le réseau local, le salon TV l'indique et les manettes sont désactivées.
