# GAG — Gambling Alcool Games

Jeu de soirée **casino + alcool** (blackjack, roulette, poker) qui se joue **sur la télé du salon**, à la télécommande.  
**18+ uniquement.** Aucun argent réel.

## Démo

- GitHub Pages : https://kokokrk.github.io/GAG-Gambling-Alcool-Games/ (ajouter `?tv=1` pour forcer le mode TV)
- Backend : **Supabase** (Auth + Postgres + Realtime) — voir [`docs/BACKEND.md`](docs/BACKEND.md)
- Front prod possible sur **Vercel** (`vercel.json`, env `VITE_SUPABASE_*`)

## Lancer

```bash
npm install
cp .env.example .env.local   # optionnel : comptes en ligne (clé anon uniquement)
npm run dev                  # localhost contourne la barrière TV
npm test
npm run build
```

Tester le mode TV ailleurs qu’en local : `?tv=1` (ou `?dev=1` pour contourner la barrière). Émulateur Android TV : `10.0.2.2` est aussi accepté.

## Parcours (TV)

1. Téléphone / PC → écran « réservé à la télé »
2. Age gate 18+
3. Salon TV : prénoms des joueurs, **15 gorgées** chacun
4. Tables : blackjack (casino, split / double), roulette (tapis EU, jetons colorés par joueur), poker
5. Perdu = à boire, gagné = à distribuer ; récap des gorgées en fin de manche

## Économie

- **Salon TV** : on mise des gorgées (jetons de 1 / 2 / 5).
- **GAG$** (comptes en ligne, hors chemin TV) : 500 GAG$ par joueur, reset 1× / jour, boutique (skins, packs de gorgées, boosts, paris). Monnaie 100 % virtuelle, jamais achetable.

## Stack

Vite · React 19 · TypeScript · Zustand · Framer Motion · Supabase · Vitest · GitHub Actions (Pages)

## Docs

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/BACKEND.md`](docs/BACKEND.md)
- [`docs/SECURITY.md`](docs/SECURITY.md)
- [`docs/REGLES.md`](docs/REGLES.md)
- [`docs/ROADMAP.md`](docs/ROADMAP.md) · [`docs/JOURNAL.md`](docs/JOURNAL.md)
- [`LEGAL.md`](LEGAL.md)
