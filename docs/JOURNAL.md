# Journal de développement — GAG

> Documentation continue. Mis à jour à chaque itération.

## Concept

**GAG (Gambling Alcool Games)** est un jeu de soirée en ligne qui mélange les classiques du casino (blackjack, roulette, poker) avec des pénalités alcoolisées (gorgées).  
**Aucun argent réel.** Jetons virtuels uniquement. **Réservé aux 18+.**

## Liens

- Repo : https://github.com/kokoKRK/GAG-Gambling-Alcool-Games
- Live : https://kokokrk.github.io/GAG-Gambling-Alcool-Games/
- Local : `npm install && npm run dev`

## Direction visuelle

Felt `#0B3D2E` · Oxblood `#6B1E2A` · Brass `#C9A227` · Ivory `#F2E8D5` · Ink `#0A0A0B` · Smoke `#1A1F1C`  
Fonts : Syne (display) + DM Sans (body). Signature : toast shot + conversion jeton→gorgée.

## Stack

Vite · React · TypeScript · Zustand · Framer Motion · Vitest · GitHub Actions Pages

## Itérations (2026-12-03)

1. Bootstrap MVP — age gate, lobby, 3 tables, docs, premier commit + GitHub
2. Règles drawer, file de toasts, tests moteurs, poker moteur avancé
3. Scoreboard, passe-téléphone, Pages public, ARCHITECTURE
4. Sons, TurnBanner, mute
5. Tests poker, sons roulette
6. Historique gorgées, chips/gorgée UI, reveal poker, PWA manifest, règle « refuser le double »
7. Défis surprise + ROADMAP
8. Export rapport de soirée (clipboard)
9. Économie GAG$ + boutique (catalogue et types, sans UI)

## Économie GAG$ / boutique

- **GAG$** : monnaie 100 % virtuelle, jamais achetable avec de l'argent réel, sans valeur ni conversion. Solde de départ : 500 GAG$.
- Code : `src/shop/types.ts` (types partagés) et `src/shop/catalog.ts` (données + helpers purs). Aucun composant React pour l'instant.
- **Skins** (tapis + dos + face, via `cssClass` et jetons de style) : `felt-classic` (0, défaut), `oxblood-noir` (400), `ivory-vintage` (650), `brass-luxe` (900), `croupier-ink` (1100), `smoke-neon` (1500, alias historique `smoke-teal`). Palette bordeaux / laiton / sarcelle, pas de violet.
- **Packs de gorgées** (réserve à distribuer plus tard) : Mini-Pack 3 (120), La Tournée 6 (220), Gros Bonnet 12 (400), Cul Sec Royal 20 (650).
- **Boosts** : Main Chanceuse (×1,25 gains, 3 manches, 180), Joker du Refus (refuser un double, 140), Gilet Pare-Gorgées (absorbe 2 gorgées, 260), Emote Sarcasme (cosmétique, 60). Plafond d'achat par soirée.
- **Paris de soirée** (`SIDE_BETS`) : `bet-blackjack` (50, ×4), `bet-roulette-rouge` (40, ×2), `bet-poker-paire` (60, ×5).
- Alias de compatibilité pour l'UI/store : `CURRENCY`, `STARTING_COINS`, `blurb`, `sips`, type `SkinId`.
- Garde-fou : les gorgées achetées restent à la discrétion du joueur qui les reçoit (hydratation, pas de contrainte). À brancher plus tard sur `partyStore` (portefeuille, inventaire, achats via `PurchaseResult`).

## Itérations suivantes (jusqu'au 2026-12-08)

10. Backend Supabase : comptes, salons en ligne (code 6 caractères), présence, état de table partagé `room_matches`, boutique via RPC (migrations `001`–`006`)
11. UI boutique + portefeuille GAG$ synchronisé, solde 500 et reset quotidien
12. Mode TV Google : salon canapé, navigation D-pad, télécommande virtuelle
13. **Produit TV uniquement** (`TvOnlyGate`) : AgeGate → salon TV → tables ; économie TV en gorgées (15 par joueur, jetons 1/2/5)
14. Blackjack casino : tapis plein écran, mises séquentielles avec jetons, donne croupier d'abord, fanfare BLACKJACK + tournée, récap gorgées stable
15. Corrections du split et du double (enchaînement des mains, cascade verticale, scores anti-spoil, cadence croupier / joueurs)

Règles de comportement du blackjack TV : `.cursor/rules/gag-agent.mdc`.

## Prochaine vague (voir ROADMAP)

Thèmes de table, stats export JSON, plus de règles maison configurables, accessibilité, durcissement serveur des dépenses GAG$.
