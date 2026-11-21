"""Writes level 2's scene.json for the game (Content/Bhasma/art/l2/scene.json): the generated meshes; scanned trees,
shrubs and rocks resting on the ground under them; rice standing in the flooded fields and grass on the bunds and
slopes; brass pots and hanging lanterns in the manor; water in the fields, the stream's falls and the sea.
   uv run --with numpy python unreal/art/make_scene_l2.py
Needs build_level.py 2 (instances.json), unreal/art.ps1 build_art and build_art_level (catalog.json, gen.json),
and the height grid (simcheck --level 2 --grid -74 62 -192 36 0.25)."""
import json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from scene_kit import Scene, GEN, ART

EXPORT = os.path.normpath(os.path.join(HERE, '..', 'export', 'l2'))
S = Scene(2, seed=1121)
rng = S.rng
inst = json.load(open(os.path.join(GEN, 'l2', 'instances.json'), encoding='utf8'))
level = json.load(open(os.path.join(EXPORT, 'level.json'), encoding='utf8'))
PADDY, WATER = -0.38, level['water']['pos'][1]

for name, m in S.gen['meshes'].items():
    S.put(m['mesh'], 0, 0, 0)

# ---- trees and banyans, standing on their trunks
TALL = S.model('jacaranda_tree') + S.model('island_tree_01') + S.model('tree_small_02')
PICK = [0, 0, 0, 1, 1, 2, 2, 2]
for t in inst['trees']:
    a = TALL[PICK[int(rng.integers(len(PICK)))]]
    s = (t['top'] - t['pos'][1]) / a['size'][2] * (0.95 + 0.25 * rng.random())
    S.ground(a, t['pos'][0], t['pos'][2], rng.random() * 360, s, sink=0.12, trunk=0.35, k=1, pitch=(rng.random() - 0.5) * 4, roll=(rng.random() - 0.5) * 4)
JAC = S.model('jacaranda_tree')[0]
for b in inst['banyans']:
    h = b['top'] - b['pos'][1]
    S.ground(JAC, b['pos'][0], b['pos'][2], rng.random() * 360, max(h / JAC['size'][2], 13.5 * b['s'] / JAC['size'][0]) * 1.05, sink=0.3, trunk=0.8, k=1)

# ---- undergrowth; the tulasi in the court stands on its altar
SHRUB = S.model('shrub_02') + S.model('searsia_lucida') + S.model('fern_02') + S.model('anthurium_botany_01') + S.model('calathea_orbifolia_01') + S.model('island_tree_03')
SMALL = S.model('calathea_orbifolia_01') + S.model('anthurium_botany_01')
for s in inst['shrubs']:
    high = s['base'] > 1.5 and abs(s['pos'][2] + 68) < 1 and abs(s['pos'][0]) < 1      # the tulasi
    a = (SMALL if high else SHRUB)[int(rng.integers(len(SMALL if high else SHRUB)))]
    sc = min(2.2, (2.4 * s['r']) / max(a['size'][0], a['size'][1]) * (0.8 + 0.5 * rng.random()))
    S.ground(a, s['pos'][0], s['pos'][2], rng.random() * 360, sc, sink=0.03 + 0.03 * a['size'][2] * sc, foot=0.45, k='s', floor=s['base'], force=high)

# ---- rocks: on the slopes, rubble on the landings, the stones round the summit's rim
ROCK = S.model('rock_moss_set_01') + S.model('rock_moss_set_02') + S.model('boulder_01') + S.model('namaqualand_boulder_02') + S.model('namaqualand_boulder_04')
for r in inst['rocks']:
    a = ROCK[int(rng.integers(len(ROCK)))]
    foot = 2.2 * r['r'] * max(r['scale'][0], r['scale'][2])
    sc = foot / max(a['size'][0], a['size'][1])
    S.ground(a, r['pos'][0], r['pos'][2], rng.random() * 360, sc, sink=0.22 * a['size'][2] * sc, foot=0.6, k='s', floor=r['base'])

