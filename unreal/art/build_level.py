"""A level rebuilt from the web game's recorded build (unreal/export/l<N>/build.json) for the art pass.
   uv run --with numpy python unreal/art/build_level.py <level>
Writes to unreal/art-src/gen/l<N>/:
   arch_z0..z3.glb   stonework and woodwork by zone: laid blocks, turned pillars, tiled roofs, plastered walls
   palms.glb         every coconut and areca palm and banana plant, as geometry
   bark.glb          banyan trunks and aerial roots, logs, poles
   flags.glb         cloth that the material makes sway
   instances.json    where scanned things go: trees, shrubs, rocks, pots, lamps (make_scene*.py maps them to assets)
Places and sizes are the web game's, so collision still matches what is drawn."""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import glbkit as K
from glbkit import Builder, RNG

LEVEL = int(sys.argv[1]) if len(sys.argv) > 1 else 1
EXPORT = os.path.normpath(os.path.join(HERE, '..', 'export', f'l{LEVEL}'))
OUT = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'gen', f'l{LEVEL}'))
LEVEL_JSON = json.load(open(os.path.join(EXPORT, 'level.json'), encoding='utf8'))
ZONE_Z = LEVEL_JSON['zoneZ']

MAT = {0xa85a3c: 'laterite', 0x7e432e: 'lateriteD', 0x8c8c90: 'granite', 0x6a6a70: 'graniteD', 0x9a4426: 'tile', 0x3b2a1e: 'wood',
       0x5d5f66: 'basalt', 0x44464c: 'basaltD', 0x4a5a44: 'mossRock', 0xb8893a: 'gold', 0x1a1512: 'char', 0x15151a: 'dark', 0x18181c: 'dark',
       0x2e2b27: 'earth', 0x33302c: 'earth', 0x6a4634: 'clay', 0x3a3531: 'iron', 0x4a3f33: 'iron', 0x5a5650: 'steel', 0x77726a: 'steel', 0x8a8478: 'steel',
       0x3a2d24: 'bark', 0x4a3d33: 'palmBark', 0x2e2a20: 'palmBark',
       # level 2: the manor and the fields
       0x5e2a1c: 'oxide', 0x9c9482: 'lime', 0x33241a: 'wood', 0x4a3324: 'wood', 0x241a13: 'woodD', 0x8a7440: 'straw', 0xb08a3e: 'brass',
       0x4b4a40: 'palmBark', 0x6c6e76: 'menhir', 0x55575e: 'menhir', 0x4a3a2c: 'cloth', 0x7e3a22: 'tile', 0x08090c: 'dark'}
WOODISH = ('bark', 'char', 'wood', 'palmBark')
SKIP_COLOURS = {0x6a5a22}   # an areca's crownshaft: the areca is made whole from its stem
STYLE = {
    'laterite': dict(course=0.27, length=0.58, depth=0.32, gap=0.012, cut=0.016, jitter=0.2, wobble=0.008),
    'granite': dict(course=0.45, length=1.15, depth=0.42, gap=0.007, cut=0.011, jitter=0.25, wobble=0.004),
    'basalt': dict(course=0.38, length=0.9, depth=0.4, gap=0.009, cut=0.013, jitter=0.25, wobble=0.006),
}
FAMILY = {'laterite': 'laterite', 'lateriteD': 'laterite', 'granite': 'granite', 'graniteD': 'granite', 'basalt': 'basalt', 'basaltD': 'basalt', 'mossRock': 'basalt'}


def zone_of(z):
    return sum(1 for b in ZONE_Z if z < b)


