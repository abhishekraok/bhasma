"""The mandala that glows on the ground round a kindled homa: the web game's drawing (tex.js mandalaTexture), as a PNG.
   uv run --with pillow python unreal/art/mandala.py   ->  unreal/art-src/gen/mandala.png (white lines on black)"""
import math, os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'gen', 'mandala.png'))
S, SS = 2048, 2          # final size, supersampling
N = S * SS
K = N / 1024.0           # the web game draws at 1024
img = Image.new('L', (N, N), 0)
d = ImageDraw.Draw(img)
C = N / 2
R = 1024 / 2 - 8


def pt(x, y):
    return (C + x * K, C + y * K)


def ring(r, w):
    d.ellipse([C - r * K, C - r * K, C + r * K, C + r * K], outline=255, width=max(1, round(w * K)))


def curve(p0, c, p1, w, n=14):
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append(pt((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]))
    d.line(pts, fill=255, width=max(1, round(w * K)), joint='curve')


def petals(n, r0, r1, w, rot=0.0, fat=0.55):
    for i in range(n):
        a = rot + i / n * math.pi * 2
        da = math.pi / n * fat * 2
        m = (r0 + r1) * 0.56
        tip = (math.cos(a) * r1, math.sin(a) * r1)
        curve((math.cos(a - da) * r0, math.sin(a - da) * r0), (math.cos(a - da * 0.6) * m, math.sin(a - da * 0.6) * m), tip, w)
        curve(tip, (math.cos(a + da * 0.6) * m, math.sin(a + da * 0.6) * m), (math.cos(a + da) * r0, math.sin(a + da) * r0), w)


def dot(x, y, r):
    d.ellipse([C + (x - r) * K, C + (y - r) * K, C + (x + r) * K, C + (y + r) * K], fill=255)


ring(R, 6); ring(R * 0.955, 2)
for i in range(72):
    a = i / 72 * math.pi * 2
    dot(math.cos(a) * R * 0.977, math.sin(a) * R * 0.977, 3)
petals(24, R * 0.78, R * 0.94, 3)
ring(R * 0.78, 4); ring(R * 0.74, 1.5)
petals(16, R * 0.5, R * 0.73, 3, math.pi / 16)
petals(16, R * 0.5, R * 0.66, 1.5, 0, 0.4)
ring(R * 0.5, 4)
for rot in (0, math.pi / 4):   # interlocked squares (yantra)
    s = R * 0.345
    corners = [(-s, -s), (s, -s), (s, s), (-s, s), (-s, -s)]
    d.line([pt(x * math.cos(rot) - y * math.sin(rot), x * math.sin(rot) + y * math.cos(rot)) for x, y in corners], fill=255, width=round(3 * K), joint='curve')
petals(8, R * 0.12, R * 0.33, 3, math.pi / 8, 0.7)
ring(R * 0.12, 4)
dot(0, 0, R * 0.035)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
img.resize((S, S), Image.LANCZOS).save(OUT)
print(OUT)
