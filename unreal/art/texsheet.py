"""Contact sheet of the downloaded surface scans (their colour maps): uv run --with pillow python unreal/art/texsheet.py [out.jpg]"""
import os, sys
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'polyhaven', 'textures'))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(SRC, '_sheet.jpg')
ids = sorted(d for d in os.listdir(SRC) if os.path.isdir(os.path.join(SRC, d)))
cols, cell = 8, 200
rows = (len(ids) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cell, rows * (cell + 14)), (0, 0, 0))
d = ImageDraw.Draw(sheet)
for i, aid in enumerate(ids):
    f = next((x for x in os.listdir(os.path.join(SRC, aid)) if '_diff_' in x), None)
    if not f: continue
    im = Image.open(os.path.join(SRC, aid, f)).convert('RGB')
    im.draft('RGB', (cell * 2, cell * 2))
    im = im.resize((cell, cell), Image.LANCZOS)
    x, y = (i % cols) * cell, (i // cols) * (cell + 14)
    sheet.paste(im, (x, y + 14))
    d.text((x + 2, y + 1), aid[:30], fill=(255, 255, 255))
sheet.save(out, quality=85)
print(out, sheet.size)