def roof(B, m, k, tile='tile', under='wood'):
    """A four-sided roof: the unit shape is a square pyramid or frustum (top/bottom ratio k) of base diagonal 2 and height 1,
    centred, corners on the axes' diagonals, scaled by m. Laid with rows of overlapping tiles on a solid body."""
    M = m[:3, :3]; T = m[:3, 3]
    c = 1 / math.sqrt(2)
    base = np.array([[c, -0.5, c], [c, -0.5, -c], [-c, -0.5, -c], [-c, -0.5, c]]) * 2 * c / (2 * c)  # corners at (+-0.707, -0.5, +-0.707)
    top = base * np.array([k, -1, k])
    bw = base @ M.T + T; tw = top @ M.T + T
    # the body, a little inside the tiles
    P, N, UV, I = [], [], [], []
    inward = k > 1   # a funnel (a roof sloping down into a court open to the sky): its face looks up and in
    for i in range(4):
        a, b, c2, d = bw[i], bw[(i + 1) % 4], tw[(i + 1) % 4], tw[i]
        n = np.cross(b - a, d - a); n /= np.linalg.norm(n) + 1e-12
        if (np.dot(n, (a + b) / 2 - T) < 0) != inward: n = -n; a, b, c2, d = b, a, d, c2
        o = len(P); P += [a - n * 0.03, b - n * 0.03, c2 - n * 0.03, d - n * 0.03]; N += [n] * 4; UV += [[0, 0], [1, 0], [1, 1], [0, 1]]; I += [o, o + 1, o + 2, o, o + 2, o + 3]
        # tiles: rows from the eave up
        along = b - a; width = np.linalg.norm(along); t = along / width
        up = (d + c2) / 2 - (a + b) / 2; slope = np.linalg.norm(up); s = up / slope
        topw = np.linalg.norm(c2 - d)
        pitch, tw_, tl = 0.27, 0.235, 0.42
        rows = max(1, int(slope / pitch))
        cs, hs, rs = [], [], []
        for r in range(rows + 1):
            f = min(1.0, r * pitch / slope)
            roww = width + (topw - width) * f
            centre_row = (a + b) / 2 + up * f
            nt = max(1, int(roww / tw_))
            for j in range(nt):
                x = (j + 0.5 + (0.5 if r % 2 else 0)) / nt * roww - roww / 2
                if abs(x) > roww / 2 - tw_ * 0.3: continue
                tilt = 0.14  # each tile lifts over the one below
                sn = s * math.cos(tilt) + n * math.sin(tilt); nn = n * math.cos(tilt) - s * math.sin(tilt)
                cs.append(centre_row + t * x + n * 0.02 + sn * (tl * 0.2)); hs.append([tw_ / 2 - 0.004, 0.011, tl / 2]); rs.append(np.stack([t, nn, sn], 1))
        K.blocks(B, tile, np.array(cs), np.array(hs), np.array(rs), 0.006, None, uv_scale=1.5)
        # ridge between this slope and the next
        if k < 0.99 or True:
            e0, e1 = b, c2
            ln = np.linalg.norm(e1 - e0)
            if ln > 0.3:
                d3 = (e1 - e0) / ln; outv = (e0 + e1) / 2 - (T + np.array([0, (e0[1] + e1[1]) / 2 - T[1], 0])); outv[1] = 0; outv /= np.linalg.norm(outv) + 1e-9
                side = np.cross(d3, outv); side /= np.linalg.norm(side) + 1e-9; upv = np.cross(side, d3)
                nseg = max(1, int(ln / 0.4))
                cs = [e0 + d3 * ln * (q + 0.5) / nseg + upv * 0.03 for q in range(nseg)]
                K.blocks(B, tile, np.array(cs), np.array([[0.07, 0.035, ln / nseg / 2 + 0.02]] * nseg), np.array([np.stack([side, upv, d3], 1)] * nseg), 0.02, None, uv_scale=1.5)
    B.add(under, np.array(P), np.array(N), np.array(UV), np.ones((len(P), 4)) * [0.5, 0, 0.5, 1], np.array(I))


def tube(B, material, pts, radii, segments=10, uv_scale=1.0, moss=0.0):
    """A bent tube through points (n,3) with a radius at each: trunks, roots, palm stems."""
    pts = np.asarray(pts, 'f8'); radii = np.asarray(radii, 'f8'); n = len(pts)
    tang = np.gradient(pts, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True) + 1e-12
    ref = np.array([1.0, 0, 0]) if abs(tang[0][0]) < 0.9 else np.array([0, 0, 1.0])
    P, N, UV = [], [], []
    side = np.cross(tang[0], ref); side /= np.linalg.norm(side)
    dist = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    for i in range(n):
        side = side - tang[i] * np.dot(side, tang[i]); side /= np.linalg.norm(side) + 1e-12
        other = np.cross(tang[i], side)
        for j in range(segments + 1):
            a = j / segments * 2 * math.pi
            d = side * math.cos(a) + other * math.sin(a)
            P.append(pts[i] + d * radii[i]); N.append(d); UV.append([j / segments * 2 * math.pi * max(radii.max(), 0.05), dist[i]])
    I = []
    for i in range(n - 1):
        for j in range(segments):
            a, b, c, d = i * (segments + 1) + j, i * (segments + 1) + j + 1, (i + 1) * (segments + 1) + j, (i + 1) * (segments + 1) + j + 1
            I += [a, c, d, a, d, b]
    P, N = np.array(P), np.array(N)
    I = np.array(I, 'u4').reshape(-1, 3)
    t = I[0]
    if np.dot(np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]), N[t[0]]) < 0: I = I[:, ::-1]
    col = np.ones((len(P), 4)); col[:, 0] = RNG.random(); col[:, 2] = RNG.random(); col[:, 1] = moss
    B.add(material, P, N, (np.array(UV) + RNG.random(2) * 9) * uv_scale, col, I.reshape(-1))


