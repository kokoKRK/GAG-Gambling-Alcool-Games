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
