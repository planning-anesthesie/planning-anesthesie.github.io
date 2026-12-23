# Planning de service — anesthésie-réanimation

Application web installable (PWA) pour le planning du service d'anesthésie-réanimation :
bloc, consultation, SSPI, gardes, repos de garde, congés, échanges entre collègues, chat d'équipe.

- Adresse : https://planning-anesthesie.github.io
- Hébergement : GitHub Pages (ce dépôt) pour la page, Supabase (UE) pour la base, les comptes,
  le temps réel et les notifications.
- Pas de framework ni de dépendance à installer pour faire tourner l'appli : HTML, CSS et
  JavaScript simples, plus la bibliothèque `supabase-js` livrée dans `src/vendor/`.

## Organisation du dépôt

| Dossier / fichier | Contenu |
| --- | --- |
| `src/` | **Les sources : c'est ici qu'on travaille.** |
| `src/index.html` | Gabarit de la page (structure HTML de tous les écrans et fenêtres). |
| `src/css/NN-*.css` | Styles, assemblés dans l'ordre des numéros. |
| `src/js/NN-*.js` | Code de l'appli, un fichier par fonction (voir [docs/architecture.md](docs/architecture.md)). |
| `src/internes.html` | Page de consultation des internes (lien secret, sans compte). |
| `src/sw.js` | Service worker : fonctionnement hors ligne et notifications. |
| `outils/build.py` | Fabrique le site publié à partir de `src/` et de `config.json`. |
| `config.json` | Adresse du projet Supabase et clé *publishable* (publique par nature). |
| `supabase/` | Base de données : schéma initial, migrations numérotées, fonction « rappels ». |
| `tests/` | Tests de non-régression (navigateur simulé, captures d'écran, base vierge). |
| `docs/` | Documentation technique et règles métier. |
| `index.html`, `internes.html`, `sw.js`, `supabase.js`, icônes, manifeste (à la racine) | **Fichiers générés** par `outils/build.py` et publiés par GitHub Pages. Ne pas les modifier à la main. |

## Modifier l'appli en 4 étapes

1. Modifier les fichiers de `src/` (et, si la base change, ajouter une migration numérotée dans `supabase/migrations/`).
2. Changer le numéro de version : `APPV` dans `src/js/24-lancement.js` et `VERSION` dans `src/sw.js`
   (sans cela, les téléphones gardent l'ancienne version en cache).
3. Fabriquer le site : `python3 outils/build.py` (Python 3, sans dépendance).
4. Vérifier (voir [tests/README.md](tests/README.md)), puis committer `src/` **et** les fichiers générés et pousser sur `main` :
   GitHub Pages publie en une à deux minutes.

Détails : [docs/deploiement.md](docs/deploiement.md).

## Documentation

- [docs/principes-produit.md](docs/principes-produit.md) : **à lire en premier** — logiciel indépendant, paramétrable à la carte.
- [docs/architecture.md](docs/architecture.md) : fonctionnement du code, état de l'appli, carte des fichiers, glossaire des noms courts.
- [docs/base-de-donnees.md](docs/base-de-donnees.md) : tables, droits (RLS), fonctions, migrations, fonction « rappels ».
- [docs/regles-metier.md](docs/regles-metier.md) : règles du planning (heures, gardes, répartition, rôles).
- [docs/deploiement.md](docs/deploiement.md) : mise en ligne de l'appli, de la base et de la fonction.
- [docs/historique-mise-en-place.md](docs/historique-mise-en-place.md) : guide de la mise en service initiale (novembre 2026).

## Sécurité

- Ne jamais mettre la clé `service_role` (secrète) ni le mot de passe de la base dans ce dépôt :
  `outils/build.py` refuse toute clé autre que la clé publique.
- Les droits sont appliqués par la base (règles RLS et fonctions), pas seulement par l'interface.
- Aucune donnée patient dans l'appli, le chat ou les pièces jointes.
