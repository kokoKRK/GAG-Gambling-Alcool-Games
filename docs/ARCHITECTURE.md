# Architecture GAG

## Couches

1. **UI React** (`src/components`) — écrans, tables, toasts
2. **État** (`src/store`, Zustand)
   - `partyStore.ts` — joueurs, jetons/gorgées, navigation (`screen`), âge, historique, paris
   - `roomStore.ts` — salon en ligne (Supabase, code 6 caractères, présence)
   - `matchStore.ts` — état de table partagé (`room_matches`, l’hôte tire l’aléatoire)
   - `authStore.ts` — compte Supabase
3. **Moteurs purs** (`src/games`) — blackjack, roulette, poker, cartes (sans React, testés)
4. **Services** (`src/lib`) — mode TV (`tvMode`, `tvNav`), économie (`economy`, `tvEconomy`, `sip`), synchro Supabase (`supabase`, `matchSync`, `walletSync`, `roomPresence`), rapport de soirée, sons

## Produit TV uniquement

GAG ne se joue que sur une télé. `src/lib/tvMode.ts` :

- Client TV si `?tv=1`, `localStorage['gag-tv-mode'] = '1'`, user-agent TV (Google TV, Android TV, Fire TV, Tizen, WebOS…), ou grand écran sans survol avec pointeur grossier.
- Bypass dév : `localhost`, `127.0.0.1`, `10.0.2.2` (émulateur Android), `?dev=1`.
- Sinon : `TvOnlyGate` (téléphone / PC refusés).
- Navigation à la télécommande (D-pad) : `useTvRemote` + `tvNav`.

## Flux (App.tsx)

```
TvOnlyGate (si pas TV) → AgeGate 18+ → TvParty (salon TV) → Table
                                                      ↓
                                               applyChipDelta()
                                                      ↓
                                           SipToast (+ file d’attente)
```

Après l’age gate, les écrans `home`, `online`, `shop` et `auth` sont redirigés vers `tv-party`. La boutique, les comptes et le salon en ligne ne sont donc **pas** sur le chemin TV (composants `Home`, `Shop`, `AuthPanel`, `OnlineLobby` conservés mais non montés).

## Économie

- **Salon TV** (`src/lib/tvEconomy.ts`) : on mise des **gorgées**, pas des GAG$. 15 gorgées par joueur au départ (`TV_START_GORGES`), jetons de 1 / 2 / 5. Perdu = à boire, gagné = à distribuer.
- **GAG$** (comptes / boutique, hors chemin TV) : 500 par joueur, reset quotidien, catalogue dans `src/shop/catalog.ts`.
- `chipsPerSip` (défaut 25, borné 5–200) reste dans `partyStore` pour la conversion jetons → gorgées. Les moteurs peuvent calculer des `sips` pour l’affichage ; la vérité du solde reste le store.

## Persistance

- Local : Zustand `persist`, localStorage `gag-party-v2` — `ageVerified`, `players`, `startingChips`, `chipsPerSip`, `sipHistory`, `activeBets`. Les joueurs d’un salon en ligne ne sont jamais persistés (sauvegarde des joueurs locaux restaurée).
- En ligne : Supabase (Auth, Postgres + RLS, Realtime) — voir [`BACKEND.md`](BACKEND.md).

## Hors scope

- Argent réel, crypto, cash-out (volontairement absents)
- Jeu sur téléphone / PC (produit TV uniquement)
