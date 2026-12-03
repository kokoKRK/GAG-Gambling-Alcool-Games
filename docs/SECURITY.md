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

## Checklist avant prod

- [ ] RLS testée (utilisateur A ne voit pas le solde de B en update)
- [ ] Confirm email selon politique
- [ ] Headers CSP sur Vercel
- [ ] Revue deps (`npm audit`)
