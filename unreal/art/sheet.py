"""Contact sheet of rendered views: uv run --with pillow python unreal/art/sheet.py <folder> [out.jpg] [--cols 2] [--width 960] [names...]
With --pair <other folder> each view is shown beside the same-named view of the other folder (before | after)."""
import os, sys
from PIL import Image, ImageDraw


def main():
    args = sys.argv[1:]
    cols, width, pair = 2, 960, None
    for flag in ('--cols', '--width', '--pair'):
        if flag in args:
            i = args.index(flag); v = args[i + 1]; del args[i:i + 2]
            if flag == '--cols': cols = int(v)
            elif flag == '--width': width = int(v)
            else: pair = v
    folder = args[0]
    out = args[1] if len(args) > 1 and args[1].lower().endswith('.jpg') else os.path.join(folder, '_sheet.jpg')
    wanted = [a for a in args[1:] if not a.lower().endswith('.jpg')]
    names = sorted(f for f in os.listdir(folder) if f.lower().endswith('.png') and not f.startswith('_'))
    if wanted:
        names = [n for n in names if any(w in n for w in wanted)]
    tiles = []
    for n in names:
        row = [(os.path.join(pair, n), os.path.basename(os.path.normpath(pair)))] if pair and os.path.exists(os.path.join(pair, n)) else []
        row.append((os.path.join(folder, n), n[:-4] if not pair else 'Unreal'))
        for path, label in row:
            im = Image.open(path).convert('RGB')
            im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
            d = ImageDraw.Draw(im)
            d.rectangle([0, 0, 9 * len(label) + 14, 22], fill=(0, 0, 0))
            d.text((7, 5), label, fill=(255, 255, 255))
            tiles.append(im)
    if pair:
        cols = 2
    rows = (len(tiles) + cols - 1) // cols
    h = max(t.height for t in tiles)
    sheet = Image.new('RGB', (cols * width, rows * h), (0, 0, 0))
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % cols) * width, (i // cols) * h))
    sheet.save(out, quality=88)
    print(out, sheet.size)


if __name__ == '__main__':
    main()
