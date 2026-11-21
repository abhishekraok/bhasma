"""Fetches the asset lists of Poly Haven (CC0) into unreal/art-src/catalog/, for choosing assets offline.
   uv run python unreal/art/catalog.py
Nothing here is game data: the chosen assets are named in unreal/art/assets.json and fetched by fetch_assets.py."""
import json, os, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'art-src', 'catalog')
UA = {'User-Agent': 'asset-fetch/1.0'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.loads(r.read().decode('utf8'))


def main():
    os.makedirs(OUT, exist_ok=True)
    for kind in ('textures', 'models', 'hdris'):
        data = get('https://api.polyhaven.com/assets?t=' + kind)
        with open(os.path.join(OUT, 'polyhaven-' + kind + '.json'), 'w', encoding='utf8') as f:
            json.dump(data, f)
        # one line per asset, for grep
        with open(os.path.join(OUT, 'polyhaven-' + kind + '.txt'), 'w', encoding='utf8') as f:
            for k in sorted(data):
                a = data[k]
                f.write('%s | %s | %s | %s\n' % (k, ','.join(a.get('categories', [])), ','.join(a.get('tags', [])), a.get('polycount', '')))
        print(kind, len(data))


if __name__ == '__main__':
    sys.exit(main())
