# Backend GAG — Supabase

## Projet cloud (prod)

- **Ref** : `iztygiookucbtpmeveic`
- **URL API** : `https://iztygiookucbtpmeveic.supabase.co`
- **Région** : `eu-west-1`
- Migrations `001`–`004` appliquées (profiles, rooms, présence, `room_matches`, boutique RPC) ; **`005` et `006` à vérifier** dans le dashboard (application manuelle via SQL Editor si absentes)

> Le produit est TV uniquement : comptes, salon en ligne et boutique ne sont pas sur le chemin TV actuel (voir `ARCHITECTURE.md`). Le backend reste en place pour ces fonctions.

## Migrations

| Fichier | Contenu |
|---|---|
| `001_init.sql` | Auth + `profiles` / `rooms` / `room_members` + RLS de base |
| `002_profiles_hardening.sql` | RPC `claim_daily_reset()` (reset quotidien côté serveur, date UTC) |
| `003_rooms_presence.sql` | `room_members.last_seen`, RPC `bump_presence`, policies salon, Realtime `rooms` / `room_members` |
| `004_match_and_shop.sql` | Table `room_matches` + RPC `start_match` / `patch_match_state` / `end_match`, boutique `buy_skin` / `buy_sip_pack` / `set_active_skin` |
| `005_balance_500.sql` | Solde par défaut 500 GAG$ (`coins`), `claim_daily_reset` et `handle_new_user` alignés |
| `006_profiles_realtime.sql` | Realtime sur `profiles` |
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
