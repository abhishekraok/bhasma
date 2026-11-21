"""Writes level 1's scene.json for the game (Content/Bhasma/art/l1/scene.json): the generated meshes, and the scanned
trees, shrubs, rocks, pots and grass at the web game's places.
   uv run --with numpy python unreal/art/make_scene.py
Needs build_l1.py (instances.json), unreal/art.ps1 build_art and build_art_l1 (catalog.json, gen.json) and the height grid."""
import json, math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'gen'))
ART = os.path.normpath(os.path.join(HERE, '..', 'Bhasma', 'Content', 'Bhasma', 'art'))
EXPORT = os.path.normpath(os.path.join(HERE, '..', 'export', 'l1'))
rng = np.random.default_rng(1119)

catalog = json.load(open(os.path.join(ART, 'catalog.json'), encoding='utf8'))
gen = json.load(open(os.path.join(ART, 'l1', 'gen.json'), encoding='utf8'))
inst = json.load(open(os.path.join(GEN, 'l1', 'instances.json'), encoding='utf8'))
head = json.load(open(os.path.join(GEN, 'm1-grid.json')))
grid = np.fromfile(os.path.join(GEN, 'm1-grid.bin'), '<f4').reshape(head['nz'], head['nx'], 3)


def field(x, z, k):
    """Bilinear sample of the height grid: k = 0 height (with steps), 1 terrain, 2 walk distance."""
    fx = np.clip((np.asarray(x) - head['x0']) / head['step'], 0, head['nx'] - 1.001)
    fz = np.clip((np.asarray(z) - head['z0']) / head['step'], 0, head['nz'] - 1.001)
    i, j = np.floor(fx).astype(int), np.floor(fz).astype(int)
    u, v = fx - i, fz - j
    g = grid[..., k]
    return (g[j, i] * (1 - u) + g[j, i + 1] * u) * (1 - v) + (g[j + 1, i] * (1 - u) + g[j + 1, i + 1] * u) * v


def model(aid, part=None):
    """Meshes of a scanned model, each with its size in metres (x, y, height)."""
    out = []
    for m in catalog['models'][aid]:
        if part and part not in m['mesh']:
            continue
        b = m['boundsCm']
        out.append({'mesh': m['mesh'], 'size': [(b[1][i] - b[0][i]) / 100 for i in range(3)]})
    assert out, f'no mesh {aid} {part}'
    return out


groups = {}


def put(mesh, x, y, z, yaw=0.0, scale=1.0, pitch=0.0, roll=0.0, hism=False, shadow=True):
    g = groups.setdefault(mesh, {'mesh': mesh, 'at': [], 'hism': hism, 'props': {} if shadow else {'CastShadow': False}})
    s = scale if isinstance(scale, (list, tuple)) else (scale, scale, scale)
    g['at'] += [round(float(x), 3), round(float(y), 3), round(float(z), 3), round(float(yaw), 1), round(float(pitch), 1), round(float(roll), 1), round(float(s[0]), 3), round(float(s[1]), 3), round(float(s[2]), 3)]


# ---- the generated meshes, where the generators put them
for name, m in gen['meshes'].items():
    put(m['mesh'], 0, 0, 0)

# ---- trees: a tall scanned tree for each of the web game's, sized to its height
TALL = model('jacaranda_tree') + model('island_tree_01') + model('tree_small_02')
PICK = [0, 0, 0, 0, 1, 1, 2, 2]
for t in inst['trees']:
    a = TALL[PICK[int(rng.integers(len(PICK)))]]
    h = t['top'] - t['pos'][1]
    s = h / a['size'][2] * (0.95 + 0.25 * rng.random())
    put(a['mesh'], t['pos'][0], t['pos'][1] + 0.25, t['pos'][2], rng.random() * 360, s, (rng.random() - 0.5) * 6, (rng.random() - 0.5) * 6)
# banyans: one great crown over the trunks that build_l1.py made
JAC = model('jacaranda_tree')[0]
for b in inst['banyans']:
    h = b['top'] - b['pos'][1]
    put(JAC['mesh'], b['pos'][0], b['pos'][1] + 0.3, b['pos'][2], rng.random() * 360, max(h / JAC['size'][2], 13.5 * b['s'] / JAC['size'][0]) * 1.05)

# ---- undergrowth: shrubs and ferns for the web game's leaf blobs
SHRUB = model('shrub_02') + model('searsia_lucida') + model('fern_02') + model('anthurium_botany_01') + model('calathea_orbifolia_01') + model('island_tree_03')
for s in inst['shrubs']:
    a = SHRUB[int(rng.integers(len(SHRUB)))]
    x, z = s['pos'][0], s['pos'][2]
    sc = min(2.2, (2.4 * s['r']) / max(a['size'][0], a['size'][1]) * (0.8 + 0.5 * rng.random()))   # a scan blown up further shows
    put(a['mesh'], x, float(field(x, z, 1)) - 0.03, z, rng.random() * 360, sc)

