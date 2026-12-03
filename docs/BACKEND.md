# Backend GAG — Supabase

## Pourquoi Supabase

- Auth email (comptes utilisateurs)
- PostgreSQL + RLS (sécurité au niveau lignes)
- Realtime (présence / salons)
- Anon key côté client uniquement (jamais la `service_role`)

## Setup local automatique (recommandé pour dev)

Prérequis : **Docker Desktop** démarré.

```powershell
npm run db:start          # lance Auth + Postgres + Realtime + Studio
# .env.local est déjà généré avec l’URL locale ; sinon :
npx supabase status -o env
npm run dev
```

| Service | URL |
| --- | --- |
| API | http://127.0.0.1:54321 |
| Studio (admin) | http://127.0.0.1:54323 |
| Mailpit (e-mails) | http://127.0.0.1:54324 |

Les migrations `001`–`003` sont appliquées au `db:start` / `db:reset`.

Scripts npm : `db:start`, `db:stop`, `db:status`, `db:reset`.

## Setup cloud (prod / multi-joueurs Internet)

Impossible de créer le projet cloud **sans ton compte** (token Supabase). Une fois connecté :

1. Créer un access token : https://supabase.com/dashboard/account/tokens  
2. Dans le terminal : `$env:SUPABASE_ACCESS_TOKEN="sbp_…"` puis demander à l’agent de provisionner, **ou** :
   ```powershell
   npx supabase login
   npx supabase orgs list
   npx supabase projects create gag --org-id <ORG> --db-password <MOT_DE_PASSE> --region eu-west-1 --yes
   npx supabase link --project-ref <REF>
   npx supabase db push
   ```
3. Mettre les clés **anon** cloud dans `.env.local` / Vercel / GitHub Actions secrets.

## Économie

- Chaque profil : **2026 GAG$**
- Reset via RPC `claim_daily_reset()` (migration `002`, date UTC)
- Aucun champ d’argent réel

## Salons en ligne + présence

Écran **Salon en ligne** (`OnlineLobby`, store `roomStore`). Requiert Supabase + un compte connecté.

- Heartbeat `bump_presence` (~25 s) ; hors ligne si > 75 s
- Créer / rejoindre par code 6 caractères ; GAG$ personnels affichés (jamais additionnés)

## Déploiement front

- **GitHub Pages** : front public (déjà en ligne). Pour le cloud backend, injecter `VITE_SUPABASE_*` dans le workflow.
- **Vercel** : optionnel (`npx vercel login` puis env `VITE_*`).

## Mode dégradé

Sans Docker / sans variables Supabase, le lobby **local** (passe-téléphone) reste jouable.
