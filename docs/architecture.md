# Architecture du code

## Vue d'ensemble

L'appli est une **page unique** (PWA) : tout se passe dans `index.html`, sans rechargement.
Elle parle directement à Supabase depuis le navigateur avec la clé publique ; les droits
sont garantis côté base par les règles RLS et des fonctions SQL (voir [base-de-donnees.md](base-de-donnees.md)).

```
Navigateur (index.html)                     Supabase (UE)
 ├─ src/js/*.js (logique + écrans)   ──►     Auth (comptes, mots de passe)
 ├─ localStorage (cache, préférences)        Postgres : tables + RLS + fonctions RPC
 └─ sw.js (hors ligne, notifications) ◄──     Realtime (mises à jour en direct)
                                              Storage (pièces jointes du chat)
                                              Fonction « rappels » (notifications push)
```

Il n'y a **pas de framework** : chaque écran est une fonction `renderXxx()` qui reconstruit le
HTML d'une zone (`innerHTML`, avec `esc()` pour tout texte venant des données), et les clics sont
gérés par délégation d'événements (`addEventListener('click', …)` sur un conteneur, puis
`e.target.closest('[data-…]')`).

## Assemblage

`outils/build.py` concatène `src/js/01-…` à `24-…` **dans un seul bloc `{ … }`** d'une balise
`<script>`. Les fichiers partagent donc la même portée : une fonction déclarée dans un fichier est
utilisable dans tous les autres. L'ordre des numéros est l'ordre d'exécution des instructions de
premier niveau (déclarations, abonnements aux événements), et `24-lancement.js` démarre l'appli en dernier.

