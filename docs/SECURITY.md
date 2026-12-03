# Sécurité GAG

## Principes

- **Pas d’argent réel** : jetons / GAG$ purement virtuels
- Age gate 18+ côté client (complété plus tard par ToS compte)
- Secrets : uniquement `VITE_SUPABASE_ANON_KEY` (publique par design). Jamais `service_role` dans le front
- RLS : un joueur ne lit/modifie que son profil
- Mots de passe : min 8 caractères ; hashing géré par Supabase Auth
- Pas de HTML injecté dans les pseudos (text nodes React)

## Menaces connues (MVP)

- Truquage client des jetons en mode local (attendu hors serveur)
- Avec Supabase : valider les deltas critiques via Edge Functions (v2)
- Rate-limit auth : activer dans le dashboard Supabase

## Migrations

- `001_init.sql` : Auth + `profiles` / `rooms` / `room_members` + RLS de base
- `002_profiles_hardening.sql` : RPC `claim_daily_reset()` (reset GAG$ 2026 côté serveur, date UTC)

Détail de revue : `docs/SECURITY_REVIEW_NOTES.md`.

## Checklist avant prod

- [ ] Appliquer `001` + `002` sur le projet Supabase
- [ ] RLS testée (utilisateur A ne voit pas le solde de B en update)
- [ ] Confirm email selon politique
- [ ] CSP : meta dans `index.html` (GitHub Pages) + headers `vercel.json` si Vercel
- [ ] Revue deps (`npm audit`)
- [ ] Edge Functions / RPC pour dépenses GAG$ (ne plus laisser `update` libre sur `coins`)
- [ ] Dashboard Auth : rate-limit + CAPTCHA inscription