def palm(B, prims):
    """One coconut palm from the web game's pieces: the stem through its four segments, a crown where the fronds were."""
    segs = [q for q in prims if q['key'] == 'bark' and q['type'] == 'CylinderGeometry']
    fronds = [q for q in prims if q['key'] == 'leaf']
    pts, rad = [], []
    for q in segs:
        m, sc = K.decompose(q['m']); h = q['p']['height']; up = m[:3, 1] / np.linalg.norm(m[:3, 1])
        c = m[:3, 3]
        if not pts: pts.append(c - up * h / 2); rad.append(q['p']['radiusBottom'] * 1.25)
        pts.append(c + up * (h / 2 - 0.12)); rad.append(q['p']['radiusTop'] * 1.15)
    pts, rad = np.array(pts), np.array(rad)
    # a smooth stem: resample the polyline with a Catmull-Rom curve, swell at the foot, ring scars
    fine, fr = [], []
    ext = np.vstack([pts[0] * 2 - pts[1], pts, pts[-1] * 2 - pts[-2]])
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        for u in np.linspace(0, 1, 7, endpoint=False):
            fine.append(0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)); fr.append(rad[i] + (rad[i + 1] - rad[i]) * u)
    fine.append(pts[-1]); fr.append(rad[-1])
    fine, fr = np.array(fine), np.array(fr)
    tt = np.linspace(0, 1, len(fine))
    fr = fr * (1 + 0.55 * np.exp(-tt * 14)) * (1 + 0.035 * np.sin(tt * 150))
    tube(B, 'palmBark', fine, fr, 10, uv_scale=1.0)
    crown = fine[-1]
    updir = fine[-1] - fine[-3]; updir /= np.linalg.norm(updir)
    s = fr[-1] / 0.115
    fronds_at(B, crown, updir, s, max(16, len(fronds) * 2), 3.0, 1.3)
    # coconuts under the crown
    for q in range(3 + int(RNG.random() * 4)):
        a = RNG.random() * 6.28; c = crown + np.array([math.sin(a) * 0.2, -0.22 - RNG.random() * 0.12, math.cos(a) * 0.2]) * s
        r = 0.105 * s
        prof = [(0.001, -r)] + [(r * math.sin(t), -r * math.cos(t)) for t in np.linspace(0.3, math.pi - 0.3, 6)] + [(0.001, r)]
        m = np.eye(4); m[:3, 3] = c
        K.lathe(B, 'palmBark', m, prof, 8)


def areca(B, q):
    """A betel-nut palm from its stem: a thin straight ringed stem, a green crownshaft, a small crown of fronds."""
    m, sc = K.decompose(q['m']); h = q['p']['height']; up = m[:3, 1] / np.linalg.norm(m[:3, 1])
    base, top = m[:3, 3] - up * h / 2, m[:3, 3] + up * h / 2
    rb, rt = q['p']['radiusBottom'], q['p']['radiusTop']
    n = 24
    pts = np.array([base + (top - base) * i / (n - 1) for i in range(n)])
    tt = np.linspace(0, 1, n)
    rad = (rb + (rt - rb) * tt) * 1.2 * (1 + 0.3 * np.exp(-tt * 20)) * (1 + 0.05 * np.sin(tt * 260))   # rings every few centimetres
    tube(B, 'palmBark', pts, rad, 8)
    shaft = np.array([top + up * (i / 5) * 0.9 for i in range(6)])
    tube(B, 'palmLeaf', shaft, rt * 1.35 * np.array([1.0, 1.15, 1.2, 1.15, 0.9, 0.5]), 8)   # the smooth green crownshaft
    s = rt / 0.055
    fronds_at(B, top + up * 0.9, up, s * 0.55, 8 + int(RNG.random() * 3), 2.3, 0.8, stiff=1.6)


