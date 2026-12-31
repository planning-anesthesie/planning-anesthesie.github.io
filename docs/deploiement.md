# Mise en ligne

## L'appli (GitHub Pages)

Prérequis : Python 3. GitHub Pages publie la racine de la branche `main` de ce dépôt.

1. Modifier `src/`.
2. Incrémenter la version : `APPV` dans `src/js/24-lancement.js` (affichée dans Réglages) et
   `VERSION` dans `src/sw.js` (force la mise à jour du cache des appareils).
3. `python3 outils/build.py` : régénère `index.html`, `internes.html`, `sw.js`… à la racine.
4. Vérifier (voir [../tests/README.md](../tests/README.md)).
5. Committer `src/` et les fichiers générés ensemble, pousser sur `main`.
6. Une à deux minutes plus tard, vérifier que https://planning-anesthesie.github.io affiche la
   nouvelle version (Réglages, en bas). Sur ordinateur, actualiser la page (F5).

`config.json` contient l'adresse du projet Supabase et la clé publishable. Pour brancher l'appli
sur un autre projet Supabase, il suffit de changer ces deux valeurs et de relancer le build.

## La base (Supabase)

Voir [base-de-donnees.md](base-de-donnees.md) : un script de migration par évolution, exécuté dans
**SQL Editor**, à faire **avant** de mettre en ligne une version de l'appli qui en dépend.

## La fonction « rappels »

Après toute modification de `supabase/functions/rappels/index.ts` : Supabase › Edge Functions ›
`rappels` › coller le fichier › Deploy (Verify JWT désactivé).

## Ancienne adresse

L'ancienne adresse `madmaxdps.github.io/planning-service` est un autre dépôt qui ne contient
qu'une page de redirection vers l'adresse actuelle. Rien à y faire lors d'une mise en ligne.

## Points d'attention

- Les abonnements aux notifications sont liés à l'adresse du site : si l'adresse change, chaque
  utilisateur doit réactiver les notifications sur chacun de ses appareils.
- Une seule base pour tous : une erreur dans un script SQL touche tout le service. Toujours tester
  sur une base vierge avant (`tests/base-vierge.sh`).
- Si la publication GitHub Pages reste « en file d'attente » (onglet Actions, « pages build and
  deployment ») sans démarrer, un nouveau commit sur main relance une publication.
