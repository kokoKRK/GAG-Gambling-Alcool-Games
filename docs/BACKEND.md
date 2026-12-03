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
- Reset si `last_daily_reset` < date du jour (minuit local côté client + sync serveur)
- Aucun champ d’argent réel

## Déploiement front

Recommandé : **Vercel** (variables d’env `VITE_*`).  
GitHub Pages reste possible mais moins pratique pour les secrets d’env.

## Mode dégradé

Sans variables Supabase, le lobby local fonctionne toujours (soirée sur un appareil).