def banana(B, q):
    """A banana plant from its pseudostem: a fat green stem and a few broad leaves, some torn, the oldest hanging."""
    m, sc = K.decompose(q['m']); h = q['p']['height']; up = m[:3, 1] / np.linalg.norm(m[:3, 1])
    base, top = m[:3, 3] - up * h / 2, m[:3, 3] + up * h / 2
    pts = np.array([base + (top - base) * i / 5 for i in range(6)])
    tube(B, 'palmLeaf', pts, np.linspace(q['p']['radiusBottom'] * 1.3, q['p']['radiusTop'] * 1.1, 6), 10)
    P, N, UV, I = [], [], [], []
    nl = 5 + int(RNG.random() * 3)
    for k in range(nl):
        az = k / nl * 2 * math.pi + RNG.random() * 0.6
        out = np.array([math.sin(az), 0, math.cos(az)])
        elev = 1.1 - k / nl * 1.4 + (RNG.random() - 0.5) * 0.3        # the youngest stands up, the oldest hangs
        d = out * math.cos(elev) + np.array([0, 1.0, 0]) * math.sin(elev)
        ln = 1.6 + RNG.random() * 0.8
        steps = 12
        rib = []; p = top.copy(); dd = d.copy()
        for i in range(steps + 1):
            rib.append(p.copy()); dd = dd + np.array([0, -0.06 - 0.04 * i / steps, 0]); dd /= np.linalg.norm(dd); p = p + dd * ln / steps
        rib = np.array(rib)
        tang = np.gradient(rib, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True)
        side = np.cross(tang, np.array([0, 1.0, 0])); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        nrm = np.cross(side, tang)
        tears = RNG.random(steps + 1) < 0.25
        for i in range(steps + 1):
            u = i / steps
            w = 0.34 * math.sin(math.pi * min(1.0, 0.04 + u * 1.02)) ** 0.6 * (0.2 if u < 0.15 else 1.0)
            droop = np.array([0, -0.08 * w, 0])                             # each half sags from the midrib
            for sgn in (-1, 1):
                ww = w * (0.55 if tears[i] and sgn > 0 else 1.0)
                P += [rib[i], rib[i] + side[i] * sgn * ww + droop]
                N += [nrm[i], nrm[i]]; UV += [[0.5, u], [0.5 + 0.5 * sgn, u]]
        o0 = len(P) - (steps + 1) * 4
        for i in range(steps):
            for sgn_i in (0, 1):
                a = o0 + i * 4 + sgn_i * 2; b = a + 4
                I += [a, a + 1, b + 1, a, b + 1, b]
    col = np.ones((len(P), 4)) * [RNG.random(), 0, RNG.random(), 1]
    B.add('palmLeaf', np.array(P), np.array(N), np.array(UV), col, np.array(I))