# ---- the manor's pots and lamps: scanned brass and clay where the web game turned simple ones
BRASS = S.model('brass_vase_01') + S.model('brass_pot_01')
for i, p in enumerate(inst['brass']):
    a = BRASS[i % len(BRASS)]
    S.ground(a, p['pos'][0], p['pos'][2], rng.random() * 360, p['h'] / a['size'][2] * 1.1, sink=0.005, foot=0.9, floor=p['pos'][1], force=True)
CLAY = S.model('ceramic_pot') + S.model('planter_pot_clay') + S.model('antique_ceramic_vase_01')
for i, p in enumerate(inst['claypots']):
    a = CLAY[i % len(CLAY)]
    S.ground(a, p['pos'][0], p['pos'][2], rng.random() * 360, max(p['h'] / a['size'][2], 2 * p['r'] / max(a['size'][0], a['size'][1])) * 0.9, sink=0.005, foot=0.9, floor=p['pos'][1], force=True)
LANTERN = S.model('brass_diya_lantern')
for p in inst['lanterns']:
    for a in LANTERN:   # body, chain and hook were made in place relative to each other: one origin for all three
        S.put(a['mesh'], p['pos'][0], p['pos'][1] - 0.2, p['pos'][2], 0, 2.4)

# ---- rice in rows standing in the flooded fields; grass on the bunds, the slopes and the summit
GRASS = [g for g in S.model('grass_medium_01') + S.model('grass_medium_02') if max(g['size'][0], g['size'][1]) < 0.4]
RICE = [g for g in S.model('grass_medium_01') if 'tall' in g['mesh'] or 'mid' in g['mesh']]
count = {'rice': 0, 'grass': 0}


def tuft(pool, x, z, height, k=1, floor=None, sink=0.015):
    a = pool[int(rng.integers(len(pool)))]
    sc = min(3.6, max(1.2, height / max(a['size'][2], 0.08)))
    S.ground(a, x, z, rng.random() * 360, (sc * (0.9 + 0.5 * rng.random()), sc * (0.9 + 0.5 * rng.random()), sc), sink=sink, foot=0.5, k=k, floor=floor, force=floor is not None, hism=True, shadow=False)


for (xa, xb, step, keep) in ((-16, 18, 0.64, 0.88), (-46, -16, 0.85, 0.8)):
    X, Z = np.meshgrid(np.arange(xa, xb, step), np.arange(-40, 13, step * 0.62))
    X = X.ravel() + (rng.random(X.size) - 0.5) * 0.12; Z = Z.ravel() + (rng.random(Z.size) - 0.5) * 0.14
    ok = (rng.random(X.size) < keep) & (S.field(X, Z, 1) <= PADDY + 0.07)
    for x, z in zip(X[ok], Z[ok]):
        tuft(RICE, x, z, 0.62 + rng.random() * 0.2, floor=PADDY - 0.02); count['rice'] += 1
N = 60000
x = -34 + rng.random(N) * 60; z = -44 + rng.random(N) * 60
t = S.field(x, z, 1); sd = S.field(x, z, 2)
ok = (t > WATER + 0.1) & (x < 26) & ~((np.hypot(x, z - 5) < 5.6) & (rng.random(N) < 0.9)) & ~((sd < -0.9) & (rng.random(N) < 0.8))
for xi, zi, sdi in zip(x[ok], z[ok], sd[ok]):
    tuft(GRASS, xi, zi, (0.2 + rng.random() * 0.2) if sdi < 0 else (0.36 + rng.random() * 0.4)); count['grass'] += 1
N = 30000
x = -30 + rng.random(N) * 60; z = -136 + rng.random(N) * 92
t = S.field(x, z, 1); ax = np.abs(x)
patch = (np.sin(x * 0.31 + 1.7) * np.cos(z * 0.27 - 0.6) + np.sin(x * 0.11 - z * 0.13)) * 0.25 + 0.5
ok = ~np.where(z > -86, ax < 12.6, ax < 7.5) & (rng.random(N) < 0.35 + patch * 0.8) & (t >= 0.1)
for xi, zi in zip(x[ok], z[ok]):
    tuft(GRASS, xi, zi, 0.4 + rng.random() * 0.5); count['grass'] += 1
