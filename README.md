# GAG — Gambling Alcool Games

Le casino de soirée où l’on mise des **gorgées**, pas de l’argent.
La **télé** (Google TV) est la table, les **téléphones** sont les manettes.
**18+ uniquement.** Aucun argent réel, aucun compte.

## Comment on joue

1. Ouvrir GAG sur la télé (navigateur Google TV) : https://kokokrk.github.io/GAG-Gambling-Alcool-Games/?tv
2. Chacun scanne le QR code affiché (ou ouvre GAG et tape le code), choisit un pseudo, confirme 18+.
3. Le **chef de table** (👑, premier connecté) lance un jeu depuis son téléphone, ou avec la télécommande.
4. On mise des gorgées sur son téléphone. **Perdu = tu bois ta mise. Gagné = tu distribues tes gains** en touchant le nom des autres.

Jeux : **Blackjack**, **Roulette**, **Poker Texas Hold’em** (cartes cachées sur le téléphone). Règles : [`docs/REGLES.md`](docs/REGLES.md).

## Lancer en local

```bash
npm install
npm run dev          # http://localhost:5173/?tv
npm test
```

Tester TV + téléphones sans Supabase : ouvrir `?tv&link=local` dans un onglet, puis `?join=CODE&link=local` dans d’autres onglets du même navigateur.

Pour de vrais téléphones, la page doit être en **https** (chiffrement Web Crypto) et `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (clé publique) doivent être définis (`.env.local`, ou secrets GitHub pour le déploiement).

## Stack

Vite · React 19 · TypeScript · Zustand · Supabase Realtime (Broadcast uniquement)

## Docs

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/REGLES.md`](docs/REGLES.md)
- [`docs/SECURITY.md`](docs/SECURITY.md)
- [`LEGAL.md`](LEGAL.md)