# ---- rocks, sunk a little into the ground
ROCK = model('rock_moss_set_01') + model('rock_moss_set_02') + model('boulder_01') + model('namaqualand_boulder_02') + model('namaqualand_boulder_04')
for r in inst['rocks']:
    a = ROCK[int(rng.integers(len(ROCK)))]
    x, z = r['pos'][0], r['pos'][2]
    sc = 2.2 * r['r'] / max(a['size'][0], a['size'][1])
    put(a['mesh'], x, float(field(x, z, 0)) + 0.02, z, rng.random() * 360, sc)

# ---- the clay pots of the burning ground
POT = model('planter_pot_clay') + model('antique_ceramic_vase_01') + model('ceramic_pot')
for p in inst['pots']:
    a = POT[int(rng.integers(len(POT)))]
    x, z = p['pos'][0], p['pos'][2]
    put(a['mesh'], x, float(field(x, z, 1)) - 0.01, z, rng.random() * 360, 2.0 * p['r'] / max(a['size'][0], a['size'][1]), (rng.random() - 0.5) * 16, (rng.random() - 0.5) * 16)

# ---- grass: the web game's rule (thick and tall off the path, thin and short on it, none on ash or sand)
GRASS = [g for g in model('grass_medium_01') + model('grass_medium_02') if max(g['size'][0], g['size'][1]) < 0.4]   # single tufts only: the sets also hold whole patches
N = 90000
gx = -42 + rng.random(N) * 80; gz = -46.5 + rng.random(N) * 76
sd = field(gx, gz, 2); ty = field(gx, gz, 1)
patch = (np.sin(gx * 0.31 + 1.7) * np.cos(gz * 0.27 - 0.6) + np.sin(gx * 0.11 - gz * 0.13)) * 0.25 + 0.5
u = rng.random(N); u2 = rng.random(N)
beach = (ty < 0.12) & (gx < -12)
inside = sd < 0
keep_in = inside & ~((np.hypot(gx, gz) < 8.6) & (u2 < 0.93)) & ~((sd < -2.1) & (u2 < 0.86)) & (u < 0.34 + patch * 0.5)
keep_out = ~inside & (sd < 15) & (u < 0.45 + patch * 0.9)
keep = (keep_in | keep_out) & ~beach & (gz > -46.3)
size = np.where(inside, 0.2 + rng.random(N) * 0.2, 0.42 + rng.random(N) * 0.5 + np.minimum(np.maximum(sd, 0), 6) * 0.03)
size = size * np.where(inside, 1.0, 0.45 + 0.55 * np.clip(sd / 3.0, 0, 1))   # low beside the path, so it does not fill the camera; full height three metres out
count = 0
for i in np.nonzero(keep)[0]:
    a = GRASS[int(rng.integers(len(GRASS)))]
    sc = min(3.2, max(1.2, size[i] * 0.7 / max(a['size'][2], 0.08)))   # scanned lawn grass: stretched more than this, the blades read as planks
    put(a['mesh'], gx[i], ty[i] - 0.02, gz[i], rng.random() * 360, (sc * (0.9 + 0.5 * rng.random()), sc * (0.9 + 0.5 * rng.random()), sc), hism=True, shadow=False)
    count += 1

# ---- water: the film on the tank's floor that mirrors the fight, and the sea west of the burning ground
level = json.load(open(os.path.join(EXPORT, 'level.json'), encoding='utf8'))
components = []
w = level.get('water')
if w and 'r' in w:
    components.append({'name': 'tankWater', 'class': '/Script/Engine.StaticMeshComponent', 'pos': [w['pos'][0], w['pos'][1] - 0.01, w['pos'][2]], 'scale': [w['r'] * 2, w['r'] * 2, 0.02],
                       'props': {'StaticMesh': '/Engine/BasicShapes/Cylinder.Cylinder', 'OverrideMaterials': '("%s")' % gen['extra']['waterTank'], 'CastShadow': False}})
s = level.get('sea')
if s and 'w' in s:
    components.append({'name': 'sea', 'class': '/Script/Engine.StaticMeshComponent', 'pos': s['pos'], 'scale': [s['w'], s['d'], 1],
                       'props': {'StaticMesh': '/Engine/BasicShapes/Plane.Plane', 'OverrideMaterials': '("%s")' % gen['extra']['waterSea'], 'CastShadow': False}})

parts = json.load(open(os.path.join(EXPORT, 'parts.json'), encoding='utf8'))
scene = {
    'note': 'generated by unreal/art/make_scene.py',
    'hideParts': [p['name'] for p in parts if p['kind'] != 'backdrop'],
    'components': components,
    'meshes': list(groups.values()),
}
out = os.path.join(ART, 'l1', 'scene.json')
with open(out, 'w', encoding='utf8') as f:
    json.dump(scene, f, separators=(',', ':'))
total = sum(len(g['at']) // 9 for g in groups.values())
print('scene: %d mesh kinds, %d instances (%d grass) -> %s, %.1f MB' % (len(groups), total, count, out, os.path.getsize(out) / 1e6))
