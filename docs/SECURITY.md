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
- `002_profiles_hardening.sql` : RPC `claim_daily_reset()` (reset GAG$ côté serveur, date UTC)
- `003_rooms_presence.sql` : policies salon (insert/delete self, update hôte, lecture des profils des membres), RPC `bump_presence`
- `004_match_and_shop.sql` : `room_matches` avec RLS « membres du salon » (`is_room_member`), RPC de match et d’achat (`buy_skin`, `buy_sip_pack`, `set_active_skin`)
- `005_balance_500.sql` : solde par défaut 500
- `006_profiles_realtime.sql` : `profiles` diffusé en Realtime (vérifier que seules les colonnes non sensibles sont exposées aux membres du salon)

Détail de revue : `docs/SECURITY_REVIEW_NOTES.md`.

## Produit TV uniquement

Le chemin TV (gorgées en local) n’utilise ni compte ni boutique. Les menaces côté Supabase ci-dessus concernent les fonctions en ligne, toujours déployées.

## Checklist avant prod

- [ ] Vérifier que `001`–`006` sont appliquées sur le projet Supabase
- [ ] RLS testée (utilisateur A ne voit pas le solde de B en update)
- [ ] Confirm email selon politique
- [ ] CSP : meta dans `index.html` (GitHub Pages) + headers `vercel.json` si Vercel
- [ ] Revue deps (`npm audit`)
- [ ] Edge Functions / RPC pour dépenses GAG$ (ne plus laisser `update` libre sur `coins`)
- [ ] Dashboard Auth : rate-limit + CAPTCHA inscription
