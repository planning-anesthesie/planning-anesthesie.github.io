# Principes produit (à lire avant toute évolution)

Consignes de l'auteur de l'appli pour tous les développeurs, actuels et à venir.

## 1. Un logiciel indépendant, vendable à l'extérieur

L'appli planning est un logiciel à part entière. Elle doit fonctionner **seule**, quel que soit
l'établissement (CHU ou hors CHU) et quel que soit son hébergement (cloud ou serveur de l'établissement).

- Rien de propre à un établissement ou à un service n'est écrit en dur dans le code : noms de
  secteurs, de salles, de gardes, horaires, zone de vacances scolaires, logiciels voisins… sont des
  **réglages**.
- Les liens avec d'autres logiciels (par exemple la suite VigieBloc, un logiciel de gestion des temps
  de l'établissement) sont des **connecteurs optionnels**, activés par l'établissement. L'appli ne
  dépend d'aucun d'eux pour fonctionner.

## 2. Le plus de paramétrage possible, à la carte

La construction et les fonctionnalités doivent être pensées pour permettre **le plus de paramétrage
possible des équipes** : chaque équipe compose son planning à la carte (postes, horaires, besoins,
règles de temps de travail, circuits de validation, rôles, présentations), sans toucher au code.

- Une nouvelle fonctionnalité se conçoit d'abord comme un réglage, avec une valeur par défaut
  raisonnable, plutôt que comme un comportement figé.
- Les réglages restent simples à comprendre et à modifier par l'administrateur, dans l'appli.

## 3. Agréable à utiliser

L'appli doit rester moderne, colorée et agréable, sur téléphone comme sur ordinateur. Le
paramétrage ne doit jamais alourdir l'usage quotidien : les réglages avancés restent dans
Réglages, l'écran courant reste clair.

## 4. Sans perdre ce qui fait l'appli

La souplesse ne doit pas diluer les fonctionnalités propres de l'appli : répartition automatique
équilibrée, respect du temps de travail, circuit de validation mensuel, échanges tracés,
propositions du secrétariat, fermetures validées, notifications, cloisonnement des droits par la base.
