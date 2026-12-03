# Revue de sécurité GAG — notes

Date : 3 déc. 2026 · Périmètre : `src/lib/supabase.ts`, `src/store/authStore.ts`, `supabase/migrations/001_init.sql`, `src/store/partyStore.ts`, `.env.example`, `src/components/AuthPanel.tsx` (+ `.gitignore`, `deploy.yml`, `docs/SECURITY.md` pour le contexte).

Aucun code applicatif n'a été modifié : les correctifs ci-dessous sont des recommandations à appliquer fichier par fichier.

## Bilan rapide (ce qui est bien)

- Le client Supabase n'utilise que `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` ; aucune occurrence de `service_role` dans `src/`.
- `.env.example` ne contient que des placeholders ; `.env` / `.env.*` / `*.local` sont ignorés par git (aucun `.env.local` présent dans le dossier).
- RLS activée sur les 3 tables ; `profiles` n'est lisible que par son propriétaire.
- Pas de `dangerouslySetInnerHTML` ; les pseudos sont rendus en text nodes React.
- Le CI ne passe que l'URL et la clé anon au build.

## Top 5 des risques

### 1. (Élevé) `profiles` : le client peut écrire son propre solde — `001_init.sql` + `authStore.ts`

- `profiles_update_own` et `profiles_insert_own` autorisent la modification de **toutes les colonnes** : `coins`, `sip_bank`, `owned_skins`, `last_daily_reset`, `created_at`. N'importe quel utilisateur connecté peut faire `supabase.from('profiles').update({ coins: 2000000000, sip_bank: 999999 })` depuis la console.
- `authStore.refreshProfile` fait lui-même ce `update` des `coins` (reset quotidien calculé avec l'**heure locale du navigateur**), et `signUp` fait un `upsert` avec `coins`. La logique « serveur » est donc entièrement déléguée au client.
- Incohérence de fuseau : la colonne a `default` en date **UTC**, le client calcule en date **locale** (`todayLocalISO`). Changer l'horloge ou le fuseau permet aussi de déclencher des resets à volonté.
- `active_skin` n'est pas contraint à appartenir à `owned_skins`.

**Correctifs (nouvelle migration `002_profiles_hardening.sql`, ne pas réécrire `001`)**

```sql
-- 1) Colonnes écrivables par le client : uniquement les cosmétiques
revoke insert, update on public.profiles from anon, authenticated;
grant update (display_name, active_skin) on public.profiles to authenticated;
drop policy if exists "profiles_insert_own" on public.profiles; -- le trigger handle_new_user crée la ligne

-- 2) Reset quotidien côté serveur (date UTC ou fuseau fixé)
create or replace function public.claim_daily_reset()
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  update public.profiles
     set coins = 2026, last_daily_reset = (timezone('utc', now()))::date
   where id = auth.uid() and last_daily_reset < (timezone('utc', now()))::date
   returning * into p;
  if p.id is null then select * into p from public.profiles where id = auth.uid(); end if;
  return p;
end $$;
revoke all on function public.claim_daily_reset() from public, anon;
grant execute on function public.claim_daily_reset() to authenticated;
```

- `authStore.ts` : dans `refreshProfile`, remplacer le `update` des `coins` par `supabase.rpc('claim_daily_reset')`, et supprimer l'`upsert` de `signUp` (voir risque 4).
- Toute dépense/gain de GAG$ à valeur « serveur » devra passer par RPC ou Edge Function (déjà prévu en v2 dans `docs/SECURITY.md`) ; ajouter aussi un plafond (`check (coins <= 1000000)`).

### 2. (Moyen aujourd'hui, élevé dès que les salons sont branchés) `rooms` / `room_members` — `001_init.sql`

Non utilisé par le front pour l'instant (aucun appel dans `src/`), mais les policies sont déjà actives :

- `room_members_insert_self` / `room_members_update_self` : l'utilisateur choisit et modifie librement ses `chips` (et `is_online`) ; l'`update` n'a pas de `with check` explicite (Postgres réutilise `using`, donc OK pour `user_id`, mais rien ne limite `chips`).
- `rooms_select_authenticated` et `room_members_select` en `using (true)` : n'importe quel connecté énumère tous les salons, leurs codes (4 à 8 caractères, faciles à deviner) et tous les membres/soldes.
- On peut s'insérer dans un salon `closed`/`playing`, et il n'existe aucune policy `update`/`delete` pour `rooms` (l'hôte ne peut pas le fermer) ni `delete` pour `room_members` (impossible de quitter).
- Les policies sont créées sans `drop policy if exists` : rejouer la migration échoue (les tables, elles, utilisent `if not exists`).

**Correctifs (migration `003_rooms_hardening.sql`, avant d'utiliser les salons)**

- Fonction `security definer` `is_room_member(room_id)` et policy `select` : `using (public.is_room_member(room_id))` (éviter la récursion RLS en n'interrogeant pas `room_members` directement dans sa propre policy).
- Rejoindre un salon via RPC `join_room(code)` qui vérifie `status = 'open'` et impose `chips = 500` ; `revoke update (chips)` pour `authenticated`, mise à jour des jetons uniquement côté serveur.
- Ajouter policies `rooms_update_host` (`auth.uid() = host_id`) et `room_members_delete_self`.
- Ajouter `to authenticated` aux policies `profiles_*` et préfixer par `drop policy if exists`.

### 3. (Moyen) `partyStore` — modèle de confiance local sans garde-fous

Le mode local est assumé « truquable » (`docs/SECURITY.md`), mais des défauts plus graves que du simple triche à la main existent :

- **Montants négatifs acceptés** (`partyStore.ts`) : `spendCoins(id, -500)` passe (`p.coins < -500` est faux) et **crédite** le joueur ; idem `placeSideBet` (stake négatif), `buySkin` (prix négatif, le test `price > 0` est contourné), `buySipPack`, et `giftSip` avec `sips` négatif (augmente `sipBank`, diminue `totalSips`). Aucune vérification `Number.isFinite` / entier.
- **Persistance non validée** : `merge` fait `...persisted` puis `migratePlayer` ne contrôle ni types ni bornes. Un `localStorage['gag-party-v2']` modifié peut injecter `NaN`, des soldes énormes, des `stake`/`payout` arbitraires dans `activeBets`, des `ownedSkins` inexistants, des noms très longs, ou `ageVerified: true` (l'age gate est un simple booléen local — acceptable en MVP, mais à ne pas présenter comme un contrôle).
- `uid()` utilise `Math.random()` : collisions possibles ; préférer `crypto.randomUUID()`.
- **Aucun lien avec le profil Supabase** : `players[].coins` (local) et `profile.coins` (serveur) sont deux sources de vérité distinctes. Tant que ça reste le cas, ne jamais synchroniser les valeurs du `partyStore` vers Supabase ni les traiter comme autoritaires.

**Correctifs (corrections d'une ligne, sans réécriture)**

```ts
// spendCoins
if (!Number.isInteger(amount) || amount <= 0) return false
// buySkin (début)
if (!Number.isInteger(price) || price < 0) return false
// giftSip / buySipPack
if (!Number.isInteger(sips) || sips <= 0) return false
// placeSideBet
if (!Number.isInteger(stake) || stake <= 0 || !Number.isFinite(payout) || payout <= 0) return false
```

- Dans `migratePlayer`, borner/sanitiser : `Number.isFinite`, `Math.max(0, Math.min(MAX, …))`, `name.slice(0, 16)`, filtrer `ownedSkins` sur le catalogue connu, valider `color` avec `/^#[0-9a-f]{6}$/i` (la couleur finit probablement dans un `style`).
- Valider `activeBets` rehydratées (stake/payout dans les bornes du catalogue de side bets).
- Ajouter un commentaire d'en-tête dans `partyStore.ts` : « état non fiable, ne jamais l'envoyer comme vérité au backend ».

### 4. (Moyen) Flux d'inscription fragile — `authStore.signUp` + `handle_new_user` + `AuthPanel.tsx`

- `signUp` fait un `upsert` sur `profiles` juste après `auth.signUp`. Si la confirmation e-mail est activée (recommandée, cf. checklist), `data.session` est `null` : l'upsert part avec le rôle `anon`, RLS le rejette et **l'erreur est ignorée**. Sinon, il écrase la ligne déjà créée par le trigger avec des `coins` choisis par le client (voir risque 1).
- Le pseudo n'est jamais transmis dans `options.data.display_name`, alors que le trigger le lit dans `raw_user_meta_data` : le pseudo choisi est perdu et remplacé par la partie locale de l'e-mail.
- `set({ session: data.session, user: data.user })` avec `session = null` laisse un `user` sans session (état incohérent) ; avec un e-mail déjà inscrit, Supabase renvoie un faux `user` (anti-énumération) que le code traite comme valide. `AuthPanel` n'affiche aucun message « vérifie ton e-mail ».
- `handle_new_user` : `check (char_length(display_name) between 1 and 32)` peut faire **échouer l'inscription** (« Database error saving new user ») si la partie locale de l'e-mail dépasse 32 caractères, ou si `display_name` vaut `''`/dépasse 32 via un appel direct à l'API Auth (métadonnées contrôlées par l'utilisateur).
- La fonction est `security definer` avec `search_path = public` : préférer `search_path = ''` et des noms qualifiés.
- `AuthPanel` / `authStore` affichent `error.message` brut (messages Supabase non traduits, informations sur l'état du compte) ; pas de `trim()` sur le pseudo ; `minLength={8}` n'est qu'une validation client.

**Correctifs**

- `authStore.ts` : supprimer l'`upsert` ; appeler `supabase.auth.signUp({ email, password, options: { data: { display_name: displayName.trim().slice(0, 24) } } })` ; si `!data.session`, renvoyer un état « confirmation e-mail requise » sans `set({ user })`.
- `001`/`002` : dans le trigger, utiliser `left(nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1))), ''), 32)` avec repli sur `'joueur'`, et `set search_path = ''` (avec `public.profiles`).
- `AuthPanel.tsx` : afficher un message générique (« Identifiants invalides ») au lieu de `error.message`, afficher la notice de confirmation e-mail, vider `password` après soumission.
- Dashboard Supabase : politique de mot de passe (≥ 8, mots de passe divulgués refusés), rate-limit Auth, CAPTCHA (hCaptcha/Turnstile) sur l'inscription.
- Mineur : `hydrate()` enregistre un `onAuthStateChange` sans jamais se désabonner (fuite si appelé deux fois, cas HMR) ; ne pas appeler Supabase de façon synchrone dans le callback (utiliser `setTimeout(…, 0)`).

### 5. (Moyen) Configuration de la clé, sessions et en-têtes — `supabase.ts`, `.env.example`, `index.html`, `deploy.yml`

- Rien n'empêche de coller une clé `service_role` dans `VITE_SUPABASE_ANON_KEY` : Vite l'inclurait en clair dans le bundle public (GitHub Pages) et contournerait toute la RLS. `.env.example` ne l'avertit pas.
- Session persistée dans `localStorage` avec `detectSessionInUrl: true` en flux implicite : jetons exposés au moindre XSS, et lisibles dans l'URL au retour d'un lien e-mail.
- Aucune CSP : `index.html` n'en contient pas, et `docs/SECURITY.md` parle de « headers CSP sur Vercel » alors que le déploiement réel est **GitHub Pages** (pas d'en-têtes personnalisables).
- `docs/SECURITY.md` coche des risques comme « à faire » (RLS testée, `npm audit`) : pas de tests RLS dans le dépôt.

**Correctifs**

- `supabase.ts` : garde-fou à une ligne de logique — décoder la charge utile du JWT et refuser `service_role` :

  ```ts
  const role = anon ? JSON.parse(atob(anon.split('.')[1] ?? '')).role : null
  if (role === 'service_role') throw new Error('Clé service_role interdite côté front')
  ```

  (entourer d'un `try/catch` pour les nouvelles clés `sb_publishable_…`, qui ne sont pas des JWT ; refuser aussi les clés commençant par `sb_secret_`). Ajouter `flowType: 'pkce'` aux options `auth`.
- `.env.example` : ajouter en commentaire « Clé **anon/publishable uniquement**. Jamais `service_role` / `sb_secret_…` : tout `VITE_*` est publié dans le bundle ».
- `index.html` : ajouter une balise `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; form-action 'self'">` (à ajuster selon Vite), et corriger `docs/SECURITY.md` (GitHub Pages, pas Vercel).
- Écrire un test RLS (pgTAP ou script `supabase test db`) : A ne peut ni lire ni modifier B, ni modifier `coins`/`chips`.
- `deploy.yml` : épingler les actions par SHA et lancer `npm audit --omit=dev` (étape non bloquante au départ).

## Ordre de traitement recommandé

1. Migration `002` (risque 1) + suppression de l'`upsert` et du `update(coins)` côté client (risque 4).
2. Gardes d'une ligne dans `partyStore.ts` + sanitisation de `migratePlayer` (risque 3).
3. Garde-fou `service_role`, `flowType: 'pkce'`, avertissement `.env.example` (risque 5).
4. Migration `003` pour les salons **avant** de brancher le multi-joueur en ligne (risque 2).
5. CSP, rate-limit/CAPTCHA, tests RLS.
