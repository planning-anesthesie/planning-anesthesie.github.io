# Tests

Trois vérifications, à lancer avant chaque mise en ligne selon ce qui a changé.

## Préparation (une fois)

```
cd tests
npm install                # Playwright et acorn
npx playwright install chromium
pip install pillow         # pour comparer.py
```

## 1. Captures d'écran (toute modification de l'appli)

L'appli tourne dans un vrai navigateur avec une **fausse base Supabase** (`simulateur.js`) :
aucune donnée réelle n'est lue ni écrite. 16 écrans × 4 rôles (administrateur, médecin,
secrétariat, chef de service), sans erreur JavaScript.

```
python3 outils/build.py
node tests/captures.js /tmp/apres
```

Pour vérifier qu'une modification ne change **que** ce qui est voulu : faire une série de captures
avant la modification et une après, puis

```
python3 tests/comparer.py /tmp/avant /tmp/apres
```

## 2. Même programme (réorganisation du code sans changement de fonctionnement)

```
node tests/meme-programme.js ancien/index.html index.html
```

Vérifie que le JavaScript des deux versions a exactement le même arbre syntaxique : seuls la mise
en forme et les commentaires diffèrent.

## 3. Base vierge (toute modification SQL)

Sur un PostgreSQL 16 local :

```
PGURL=postgres://postgres@localhost:5432 sh tests/base-vierge.sh
```

Recrée une base de test, simule les éléments propres à Supabase (`supabase-simule.sql`) puis
exécute le schéma initial et toutes les migrations dans l'ordre.

Puis, pour les alertes et rappels de réunion :

```
psql "$PGURL/planning_test" -v ON_ERROR_STOP=1 -f tests/reunions.sql
```
