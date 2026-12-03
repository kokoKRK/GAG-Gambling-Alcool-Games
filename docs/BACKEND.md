# Backend GAG — Supabase

## Pourquoi Supabase

- Auth email (comptes utilisateurs)
- PostgreSQL + RLS (sécurité au niveau lignes)
- Realtime (présence / salons)
- Anon key côté client uniquement (jamais la `service_role`)

## Setup

1. Créer un projet sur [supabase.com](https://supabase.com)
2. SQL Editor → coller `supabase/migrations/001_init.sql`
3. Authentication → Email provider ON
4. Copier URL + `anon` key dans `.env.local` (voir `.env.example`)
5. `npm run dev`

## Économie

- Chaque profil : **2026 GAG$**
- Reset via RPC `claim_daily_reset()` (migration `002`, date UTC) — fallback client si 002 absente
- Aucun champ d’argent réel
- Appliquer aussi `003_rooms_presence.sql` avant d’utiliser les salons en ligne

## Salons en ligne + présence

Écran **Salon en ligne** (`OnlineLobby`, store `roomStore`). Requiert Supabase + un compte connecté ; sans config, un message renvoie vers **Compte** / ce document.

- **Migration** : exécuter `supabase/migrations/003_rooms_presence.sql` (après 001 et 002). Elle ajoute :
  - `room_members.last_seen` + RPC `bump_presence(p_room_id)` (heartbeat toutes les 25 s ; hors ligne si > 75 s sans battement)
  - policies `room_members_delete_self` (quitter), `rooms_update_host` (l’hôte ferme / change le statut), `room_members_insert_self` (salon non fermé uniquement), `profiles_select_room_mates` (pseudo + GAG$ des membres de mes salons, en lecture seule)
  - publication Realtime de `rooms` et `room_members` (+ `replica identity full`)
- **Flux** : créer → code à 6 caractères ; rejoindre par code ; quitter supprime ma ligne ; si l’hôte quitte, le salon passe en `closed`.
- **Realtime** : le client s’abonne à `room_members` (filtre `room_id`) et `rooms` tant qu’il est dans un salon.
- **Économie** : chaque membre affiche ses GAG$ personnels (`profiles.coins`), jamais additionnés. `chips` = jetons de table du salon.
- Limite connue : `room_members_update_self` permet encore de modifier ses `chips` côté client ; à durcir (RPC) avant tout usage compétitif.

## Déploiement front

Recommandé : **Vercel** (variables d’env `VITE_*`).  
GitHub Pages reste possible mais moins pratique pour les secrets d’env.

## Mode dégradé

Sans variables Supabase, le lobby local fonctionne toujours (soirée sur un appareil).