Pour ajouter un fichier : lui donner un numéro à sa place logique (par exemple `16b-…` n'est pas
reconnu ; renuméroter si besoin, le script prend `NN-*.js` dans l'ordre alphabétique).

## Carte des fichiers `src/js/`

| Fichier | Rôle |
| --- | --- |
| 01-config | Configuration Supabase, catalogue des postes par défaut, outils de dates |
| 02-etat | État `S` et préférences `U`, migrations des données (`norm`), enregistrement (`save`) |
| 03-outils | DOM, échappement HTML, fériés, vacances scolaires, besoins du jour |
| 04-regles | Règles métier : cases, heures, couverture, temps hebdomadaire, alertes |
| 05-equipe | Onglet Équipe : grille, alertes, compteurs, saisie d'une case (`setCell`) |
| 06-fermetures | Fermetures de salle / bloc, alertes du chef de service, demandes d'intérim |
| 07-fiche-jour | Fiche du jour, navigation entre périodes |
| 08-salles-reglages | Salles du bloc, éditeurs de Réglages |
| 09-repartition | Répartition automatique bloc / consultation, saisie par période |
| 10-reglages-actions | Actions des Réglages, sauvegarde, export |
| 11-mon-planning | Onglet Mon planning (vues semaine et mois), onglets |
| 12-circuit | Circuit mensuel (répartir, compléter, transmettre, publier) |
| 13-notifications | Abonnement aux notifications, appel de la fonction « rappels » (`fnCall`) |
| 14-saisie | Dates limites de saisie, rappels, suivi |
| 15-selection | Sélection de plusieurs cases |
| 16-echanges | Échanges entre collègues |
| 17-impression | Impression |
| 18-serveur | Démarrage, lecture / écriture Supabase (`pull`, `pushRemote`), comptes, lien des internes, `afterLogin` |
| 19-propositions | Propositions du secrétariat et discussion |
| 20-chat | Chat de l'équipe |
| 21-connexion | Connexion, mot de passe, présence |
| 22-verrouillage | Code de verrouillage de l'appareil |
| 23-reunions | Réunions : alertes, rappels, bandeau de Mon planning, réglages |
| 24-lancement | Lancement, numéro de version, service worker |

Chaque fichier commence par un commentaire qui décrit son contenu et ses fonctions principales.
Les styles (`src/css/`) suivent le même principe ; les fichiers plus loin dans l'ordre surchargent
les précédents (cascade CSS).

## Démarrage

1. `24-lancement.js` appelle `boot()` (21-connexion).
2. Sans configuration Supabase (`CFG` vide) : mode local, données dans `localStorage`, `startApp()`.
3. Sinon : session existante ? non → `showAuth()` (écran de connexion) ; oui → `afterLogin()` (18-serveur) :
   lecture du profil (rôle, ligne liée, préférences), réglage des droits (`canAdmin`, `isSec`,
   `isChief`, `canEdit`), `pull()`, `startApp()`, puis chargement des modules (échanges, chat,
   propositions, alertes…) et abonnements temps réel (`*Live()`).
4. Sans réseau : `offline()` affiche la dernière version en cache, en lecture seule.

## Données en mémoire

- **`S`** : l'état partagé du service, identique pour tous.
  - Configuration (table `service_state`, ligne `id = 1`, colonne JSON `data`) : `docs`, `posts`,
    `rooms`, `closures`, `zone`, `dl`, `sent`, `final`, `req`, `start`, `minH`, `dayH`, `autoRS`.
  - Planning (table `assignments`, une ligne par case) : `S.plan[jour][idIntervenant] = 'idPoste'`
    ou `'idPoste+idPoste'` (journée + garde de nuit, CS½ + autre activité, réunion cumulée…).
  - Notes de case (colonne `assignments.note`, JSON) : `S.notes[jour][idIntervenant][idPoste] = { n, t }`.
- **`U`** : préférences de l'utilisateur (`profiles.prefs`) : `me` (sa ligne), `mode`, `mv`, `wv`,
  `skin`, `colors`, `more`, `done`…
- **Intervenant** (`S.docs[]`) : `{ id, name, pct (quotité), rhythm, tmp (intérim), intern (interne), … }`.
- **Poste** (`S.posts[]`) : voir l'en-tête de `01-config.js`.

### Écriture

- Toute modification passe par `setCell()` (case) ou modifie `S` puis appelle `save()`.
- `save()` écrit le cache local puis, 0,7 s plus tard, `pushRemote()` envoie **les différences**
  avec la dernière lecture (`base`, `baseN`, `baseCfg`) : `upsert` / `delete` sur `assignments`,
  et `service_state` seulement pour l'administrateur.
- La base vérifie chaque écriture (trigger `guard_assignment`) : un membre ne peut écrire que sa
  ligne et jamais les postes répartis automatiquement ; la secrétaire seulement les lignes d'intérim.
- Les actions sensibles passent par des fonctions SQL (`sb.rpc(...)`) : échanges, propositions,
  fermetures, alertes, chat…

### Migrations de l'état JSON

`norm()` (02-etat) complète un état ancien : chaque évolution a un drapeau (`v3` … `vrh`) et ne
s'applique qu'une fois. Exemple : `vrh` ajoute le poste RH aux services existants. Pour ajouter un
poste par défaut : l'ajouter à `DEF_POSTS` **et** écrire une migration de ce type.

## Glossaire des noms courts

Le code utilise des noms courts, constants dans tous les fichiers :

| Nom | Signification |
| --- | --- |
| `k` | un jour, chaîne `'AAAA-MM-JJ'` |
| `d` | identifiant d'un intervenant (`S.docs[].id`) |
| `p`, `pid` | un poste / son identifiant |
| `S`, `U` | état du service / préférences de l'utilisateur |
| `$(id)` | `document.getElementById(id)` |
| `esc(t)` | échappement HTML (obligatoire pour tout texte inséré dans `innerHTML`) |
| `P(id)`, `DOC(id)` | poste / intervenant par identifiant |
| `D(k)`, `addD(k,n)`, `ymd(date)`, `TK` | date de `k`, `k` + n jours, date → `k`, aujourd'hui |
| `get(k,d)`, `ids(v)`, `PS(k,d)` | contenu brut d'une case, liste des postes d'une case, postes (objets) d'une case |
| `isWE(k)`, `isFer(k)` | week-end ou férié / férié |
| `sb` | client Supabase ; `prof` : profil connecté |
| `canAdmin`, `isSec`, `isChief`, `canEdit` | rôle de l'utilisateur |
| `mode`, `cur` | vue de l'onglet Équipe (`'w'` semaine, `'m'` mois) et date affichée |
| `tab` | onglet affiché : `'Me'`, `'Team'`, `'Set'`, `'Chat'` |
| `sync(texte)` | message d'état en haut de l'écran |
| `twoTap(bouton, texte)` | confirmation par second appui |
| `fnCall(action, …)` | appel de la fonction Supabase « rappels » (notifications) |
| `SW`, `CHG`, `ALS`, `chat` | échanges, propositions du secrétariat, alertes du chef, messages du chat |

## Service worker (`src/sw.js`)

- Hors ligne : les fichiers de l'appli sont servis depuis le réseau d'abord, le cache en secours.
  L'API Supabase n'est jamais mise en cache.
- Notifications : réception des messages push, regroupement par catégorie, ouverture de l'appli
  au bon endroit (`#echanges`, `#chat`, `#fermetures`, `#alertes`…).
- `VERSION` doit changer à chaque mise en ligne pour que les appareils prennent la nouvelle version.

## Mise en forme

Le code est mis en forme avec Prettier (réglages dans `.prettierrc.json`) :
`npx prettier --write src` avant de committer garde un style uniforme.