def fronds_at(B, crown, updir, s, nf, base_len, len_var, stiff=1.0):
    """A crown of palm fronds: each a drooping rib with leaflets down both sides."""
    P, N, UV, I = [], [], [], []
    for f in range(nf):
        az = f / nf * 2 * math.pi + RNG.random() * 0.5
        elev = (RNG.random() ** 0.7) * 1.25 - 0.25           # young fronds stand, old ones hang
        ln = (base_len + RNG.random() * len_var) * s * (1.0 - 0.25 * max(0, elev))
        out = np.array([math.sin(az), 0, math.cos(az)]); out = out - updir * np.dot(out, updir) * 0.6; out /= np.linalg.norm(out)
        d0 = out * math.cos(elev) + updir * math.sin(elev)
        rib = []; p = crown + updir * 0.1; d = d0.copy()
        steps = 14
        for q in range(steps + 1):
            rib.append(p.copy()); d = d + np.array([0, (-0.085 - 0.02 * q / steps) / stiff, 0]); d /= np.linalg.norm(d); p = p + d * ln / steps
        rib = np.array(rib)
        tube(B, 'palmLeaf', rib, np.linspace(0.028, 0.006, len(rib)) * s, 4, uv_scale=1.0)
        tang = np.gradient(rib, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True)
        sidev = np.cross(tang, np.array([0, 1.0, 0])); sidev /= np.linalg.norm(sidev, axis=1, keepdims=True) + 1e-9
        upv = np.cross(sidev, tang)
        nl = 34
        for q in range(nl):
            u = 0.12 + 0.88 * q / (nl - 1)
            fi = u * steps; i0 = min(steps - 1, int(fi)); w = fi - i0
            base = rib[i0] * (1 - w) + rib[i0 + 1] * w
            tg = tang[i0]; sd = sidev[i0]; uu = upv[i0]
            ll = (0.75 * math.sin(math.pi * (0.08 + 0.92 * u) ** 0.8) + 0.12) * s * (0.85 + 0.3 * RNG.random())
            wd = 0.035 * s
            for sgn in (-1, 1):
                dirv = sd * sgn * 0.82 + tg * 0.45 - np.array([0, 0.35 + 0.25 * RNG.random(), 0]) + uu * 0.1
                dirv /= np.linalg.norm(dirv)
                wv = np.cross(dirv, uu); wv /= np.linalg.norm(wv) + 1e-9
                nrm = np.cross(wv, dirv)
                mid = base + dirv * ll * 0.5 - np.array([0, 0.04 * ll, 0]); tip = base + dirv * ll - np.array([0, 0.16 * ll, 0])
                o = len(P)
                P += [base - wv * wd * 0.5, base + wv * wd * 0.5, mid - wv * wd, mid + wv * wd, tip]
                N += [nrm] * 5; UV += [[0, 0], [1, 0], [0, 0.5], [1, 0.5], [0.5, 1]]
                I += [o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4]
    col = np.ones((len(P), 4)) * [RNG.random(), 0, RNG.random(), 1]
    B.add('palmLeaf', np.array(P), np.array(N), np.array(UV), col, np.array(I))


def quad(B, material, m, w, h, both=True):
    """A flat rectangle (three.js PlaneGeometry, centred, in its xy plane) placed by m; both faces by default."""
    c = np.array([[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]])
    P = c @ m[:3, :3].T + m[:3, 3]
    n = np.cross(P[1] - P[0], P[3] - P[0]); n /= np.linalg.norm(n) + 1e-12
    col = np.ones((4, 4)) * [RNG.random(), 0, RNG.random(), 1]
    B.add(material, P, [n] * 4, [[0, 0], [1, 0], [1, 1], [0, 1]], col, [0, 1, 2, 0, 2, 3])
    if both:
        B.add(material, P - n * 0.002, [-n] * 4, [[0, 0], [1, 0], [1, 1], [0, 1]], col, [0, 2, 1, 0, 3, 2])


