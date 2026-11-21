"""Copies the web export and the fonts into the Unreal project's Content/Bhasma (git-ignored).

    uv run --with fonttools python unreal/scripts/install_data.py

The game reads these as plain files (DirectoriesToAlwaysStageAsUFS in DefaultGame.ini). The fonts are the
web game's own (open licence), shipped by its npm packages as WOFF; Unreal's text renderer wants TTF.
"""
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EXPORT = ROOT / 'unreal/export'
OUT = ROOT / 'unreal/Bhasma/Content/Bhasma'
FONTS = {
    'Eczar-400.ttf': 'eczar/files/eczar-latin-400-normal.woff',
    'Eczar-400-ext.ttf': 'eczar/files/eczar-latin-ext-400-normal.woff',
    'RozhaOne-400.ttf': 'rozha-one/files/rozha-one-latin-400-normal.woff',
    'RozhaOne-400-ext.ttf': 'rozha-one/files/rozha-one-latin-ext-400-normal.woff',
    'NotoSerifKannada-800.ttf': 'noto-serif-kannada/files/noto-serif-kannada-kannada-800-normal.woff',
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = EXPORT / 'manifest.json'
    if not manifest.is_file():
        sys.exit(f'Missing {manifest}: run `npm run export`.')
    levels = json.loads(manifest.read_text(encoding='utf8'))['levels']
    # the tables every level shares, then each level's own data
    for name in ['combat.json', 'sweeps.json', 'text.json', 'anims.json'] + [f'l{n}/level.json' for n in levels]:
        source = EXPORT / name
        if not source.is_file():
            sys.exit(f'Missing {source}: run `npm run export`.')
        (OUT / name).parent.mkdir(exist_ok=True)
        shutil.copyfile(source, OUT / name)
    # art pass: each level's look (lights, fog, colour), tracked in unreal/art; the game reads it beside the generated scene
    for look in sorted((ROOT / 'unreal/art').glob('l*/look.json')):
        target = OUT / 'art' / look.parent.name / 'look.json'
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(look, target)
    stale = OUT / 'level.json'  # where the single level lived before there were two
    if stale.exists():
        stale.unlink()
    (OUT / 'Fonts').mkdir(exist_ok=True)
    from fontTools.ttLib import TTFont
    for target, package_path in FONTS.items():
        source = ROOT / 'node_modules/@fontsource' / package_path
        if not source.is_file():
            sys.exit(f'Missing {source}: run `npm install`.')
        out = OUT / 'Fonts' / target
        if out.exists() and out.stat().st_mtime >= source.stat().st_mtime:
            continue
        font = TTFont(source)
        font.flavor = None  # plain TrueType container instead of WOFF
        font.save(out)
        if out.stat().st_size < 1000:
            sys.exit(f'Font conversion failed: {out}')
    print('Installed data and fonts into', OUT)


if __name__ == '__main__':
    main()
