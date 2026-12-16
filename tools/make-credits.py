#!/usr/bin/env python3
"""Regenerate CREDITS.md from the remote-asset manifests. Usage: python3 -I tools/make-credits.py > CREDITS.md"""
import json, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'remote-assets')
bg = json.load(open(os.path.join(root, 'backgrounds', 'manifest.json')))
desks = json.load(open(os.path.join(root, 'desks', 'manifest.json')))
labels = {'cafe': 'Café', 'bookstore': 'Bookstore', 'warehouse': 'Warehouse', 'livingroom': 'Living room', 'study': 'Study', 'christmas': 'Christmas'}
print('# Credits\n')
print('Large optional assets are not in the APK. They live in `remote-assets/` and the app downloads each one the first time it is used.\n')
print('## Background photos\n')
print('From [Poly Haven](https://polyhaven.com), released under [CC0 1.0](https://polyhaven.com/license) (public domain; attribution not required, given here with thanks). Each is a perspective view taken from the photographed HDRI, then blurred, darkened and colour-graded by `tools/bake-backgrounds.py`.\n')
print('| Scene | Photo | Photographer | License | Source | File |')
print('|---|---|---|---|---|---|')
for scene, items in bg.items():
    for p in items:
        print(f"| {labels.get(scene, scene)} | {p['name']} | {', '.join(p['authors'])} | {p['license']} | {p['source']} | `backgrounds/{p['file']}` |")
print('\n## Desk textures\n')
print('From [Poly Haven](https://polyhaven.com), CC0 1.0. Diffuse, normal and roughness maps at 1024 px, converted to WebP by `tools/bake-desks.py`. White laminate, black lacquer and the neutral matte desk are plain materials.\n')
print('| Desk | Texture | Authors | License | Source |')
print('|---|---|---|---|---|')
for desk, t in desks.items():
    print(f"| {desk} | {t['name']} | {', '.join(t['authors'])} | {t['license']} | {t['source']} |")
print('\n## Turntables and CD players\n')
print('Modelled procedurally in code (`src/features/equipment/models/`) from manufacturers\' published dimensions and product photos. No third-party 3D model files are included.\n')
print('## Fonts\n')
print('Jost and Source Serif 4, via Fontsource, under the SIL Open Font License 1.1.')