def main():
    build = json.load(open(os.path.join(EXPORT, 'build.json'), encoding='utf8'))
    props, prims = build['props'], build['prims']
    by_prop = {}
    for q in prims:
        by_prop.setdefault(q['prop'], []).append(q)
    def top(i):   # the outermost prop a primitive belongs to
        while i >= 0 and props[i]['parent'] >= 0: i = props[i]['parent']
        return i
    zones = [Builder() for _ in range(4)]
    palms, bark = Builder(), Builder()
    inst = {'trees': [], 'banyans': [], 'shrubs': [], 'rocks': [], 'pots': [], 'logs': [], 'brass': [], 'claypots': [], 'lanterns': []}
    counts = {}
    done_palm = set()

    for q in prims:
        t = top(q['prop']); pname = props[t]['name'] if t >= 0 else ''
        m, sc = K.decompose(q['m']); pos = m[:3, 3]
        key, typ, mat = q['key'], q['type'], MAT.get(q['color'])
        B = zones[zone_of(pos[2])]
        counts[(pname or 'loose', key, typ)] = counts.get((pname or 'loose', key, typ), 0) + 1
        if pname == 'palm':
            if t not in done_palm:
                done_palm.add(t); palm(palms, [x for x in prims if top(x['prop']) == t])
            continue
        if pname == 'tree':
            if key == 'bark':
                h = q['p']['height']; up = m[:3, 1] / np.linalg.norm(m[:3, 1])
                base = pos - up * h / 2
                blobs = [x for x in by_prop.get(q['prop'], []) if x['key'] == 'leaf']
                cc = np.array([K.decompose(x['m'])[0][:3, 3] for x in blobs]); rr = np.array([x['p']['radius'] for x in blobs])
                inst['trees'].append({'pos': base.round(3).tolist(), 'trunk': round(h, 3), 's': props[t]['args'][2], 'top': round(float((cc[:, 1] + rr * 0.6).max()), 3),
                                      'crown': round(float(np.hypot(cc[:, 0] - base[0], cc[:, 2] - base[2]).max() + rr.max()), 3), 'lean': [round(float(up[0]), 3), round(float(up[2]), 3)]})
            continue
        if pname == 'banyan':
            if key == 'bark':
                h = q['p']['height']; up = m[:3, 1] / np.linalg.norm(m[:3, 1])
                a, b = pos - up * h / 2, pos + up * h / 2
                r0, r1 = q['p']['radiusBottom'], q['p']['radiusTop']
                n = 9
                pts = np.array([a + (b - a) * i / (n - 1) for i in range(n)])
                wob = (RNG.random((n, 3)) - 0.5) * (0.08 if r0 < 0.1 else 0.22) * r0 / 0.1 * 0.2
                wob[0] = wob[-1] = 0
                rad = np.linspace(r0, r1, n) * (1 + 0.5 * np.exp(-np.linspace(0, 1, n) * 9))   # flare at the ground
                tube(bark, 'bark', pts + wob, rad * (1.15 if r0 > 0.2 else 1.0), 12 if r0 > 0.2 else 6)
            elif not any(bb['prop'] == t for bb in inst['banyans']):
                blobs = [x for x in prims if top(x['prop']) == t and x['key'] == 'leaf']
                cc = np.array([K.decompose(x['m'])[0][:3, 3] for x in blobs]); rr = np.array([x['p']['radius'] for x in blobs])
                a = props[t]['args']
                inst['banyans'].append({'prop': t, 'pos': [a[0], round(float(cc[:, 1].min() - 6.9 * a[2]), 3), a[1]], 's': a[2], 'top': round(float((cc[:, 1] + rr * 0.55).max()), 3),
                                        'blobs': [[round(float(v), 3) for v in c] + [round(float(r), 3)] for c, r in zip(cc, rr)]})
            continue
        if q['color'] in SKIP_COLOURS:
            continue
        if not pname and key == 'bark' and typ == 'CylinderGeometry' and q['color'] == 0x4b4a40:   # an areca's stem: the whole palm from it
            areca(palms, q)
            continue
        if key == 'leaf' and typ == 'CylinderGeometry' and q['color'] == 0x39502c:   # a banana's pseudostem: the whole plant from it
            banana(palms, q)
            continue
        if key == 'leaf':   # undergrowth; the fronds and leaves of arecas and bananas are made with their plants
            if typ == 'IcosahedronGeometry':
                r = q['p']['radius'] * float(sc[0])
                inst['shrubs'].append({'pos': pos.round(3).tolist(), 'r': round(r, 3), 'base': round(float(pos[1] - 0.4 * r), 3)})
            continue
        if pname == 'rock' or (typ == 'IcosahedronGeometry' and key == 'stone' and not pname and q['p'].get('detail', 1) == 0):
            r = q['p']['radius']
            inst['rocks'].append({'pos': pos.round(3).tolist(), 'r': round(r, 3), 'scale': [round(float(v), 3) for v in sc], 'moss': q['color'] == 0x4a5a44,
                                  'base': round(float(pos[1] - 0.2 * r * sc[1]), 3)})
            continue
        if typ == 'SphereGeometry':
            if LEVEL == 1:   # the clay pots of the burning ground
                inst['pots'].append({'pos': (pos - np.array([0, q['p']['radius'] * 0.8, 0])).round(3).tolist(), 'r': q['p']['radius']})
                continue
            typ = 'IcosahedronGeometry'   # a scarecrow's head: an upturned clay pot, turned
        if typ == 'LatheGeometry' and not pname:   # brass and clay pots: scanned ones stand in
            pr = max(p[0] for p in q['p']['points']); ph = max(p[1] for p in q['p']['points'])
            inst['brass' if q['color'] == 0xb08a3e else 'claypots'].append({'pos': pos.round(3).tolist(), 'r': round(pr, 3), 'h': round(ph, 3)})
            continue
        if mat is None:
            mat = {'stone': 'granite', 'bark': 'bark', 'metal': 'iron', 'cloth': 'cloth', 'leaf': 'palmLeaf', 'straw': 'straw'}[key]
        if typ == 'PlaneGeometry':
            quad(B, mat, m, q['p']['width'], q['p']['height'])
            continue
        if typ in ('RingGeometry', 'CircleGeometry'):   # flat, in its own xy plane: the well's rim and the dark water inside it
            r0 = q['p'].get('innerRadius', 0.0); r1 = q['p'].get('outerRadius', q['p'].get('radius', 1.0))
            a = np.linspace(0, 2 * math.pi, 25)
            ring = np.concatenate([np.stack([np.cos(a) * r0, np.sin(a) * r0, 0 * a], 1), np.stack([np.cos(a) * r1, np.sin(a) * r1, 0 * a], 1)])
            P = ring @ m[:3, :3].T + m[:3, 3]
            n = m[:3, 2] / np.linalg.norm(m[:3, 2])
            I = []
            for i in range(24):
                I += [i, 25 + i, 26 + i, i, 26 + i, i + 1]
            col = np.ones((50, 4)) * [RNG.random(), 0, RNG.random(), 1]
            B.add(mat, P, [n] * 50, ring[:, :2] + 5, col, I)
            continue
        if typ == 'BoxGeometry':
            size = sc * np.array([q['p']['width'], q['p']['height'], q['p']['depth']])
            fam = FAMILY.get(mat)
            z = zone_of(pos[2])
            if fam:
                K.masonry(B, mat, m, size, STYLE[fam], moss_at=(1.6 if z >= 2 else 0.7) if size[1] > 0.5 else None)
            elif mat in ('earth', 'oxide', 'woodD'):   # the great flat aprons, the manor's floor and ceiling: one slab each, no joints
                K.blocks(B, mat, pos[None], size[None] / 2, (m[:3, :3] / sc[None])[None], 0.01, None, uv_scale=1.0)
            elif mat == 'lime':    # a lime-washed wall: one plastered face, damp at its foot
                K.blocks(B, mat, pos[None], size[None] / 2, (m[:3, :3] / sc[None])[None], 0.02, np.array([0.7]), uv_scale=0.6)
            else:                  # timber, dark niches, iron: one piece
                K.blocks(B, mat, pos[None], size[None] / 2, (m[:3, :3] / sc[None])[None], 0.02 if mat == 'wood' else 0.006, None)
            continue
        if typ in ('CylinderGeometry', 'ConeGeometry'):
            segs = q['p'].get('radialSegments', 8)
            rt = q['p'].get('radiusTop', 0.0) if typ == 'CylinderGeometry' else 0.0
            rb = q['p'].get('radiusBottom', q['p'].get('radius', 0.0)); h = q['p']['height']
            if q['color'] == 0xb08a3e and typ == 'CylinderGeometry' and abs(rt - 0.2) < 1e-3 and abs(rb - 0.09) < 1e-3:   # a hanging lamp's bowl: a scanned brass lantern
                inst['lanterns'].append({'pos': pos.round(3).tolist()})
                continue
            if q['color'] == 0xb08a3e and typ == 'ConeGeometry' and abs(rb - 0.06) < 1e-3:   # the drop under the bowl: part of the lantern
                continue
            if segs == 4 and mat == 'tile':
                roof(B, m, rt / rb if rb else 0.0)
                continue
            if key == 'bark' and mat in WOODISH and max(rb, rt) < 0.45:     # logs of the pyres, poles, stilts
                up = m[:3, 1] / np.linalg.norm(m[:3, 1])
                if mat == 'char' and h > 0.5:
                    inst['logs'].append({'a': (pos - up * h / 2).round(3).tolist(), 'b': (pos + up * h / 2).round(3).tolist(), 'r': rb})
                tube(bark, mat, np.array([pos - up * h / 2, pos - up * h / 6, pos + up * h / 6, pos + up * h / 2]), np.array([rb, (2 * rb + rt) / 3, (rb + 2 * rt) / 3, rt]) * (1 + (RNG.random(4) - 0.5) * 0.12), 10 if rb > 0.08 else 6)
                continue
            c = min(0.02, rb * 0.15, h * 0.15)
            prof = [(0.001, -h / 2), (max(rb - c, 0.001), -h / 2), (rb, -h / 2 + c), (max(rt, 0.001), h / 2 - (c if rt > c else 0)), (max(rt - c, 0.001), h / 2), (0.001, h / 2)]
            round_ = key == 'metal' or mat == 'gold' or rb < 0.12
            K.lathe(B, mat, m, prof, 20 if round_ else 16, facets=not round_ and segs <= 8, moss=0.0)
            continue
        if typ == 'LatheGeometry':   # the pillars: turned stone, sixteen sides on the shaft
            pts = [(max(p[0], 0.001), p[1]) for p in q['p']['points']]
            K.lathe(B, mat, m, K.smooth_profile(pts, 1), 16, facets=True, moss=0.5 if zone_of(pos[2]) >= 2 else 0.2)
            continue
        if typ == 'IcosahedronGeometry':   # carved lumps: the bull's hump, the serpent hoods
            r = q['p']['radius']
            prof = [(0.001, -r)] + [(r * math.sin(a), -r * math.cos(a)) for a in np.linspace(0.25, math.pi - 0.25, 9)] + [(0.001, r)]
            K.lathe(B, mat, m, prof, 14)
            continue
        print('unhandled', pname, key, typ, q['color'])

    # ---- flags: cloth on the poles, cut into a grid so the material can make it wave; vertex colour is the cloth's colour
    flags = Builder()
    level = json.load(open(os.path.join(EXPORT, 'level.json'), encoding='utf8'))
    for f in level.get('flags') or []:
        px, py, pz = f['pos']; ry, w, h = f['ry'], f['w'], f['h']
        xd = np.array([math.cos(ry), 0, -math.sin(ry)]); nrm = np.array([math.sin(ry), 0, math.cos(ry)]); up = np.array([0, 1.0, 0])
        c = int(f['color'].lstrip('#'), 16) if isinstance(f['color'], str) else int(f['color'])
        srgb = np.array([(c >> 16) & 255, (c >> 8) & 255, c & 255]) / 255.0
        lin = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
        nu, nv = 16, 6
        P, N, UV, I = [], [], [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, v = i / nu, j / nv
                P.append(np.array([px, py, pz]) + xd * (u * w) + up * ((v - 0.5) * h)); N.append(nrm); UV.append([u, v])
        for j in range(nv):
            for i in range(nu):
                a = j * (nu + 1) + i; b = a + 1; cc = a + nu + 1; dd = cc + 1
                I += [a, b, dd, a, dd, cc]
        col = np.ones((len(P), 4)); col[:, :3] = lin
        flags.add('flag', np.array(P), np.array(N), np.array(UV), col, np.array(I))

    # ---- oil lamps: a small clay cup under each flame (the web game draws one for every diya, lit or not)
    dish = [(0.001, -0.055), (0.05, -0.055), (0.07, -0.04), (0.09, -0.008), (0.086, -0.004), (0.07, -0.02), (0.035, -0.03), (0.001, -0.03)]
    for d in level.get('diyas') or []:
        m = np.eye(4); m[:3, 3] = d['pos']
        K.lathe(zones[zone_of(d['pos'][2])], 'clay', m, dish, 10)

    os.makedirs(OUT, exist_ok=True)
    report = {}
    if flags.parts:
        report['flags'] = {'triangles': flags.triangles(), 'materials': flags.write(os.path.join(OUT, 'flags.glb'), 'flags')}
    for i, B in enumerate(zones):
        report['arch_z%d' % i] = {'triangles': B.triangles(), 'materials': B.write(os.path.join(OUT, 'arch_z%d.glb' % i), 'arch_z%d' % i)}
    report['palms'] = {'triangles': palms.triangles(), 'materials': palms.write(os.path.join(OUT, 'palms.glb'), 'palms')}
    report['bark'] = {'triangles': bark.triangles(), 'materials': bark.write(os.path.join(OUT, 'bark.glb'), 'bark')}
    for b in inst['banyans']: b.pop('prop')
    json.dump(inst, open(os.path.join(OUT, 'instances.json'), 'w', encoding='utf8'))
    json.dump(report, open(os.path.join(OUT, 'report.json'), 'w', encoding='utf8'), indent=1)
    for k, v in report.items(): print('%-8s %8d triangles  %s' % (k, v['triangles'], ', '.join(v['materials'])))
    print('instances:', {k: len(v) for k, v in inst.items()})


if __name__ == '__main__':
    main()
