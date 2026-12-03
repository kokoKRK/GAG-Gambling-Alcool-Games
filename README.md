# GAG — Gambling Alcool Games

Jeu de soirée en ligne qui mélange **casino** (blackjack, roulette, poker) et **alcool** (gorgées).

> **18+ uniquement.** Aucun argent réel. Jetons virtuels uniquement. Buvez responsablement.

## Démo en ligne

**https://kokokrk.github.io/GAG-Gambling-Alcool-Games/**

Déployée automatiquement via GitHub Actions à chaque push sur `main`
(réglage requis : *Settings → Pages → Source : GitHub Actions*).

## Lancer

```bash
npm install
npm run dev
```

Build production :

```bash
npm run build
npm run preview
```

## Parcours

1. **Age gate** — confirmation 18+
2. **Lobby** — jusqu’à 8 joueurs, jetons de départ
3. **Tables** — Blackjack · Roulette européenne · Poker Hold’em simplifié
4. **Pénalités** — jetons perdus → gorgées (défaut : 25 jetons ≈ 1 gorgée)

## Stack

Vite · React · TypeScript · Zustand · Framer Motion

## Documentation

- [`docs/JOURNAL.md`](docs/JOURNAL.md) — journal d’itérations
- [`docs/REGLES.md`](docs/REGLES.md) — règles maison
- [`LEGAL.md`](LEGAL.md) — avertissements légaux / responsabilité

## Licence

Projet privé / usage festif entre majeurs. Pas un opérateur de jeux d’argent.
