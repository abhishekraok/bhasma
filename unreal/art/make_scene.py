"""Writes level 1's scene.json for the game (Content/Bhasma/art/l1/scene.json): the generated meshes, and the scanned
trees, shrubs, rocks, pots and grass at the web game's places, each resting on the ground under it (scene_kit.py).
   uv run --with numpy python unreal/art/make_scene.py
Needs build_l1.py (instances.json), unreal/art.ps1 build_art and build_art_l1 (catalog.json, gen.json) and the height grid."""
import json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from scene_kit import Scene, GEN

EXPORT = os.path.normpath(os.path.join(HERE, '..', 'export', 'l1'))
S = Scene(1)
rng = S.rng
inst = json.load(open(os.path.join(GEN, 'l1', 'instances.json'), encoding='utf8'))
level = json.load(open(os.path.join(EXPORT, 'level.json'), encoding='utf8'))

# ---- the generated meshes, where the generators put them
for name, m in S.gen['meshes'].items():
    S.put(m['mesh'], 0, 0, 0)

# ---- trees: a tall scanned tree for each of the web game's, sized to its height, standing on its trunk
TALL = S.model('jacaranda_tree') + S.model('island_tree_01') + S.model('tree_small_02')
PICK = [0, 0, 0, 0, 1, 1, 2, 2]
for t in inst['trees']:
    a = TALL[PICK[int(rng.integers(len(PICK)))]]
    h = t['top'] - t['pos'][1]
    s = h / a['size'][2] * (0.95 + 0.25 * rng.random())
    S.ground(a, t['pos'][0], t['pos'][2], rng.random() * 360, s, sink=0.12, trunk=0.35, k=1, pitch=(rng.random() - 0.5) * 4, roll=(rng.random() - 0.5) * 4)
# banyans: one great crown over the trunks that build_l1.py made
JAC = S.model('jacaranda_tree')[0]
for b in inst['banyans']:
    h = b['top'] - b['pos'][1]
    S.ground(JAC, b['pos'][0], b['pos'][2], rng.random() * 360, max(h / JAC['size'][2], 13.5 * b['s'] / JAC['size'][0]) * 1.05, sink=0.3, trunk=0.8, k=1)

# ---- undergrowth: shrubs and ferns for the web game's leaf blobs
SHRUB = S.model('shrub_02') + S.model('searsia_lucida') + S.model('fern_02') + S.model('anthurium_botany_01') + S.model('calathea_orbifolia_01') + S.model('island_tree_03')
for s in inst['shrubs']:
    a = SHRUB[int(rng.integers(len(SHRUB)))]
    sc = min(2.2, (2.4 * s['r']) / max(a['size'][0], a['size'][1]) * (0.8 + 0.5 * rng.random()))   # a scan blown up further shows
    S.ground(a, s['pos'][0], s['pos'][2], rng.random() * 360, sc, sink=0.03 + 0.03 * a['size'][2] * sc, foot=0.45, k=1)

# ---- rocks, a quarter of their height in the ground
ROCK = S.model('rock_moss_set_01') + S.model('rock_moss_set_02') + S.model('boulder_01') + S.model('namaqualand_boulder_02') + S.model('namaqualand_boulder_04')
for r in inst['rocks']:
    a = ROCK[int(rng.integers(len(ROCK)))]
    sc = 2.2 * r['r'] / max(a['size'][0], a['size'][1])
    S.ground(a, r['pos'][0], r['pos'][2], rng.random() * 360, sc, sink=0.22 * a['size'][2] * sc, foot=0.6)

# ---- the clay pots of the burning ground, a little tipped
POT = S.model('planter_pot_clay') + S.model('antique_ceramic_vase_01') + S.model('ceramic_pot')
for p in inst['pots']:
    a = POT[int(rng.integers(len(POT)))]
    S.ground(a, p['pos'][0], p['pos'][2], rng.random() * 360, 2.0 * p['r'] / max(a['size'][0], a['size'][1]), sink=0.02, foot=0.9, k=1,
             pitch=(rng.random() - 0.5) * 6, roll=(rng.random() - 0.5) * 6)

# ---- grass: the web game's rule (thick and tall off the path, thin and short on it, none on ash or sand)
GRASS = [g for g in S.model('grass_medium_01') + S.model('grass_medium_02') if max(g['size'][0], g['size'][1]) < 0.4]   # single tufts only: the sets also hold whole patches
N = 90000
gx = -42 + rng.random(N) * 80; gz = -46.5 + rng.random(N) * 76
sd = S.field(gx, gz, 2); ty = S.field(gx, gz, 1)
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
    S.ground(a, gx[i], gz[i], rng.random() * 360, (sc * (0.9 + 0.5 * rng.random()), sc * (0.9 + 0.5 * rng.random()), sc), sink=0.015, foot=0.5, k=1, hism=True, shadow=False)
    count += 1

# ---- water: the film on the tank's floor that mirrors the fight, and the sea west of the burning ground
components = []
w = level.get('water')
if w and 'r' in w:
    components.append({'name': 'tankWater', 'class': '/Script/Engine.StaticMeshComponent', 'pos': [w['pos'][0], w['pos'][1] - 0.01, w['pos'][2]], 'scale': [w['r'] * 2, w['r'] * 2, 0.02],
                       'props': {'StaticMesh': '/Engine/BasicShapes/Cylinder.Cylinder', 'OverrideMaterials': '("%s")' % S.gen['extra']['waterTank'], 'CastShadow': False}})
s = level.get('sea')
if s and 'w' in s:
    components.append({'name': 'sea', 'class': '/Script/Engine.StaticMeshComponent', 'pos': s['pos'], 'scale': [s['w'], s['d'], 1],
                       'props': {'StaticMesh': '/Engine/BasicShapes/Plane.Plane', 'OverrideMaterials': '("%s")' % S.gen['extra']['waterSea'], 'CastShadow': False}})

# ---- the pickups: a brass pot of soma, a clay pot with the bead; the game hides each once taken
POTS = {'soma': S.model('brass_pot_01')[0], 'bead': S.model('antique_ceramic_vase_01')[0]}
for i, k in enumerate(level['pickups']):
    a = POTS.get(k['kind'], POTS['bead'])
    x, z = k['pos'][0], k['pos'][2]
    px, py, pz = S.ground(a, x, z, 0, 1.25, sink=0.01, foot=0.9)
    S.groups[a['mesh']]['at'] = S.groups[a['mesh']]['at'][:-9]   # a component of its own, not an instance: the game switches it off
    components.append({'name': f'pickup{i}', 'class': '/Script/Engine.StaticMeshComponent', 'pos': [px, py, pz], 'scale': 1.25,
                       'props': {'StaticMesh': a['mesh']}})
S.groups = {m: g for m, g in S.groups.items() if g['at']}

parts = json.load(open(os.path.join(EXPORT, 'parts.json'), encoding='utf8'))
S.write(components, [p['name'] for p in parts if p['kind'] != 'backdrop'])
print('grass tufts:', count)
