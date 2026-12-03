# GAG — Gambling Alcool Games

Jeu de soirée **casino + alcool** (blackjack, roulette, poker).  
**18+ uniquement.** Aucun argent réel.

## Démo

- GitHub Pages : https://kokokrk.github.io/GAG-Gambling-Alcool-Games/
- Backend recommandé : **Supabase** (Auth + Postgres + Realtime) — voir [`docs/BACKEND.md`](docs/BACKEND.md)
- Front prod conseillé : **Vercel** (env `VITE_SUPABASE_*`)

## Lancer

```bash
npm install
cp .env.example .env.local   # optionnel : comptes en ligne
npm run dev
```

## Économie GAG$

- Solde **personnel** par joueur / compte : **2026 GAG$**
- Reset **1× / jour à minuit** (heure locale)
- Boutique : skins, gorgées à offrir, paris, boosts
- La barre du haut montre le portefeuille du joueur sélectionné (pas un total)

## Parcours

1. Age gate 18+
2. Lobby local et/ou **Connexion** compte
3. Tables (roulette type tapis EU + jetons colorés par joueur)
4. Boutique GAG$

## Stack

Vite · React · TypeScript · Zustand · Framer Motion · Supabase

## Docs

- [`docs/BACKEND.md`](docs/BACKEND.md)
- [`docs/SECURITY.md`](docs/SECURITY.md)
- [`docs/REGLES.md`](docs/REGLES.md)
- [`LEGAL.md`](LEGAL.md)