for i in range(6000):   # weeds along the edges of the yard and the landings
    zi = -129 + rng.random() * 79
    if -78 < zi < -58.4:
        continue
    yi = float(S.field(0, zi, 0))
    if zi < -85 and abs(yi - round((yi - 1.5) / 3) * 3 - 1.5) > 0.01:
        continue   # not a landing
    hw = 11 if zi > -58.4 else 7 if zi > -85 else 6.8
    xi = (1 if rng.random() < 0.5 else -1) * (hw - rng.random() * rng.random() * 3.2)
    tuft(GRASS, xi, zi, 0.15 + rng.random() * 0.2, k=0); count['grass'] += 1
A = level['arena']
for i in range(9000):   # in the cracks of the summit, and round it
    ang = rng.random() * 6.283; d = 11.6 + rng.random() * 9
    if d < 15.4 and rng.random() < 0.8:
        continue
    xi, zi = A['x'] + np.sin(ang) * d, A['z'] + np.cos(ang) * d
    if d < 15.2:
        tuft(GRASS, xi, zi, 0.18 + rng.random() * 0.26, floor=A['y']); count['grass'] += 1
    elif float(S.field(xi, zi, 1)) >= 9:
        tuft(GRASS, xi, zi, 0.18 + rng.random() * 0.26); count['grass'] += 1

# ---- water
components = []
def sheet(name, s, mat):
    components.append({'name': name, 'class': '/Script/Engine.StaticMeshComponent', 'pos': s['pos'], 'scale': [s['w'], s['d'], 1],
                       'props': {'StaticMesh': '/Engine/BasicShapes/Plane.Plane', 'OverrideMaterials': '("%s")' % mat, 'CastShadow': False}})
sheet('paddyWater', level['water'], S.gen['extra']['waterPaddy'])
sheet('farFields', level['far'], S.gen['extra']['waterPaddy'])
sheet('sea', level['sea'], S.gen['extra']['waterSea'])
assets = json.load(open(os.path.join(ART, '..', 'assets.json'), encoding='utf8'))
falls = next((p['asset'] for p in assets['levels']['2'] if p['name'] == 'falls'), None)
if falls:   # the stream down beside the stair: the web game's shape, with water on it
    components.append({'name': 'falls', 'class': '/Script/Engine.StaticMeshComponent', 'props': {'StaticMesh': falls, 'OverrideMaterials': '("%s")' % S.gen['extra'].get('waterFalls', S.gen['extra']['waterTank']), 'CastShadow': False}})

# ---- the pickups: a brass pot of soma, a clay pot with the bead; the game hides each once taken
POTS = {'soma': S.model('brass_pot_01')[0], 'bead': S.model('antique_ceramic_vase_01')[0]}
for i, k in enumerate(level['pickups']):
    a = POTS.get(k['kind'], POTS['bead'])
    px, py, pz = S.ground(a, k['pos'][0], k['pos'][2], 0, 1.25, sink=0.01, foot=0.9, k='s', floor=k['pos'][1])
    S.groups[a['mesh']]['at'] = S.groups[a['mesh']]['at'][:-9]
    components.append({'name': f'pickup{i}', 'class': '/Script/Engine.StaticMeshComponent', 'pos': [px, py, pz], 'scale': 1.25, 'props': {'StaticMesh': a['mesh']}})
S.groups = {m: g for m, g in S.groups.items() if g['at']}

parts = json.load(open(os.path.join(EXPORT, 'parts.json'), encoding='utf8'))
S.write(components, [p['name'] for p in parts if p['kind'] != 'backdrop'])
print('rice tufts: %d, grass tufts: %d' % (count['rice'], count['grass']))
