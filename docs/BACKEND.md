# Backend GAG — Supabase

## Projet cloud (prod)

- **Ref** : `iztygiookucbtpmeveic`
- **URL API** : `https://iztygiookucbtpmeveic.supabase.co`
- **Région** : `eu-west-1`
- Migrations `001`–`004` appliquées (profiles, rooms, présence, `room_matches`, boutique RPC)
- Auth : `mailer_autoconfirm` ON · site URL GitHub Pages
- Front CI : secrets `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` sur le repo GitHub

## Pourquoi Supabase

- Auth email (comptes utilisateurs)
- PostgreSQL + RLS
- Realtime (présence / salons / état de table)
- Anon key côté client uniquement (jamais la `service_role`)

## Flux joueur

1. Compte → inscription / connexion
2. **Salon en ligne** → créer ou rejoindre (code 6 caractères)
3. Hôte lance Blackjack / Roulette / Poker
4. État de table partagé via `room_matches` (hôte = RNG)
5. Boutique : skins / packs gorgées via RPC `buy_skin` / `buy_sip_pack`

## Setup local (Docker)

```powershell
npm run db:start
# optionnel : écraser .env.local avec les clés locales
npm run dev
```

## Scripts

- `db:start` / `db:stop` / `db:status` / `db:reset`
- Cloud : `npx supabase db push --remote --yes` (avec `SUPABASE_ACCESS_TOKEN`)

## Sécurité

- Ne jamais committer `.env.local` ni access tokens `sbp_…`
- Tourner / révoquer tout token exposé dans un chat
- Détails : `docs/SECURITY.md` + `docs/SECURITY_REVIEW_NOTES.md`
