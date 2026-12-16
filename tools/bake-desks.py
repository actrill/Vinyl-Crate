#!/usr/bin/env python3
"""Download CC0 PBR wood/marble textures from Poly Haven and save small WebP maps for the desk.

Usage: python3 -I tools/bake-desks.py <download-dir> <out-dir>
Writes <out>/<desk>-{diff,nor,rough}.webp (1024 px) and <out>/manifest.json with credits.
"""
import io, json, sys, urllib.request
from PIL import Image

DESKS = {
    'oak': 'oak_veneer_01',
    'walnut': 'american_walnut_veneer',
    'darkwood': 'dark_wood',
    'reclaimed': 'weathered_planks',
    'counter': 'wood_table_worn',
    'marble': 'marble_01',
}
MAPS = {'diff': 'Diffuse', 'nor': 'nor_gl', 'rough': 'Rough'}
UA = {'User-Agent': 'CrateVinylApp-asset-bake/1.0 (+https://github.com/actrill/Vinyl-Crate)'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def main(dl, out):
    manifest = {}
    for desk, pid in DESKS.items():
        files = json.loads(get(f'https://api.polyhaven.com/files/{pid}'))
        info = json.loads(get(f'https://api.polyhaven.com/info/{pid}'))
        for short, key in MAPS.items():
            raw = get(files[key]['1k']['jpg']['url'])
            open(f'{dl}/{pid}_{short}.jpg', 'wb').write(raw)
            im = Image.open(io.BytesIO(raw))
            im = im.convert('L') if short == 'rough' else im.convert('RGB')
            im = im.resize((1024, 1024), Image.LANCZOS)
            im.save(f'{out}/{desk}-{short}.webp', 'WEBP', quality=72 if short == 'diff' else 65, method=6)
        manifest[desk] = {
            'id': pid, 'name': info.get('name', pid), 'authors': sorted(info.get('authors', {}).keys()),
            'source': f'https://polyhaven.com/a/{pid}', 'license': 'CC0 1.0',
            'files': {k: f'{desk}-{k}.webp' for k in MAPS},
            # Real-world width of one texture tile in metres, from Poly Haven's dimensions (mm).
            'tileMetres': round((info.get('dimensions') or [1000])[0] / 1000, 3),
        }
        print(desk, pid, manifest[desk]['authors'], manifest[desk]['tileMetres'])
    json.dump(manifest, open(f'{out}/manifest.json', 'w'), indent=2)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
