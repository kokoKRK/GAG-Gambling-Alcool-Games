# Sécurité GAG v2

## Principes

- **Pas d’argent réel**, pas de compte, pas de données personnelles stockées côté serveur.
- Age gate 18+ sur la télé et sur chaque téléphone (déclaratif).
- Secrets : seule la clé **publique** Supabase (`anon` ou `sb_publishable_…`) est dans le bundle ; `supabase.ts` refuse une clé `service_role` / `sb_secret_…`.
- Pseudos nettoyés (caractères de contrôle retirés, 16 caractères max) et affichés en texte React (pas de HTML injecté).

## Lien TV ⇄ téléphones

- Canal Realtime Broadcast public pour qui connaît le code à 6 caractères : tout message entrant est validé (`parseLinkMessage`).
- Chiffrement de bout en bout ECDH P-256 + AES-GCM : les cartes privées du poker ne sont lisibles que par leur téléphone ; une action forgée ou modifiée ne se déchiffre pas ; compteur croissant contre le rejeu.
- Un siège est lié à la clé publique du téléphone qui l’a pris : un autre téléphone ne peut pas le reprendre.
- « Nouveau code » sur la télé ferme le salon aux curieux.

## Limites connues

- La télé fait foi : quelqu’un qui a la télécommande peut retirer un joueur ou passer son tour (voulu en soirée).
- Les tables des anciennes versions restent dans Supabase sans être utilisées ; les supprimer est une décision à part.
