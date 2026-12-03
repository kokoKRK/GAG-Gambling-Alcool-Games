# Journal de développement — GAG

> Documentation continue. Mis à jour à chaque itération.

## Concept

**GAG (Gambling Alcool Games)** est un jeu de soirée en ligne qui mélange les classiques du casino (blackjack, roulette, poker) avec des pénalités alcoolisées (gorgées).  
**Aucun argent réel.** Jetons virtuels uniquement. **Réservé aux 18+.**

## Direction produit

- Mode **soirée locale** (2–8 joueurs sur le même écran / même navigateur)
- Chaque perte de jetons peut se convertir en **gorgées** à boire
- Trois tables : Blackjack, Roulette Européenne, Poker Texas Hold'em simplifié
- Age gate obligatoire avant toute entrée

## Direction visuelle (v1)

Éviter les clichés IA (violet néon, crème/terracotta, broadsheet).

| Token | Hex | Rôle |
|-------|-----|------|
| Felt | `#0B3D2E` | Fond table casino |
| Oxblood | `#6B1E2A` | Accent alcool / danger |
| Brass | `#C9A227` | Jetons, CTA, titres |
| Ivory | `#F2E8D5` | Cartes, texte clair |
| Ink | `#0A0A0B` | Fond app |
| Smoke | `#1A1F1C` | Panneaux |

- Display : **Syne**
- Body : **DM Sans**
- Signature : toast **shot** quand une pénalité tombe

## Stack

- Vite + React + TypeScript
- CSS modules + design tokens
- Zustand (persist lobby / âge)
- Framer Motion

## Itérations

### 2026-12-03 — Bootstrap & MVP tables

- [x] Concept & design tokens figés
- [x] Scaffold Vite React TS
- [x] Age gate 18+ + LEGAL
- [x] Lobby joueurs (jusqu’à 8)
- [x] Blackjack jouable
- [x] Roulette européenne jouable
- [x] Poker Hold’em simplifié jouable
- [x] Toast gorgées
- [x] Doc README / REGLES / JOURNAL
- [x] Repo GitHub + commits (`kokoKRK/GAG-Gambling-Alcool-Games`)
- [x] Règles in-app (tiroir)
- [x] Toast gorgées en file d’attente
- [x] Tests moteurs Vitest (blackjack / roulette / sips)
- [x] Poker branché sur moteur avancé (pots / actions légales)
- [x] Deploy GitHub Pages (Actions)
- [x] Mode “passe-téléphone” explicite + classement
- [x] Animation deal des cartes
- [ ] Sons optionnels
- [ ] Multijoueur réseau (v2)

### 2026-12-03 — Polish #2

- File de pénalités (plus de toast écrasé)
- Drawer règles + auto-dismiss toast 6s
- Smoke browser : age gate → lobby → blackjack → gorgées OK

### 2026-12-03 — Polish #3

- Scoreboard lobby
- Workflow `.github/workflows/deploy.yml`
- Doc `ARCHITECTURE.md`
- Animation cartes + base Vite conditionnelle (local vs Pages)
- Site live : https://kokokrk.github.io/GAG-Gambling-Alcool-Games/
- Repo rendu **public** (Pages Free)

### 2026-12-03 — Polish #4

- MuteToggle + sons Web Audio (deal / gorgée / win)
- TurnBanner « passe le téléphone » (blackjack & poker)
