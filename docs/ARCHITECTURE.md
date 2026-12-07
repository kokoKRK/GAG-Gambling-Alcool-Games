# Architecture GAG v2

## Principe

- **La TV est l’autorité** : elle fait tourner les moteurs de jeu, tient les compteurs de gorgées et affiche la table publique.
- **Les téléphones sont des manettes génériques** : ils affichent une `PhoneView` (titre, cartes privées, infos, boutons) calculée par la TV et renvoient le bouton pressé.
- Une seule appli : `?tv` (ou grand écran) → TV ; `?join=CODE` (QR) ou petit écran tactile → téléphone.

## Dossiers

```
src/
  core/      sips.ts (économie pure, testée) · party.ts (store soirée, côté TV) · supabase.ts · roomCode.ts
  games/     cards.ts · blackjack.ts · roulette.ts · poker.ts  (moteurs purs + tests)
  remote/    protocol.ts · crypto.ts · link.ts · hostStore.ts (TV) · phoneStore.ts (téléphone) · usePhoneViews.ts
  tv/        TvApp · Welcome (18+) · Lobby (QR, joueurs, jeux, réglages) · Recap · SipFeed · games/*Tv.tsx
  phone/     PhoneApp (rejoindre, manette, distribuer ses gorgées)
  ui/        PlayingCard
```

## Flux d’une manche

```
Écran TV (ex. BlackjackTv)
  ├─ calcule une PhoneView par joueur ─► usePhoneViews ─► hostStore ─(chiffré)─► téléphone
  ├─ reçoit les boutons ◄──────────────────────────────── hostStore ◄─(chiffré)─ téléphone
  └─ à la fin : party.applyRound([{ pid, drink, win, reason }])
                    → drunk += drink ; toGive += win
Téléphone avec toGive > 0 : boutons « give:<pid> » gérés par hostStore → party.give()
```

## Transport et sécurité

- Supabase Realtime **Broadcast**, canal `gag-tv-<CODE>` : aucune table, aucune migration, clé publique seulement. Sans Supabase ou avec `?link=local` : `BroadcastChannel` (tests en onglets).
- Chaque téléphone échange une clé **ECDH P-256** avec la TV ; vues et actions sont chiffrées en **AES-GCM**, avec compteur anti-rejeu. Personne d’autre sur le canal ne lit les cartes privées ni ne joue à la place d’un autre.
- Web Crypto exige **https** (ou localhost).

## Persistance

- TV : `localStorage` `gag-party-v2` (âge confirmé, joueurs et compteurs, réglages) et `gag-tv-host-v1` (code du salon, clés, téléphones connus).
- Téléphone : identité par onglet (`sessionStorage`), pseudo et dernier code retenus.

## Supabase

Les tables des anciennes versions (profils, salons, boutique, migrations 001–006) restent en place dans le projet Supabase mais ne sont plus utilisées par l’appli.
