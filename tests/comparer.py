#!/usr/bin/env python3
"""Compare deux séries de captures (tests/captures.js) pixel par pixel.

Usage : python3 tests/comparer.py <dossier-avant> <dossier-apres>
Affiche les écrans qui diffèrent et la zone concernée. Code de sortie 1 s'il y a une différence.
Nécessite Pillow (pip install pillow).
"""
import pathlib
import sys

from PIL import Image, ImageChops

avant, apres = (pathlib.Path(x) for x in sys.argv[1:3])
total = differents = 0
for a in sorted(avant.rglob('*.png')):
    b = apres / a.relative_to(avant)
    total += 1
    if not b.exists():
        print('ABSENTE  ', a.relative_to(avant))
        differents += 1
        continue
    ia, ib = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    if ia.size != ib.size:
        print('TAILLE   ', a.relative_to(avant), ia.size, '→', ib.size)
        differents += 1
        continue
    zone = ImageChops.difference(ia, ib).getbbox()
    if zone:
        print('DIFFÉRENTE', a.relative_to(avant), 'zone', zone)
        differents += 1
print(f'{total - differents} / {total} captures identiques')
sys.exit(1 if differents else 0)
