#!/usr/bin/env python3
"""Fabrique le site publié à partir des sources.

Usage (depuis la racine du dépôt) :
    python3 outils/build.py

Ce que fait ce script :
  1. lit config.json (adresse du projet Supabase et clé « publishable », faites pour être publiques) ;
  2. assemble src/index.html + src/css/*.css + src/js/*.js en un seul index.html ;
  3. ajoute la politique de sécurité du contenu (CSP) ;
  4. copie internes.html, sw.js, le manifeste, les icônes et la bibliothèque Supabase ;
  5. écrit le tout à la RACINE du dépôt, que GitHub Pages publie tel quel.

Les fichiers de la racine (index.html, internes.html, sw.js, …) sont donc GÉNÉRÉS :
on ne les modifie jamais à la main, on modifie src/ puis on relance ce script.

Assemblage du JavaScript : les fichiers src/js/NN-*.js sont concaténés dans l'ordre de leur
numéro, à l'intérieur d'un seul bloc { … }. Ils partagent donc les mêmes variables, et l'ordre
des fichiers est l'ordre d'exécution. C'est exactement le fonctionnement de l'ancien fichier unique.

Ne jamais mettre la clé service_role (secrète) dans config.json ni nulle part dans ce dépôt.
"""
import base64
import json
import pathlib
import re
import shutil

RACINE = pathlib.Path(__file__).resolve().parent.parent
SRC = RACINE / 'src'

# Repère dans src/js/01-config.js remplacé par la vraie configuration
CFG_VIDE = "const CFG = { url: '', key: '' };"
# Repères du gabarit src/index.html
BALISE_CSS = '<!-- BUILD:CSS : outils/build.py insère ici src/css/*.css -->'
BALISE_JS = "<!-- BUILD:JS : outils/build.py insère ici src/js/*.js (dans l'ordre des numéros) -->"


def lire_config():
    cfg = json.loads((RACINE / 'config.json').read_text(encoding='utf-8'))
    url = cfg['supabase_url'].strip().rstrip('/')
    cle = cfg['supabase_publishable_key'].strip()
    assert re.fullmatch(r'https://[a-z0-9]{20}\.supabase\.co', url), 'supabase_url inattendue'
    # Refus de toute clé qui ne serait pas la clé publique (anon / publishable)
    try:
        role = json.loads(base64.urlsafe_b64decode(cle.split('.')[1] + '==')).get('role')
    except Exception:
        role = 'publishable' if cle.startswith('sb_publishable_') else None
    assert role in ('anon', 'publishable'), "Ce n'est pas la clé publishable : refus (jamais la service_role)"
    return url, cle


def csp_appli(hote):
    return ("default-src 'self'; script-src 'self' 'unsafe-inline'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src https://fonts.gstatic.com; img-src 'self' data: blob:; "
            f"connect-src 'self' https://{hote} wss://{hote} https://data.education.gouv.fr "
            "https://fonts.googleapis.com https://fonts.gstatic.com; "
            "worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'")


def csp_internes(hote):
    return ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; "
            f"connect-src https://{hote}; base-uri 'none'; form-action 'none'")


def entete_securite(html, csp):
    """Insère la CSP et la politique de référent juste après <meta charset>."""
    meta = '<meta charset="utf-8" />'
    assert html.count(meta) == 1, 'balise <meta charset> introuvable'
    return html.replace(meta, meta + f'\n    <meta http-equiv="Content-Security-Policy" content="{csp}" />'
                        '\n    <meta name="referrer" content="no-referrer" />', 1)


def injecter_cfg(js, url, cle):
    assert js.count(CFG_VIDE) == 1, f'repère « {CFG_VIDE} » introuvable'
    return js.replace(CFG_VIDE, f'const CFG = {{ url: {json.dumps(url)}, key: {json.dumps(cle)} }};')


def construire():
    url, cle = lire_config()
    hote = url.split('//')[1]
    genere = '<!-- FICHIER GÉNÉRÉ par outils/build.py à partir de src/ : ne pas modifier à la main. -->\n'

    # --- index.html : gabarit + styles + scripts ---
    gabarit = (SRC / 'index.html').read_text(encoding='utf-8')
    css = '\n'.join(f.read_text(encoding='utf-8') for f in sorted((SRC / 'css').glob('*.css')))
    js = '\n'.join(f.read_text(encoding='utf-8') for f in sorted((SRC / 'js').glob('[0-9][0-9]-*.js')))
    js = injecter_cfg(js, url, cle)
    assert gabarit.count(BALISE_CSS) == 1 and gabarit.count(BALISE_JS) == 1
    page = gabarit.replace(BALISE_CSS, '<style>\n' + css + '</style>')
    # le bloc { } garde toutes les déclarations dans une même portée (voir l'en-tête de ce fichier)
    page = page.replace(BALISE_JS, '<script>\n{\n' + js + '\n}\n</script>')
    page = re.sub(r'<!-- Gabarit[^\n]*-->\n', '', page, count=1)  # commentaire réservé aux sources
    page = entete_securite(page, csp_appli(hote))
    (RACINE / 'index.html').write_text(page.replace('<!doctype html>\n', '<!doctype html>\n' + genere, 1),
                                       encoding='utf-8')

    # --- internes.html : page de consultation des internes (lien secret) ---
    internes = injecter_cfg((SRC / 'internes.html').read_text(encoding='utf-8'), url, cle)
    internes = entete_securite(internes, csp_internes(hote))
    (RACINE / 'internes.html').write_text(internes.replace('<!doctype html>\n', '<!doctype html>\n' + genere, 1),
                                          encoding='utf-8')

    # --- fichiers copiés tels quels ---
    for f in ['sw.js', 'manifest.webmanifest']:
        shutil.copy(SRC / f, RACINE / f)
    for f in (SRC / 'icones').iterdir():
        shutil.copy(f, RACINE / f.name)
    shutil.copy(SRC / 'vendor' / 'supabase.js', RACINE / 'supabase.js')
    (RACINE / '.nojekyll').write_text('')
    print('Site fabriqué à la racine du dépôt. Pensez à changer VERSION dans src/sw.js et APPV '
          'dans src/js/24-lancement.js à chaque mise en ligne.')


if __name__ == '__main__':
    construire()
