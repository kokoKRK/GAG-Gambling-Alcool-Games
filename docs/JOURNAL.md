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

## Prochaine vague (voir ROADMAP)

Rooms réseau, thèmes, stats export JSON, plus de règles maison configurables.
