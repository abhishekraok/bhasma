"""Shared by the scene writers (make_scene.py for level 1, make_scene_l2.py): the level's height grid, the scanned
models with their real footprints, and placement that rests a model on the ground under it.

Why the footprint matters: Poly Haven ships a set (grass tufts, shrubs, rocks) as one file with the pieces laid out
side by side, so a piece's origin can be metres from the piece. Placed by its origin, scaled and turned, a tuft lands
metres off its spot, often on a slope, a step or a wall top, and floats or sinks. Here every piece is placed by the
middle of its own footprint, and its foot goes to the lowest ground under that footprint."""
import json, math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'gen'))
ART = os.path.normpath(os.path.join(HERE, '..', 'Bhasma', 'Content', 'Bhasma', 'art'))


class Scene:
    def __init__(self, level, seed=1119):
        self.level = level
        self.rng = np.random.default_rng(seed)
        self.catalog = json.load(open(os.path.join(ART, 'catalog.json'), encoding='utf8'))
        self.gen = json.load(open(os.path.join(ART, f'l{level}', 'gen.json'), encoding='utf8'))
        tag = 'm1' if level == 1 else f'l{level}'
        self.head = json.load(open(os.path.join(GEN, f'{tag}-grid.json')))
        h = self.head
        self.grid = np.fromfile(os.path.join(GEN, f'{tag}-grid.bin'), '<f4').reshape(h['nz'], h['nx'], 3)
        self.groups = {}
        self.stats = {'placed': 0, 'moved': 0, 'maxMove': 0.0}

    def field(self, x, z, k):
        """Bilinear sample of the height grid: k = 0 height (the walking surface, with steps), 1 terrain, 2 walk distance."""
        h = self.head
        fx = np.clip((np.asarray(x, 'f8') - h['x0']) / h['step'], 0, h['nx'] - 1.001)
        fz = np.clip((np.asarray(z, 'f8') - h['z0']) / h['step'], 0, h['nz'] - 1.001)
        i, j = np.floor(fx).astype(int), np.floor(fz).astype(int)
        u, v = fx - i, fz - j
        g = self.grid[..., k]
        return (g[j, i] * (1 - u) + g[j, i + 1] * u) * (1 - v) + (g[j + 1, i] * (1 - u) + g[j + 1, i + 1] * u) * v

    def model(self, aid, part=None, max_foot=None):
        """Meshes of a scanned model: size in metres (x, y, height), the middle of its footprint (cx, cy) and its lowest
        point (minz), all in the mesh's own space."""
        out = []
        for m in self.catalog['models'][aid]:
            if part and part not in m['mesh']:
                continue
            b = m['boundsCm']
            size = [(b[1][i] - b[0][i]) / 100 for i in range(3)]
            if max_foot and max(size[0], size[1]) > max_foot:
                continue
            out.append({'mesh': m['mesh'], 'size': size, 'cx': (b[0][0] + b[1][0]) / 200, 'cy': (b[0][1] + b[1][1]) / 200, 'minz': b[0][2] / 100})
        assert out, f'no mesh {aid} {part}'
        return out

    def put(self, mesh, x, y, z, yaw=0.0, scale=1.0, pitch=0.0, roll=0.0, hism=False, shadow=True):
        g = self.groups.setdefault(mesh, {'mesh': mesh, 'at': [], 'hism': hism, 'props': {} if shadow else {'CastShadow': False}})
        s = scale if isinstance(scale, (list, tuple)) else (scale, scale, scale)
        g['at'] += [round(float(x), 3), round(float(y), 3), round(float(z), 3), round(float(yaw), 1), round(float(pitch), 1), round(float(roll), 1),
                    round(float(s[0]), 3), round(float(s[1]), 3), round(float(s[2]), 3)]

    def footprint(self, a, x, z, yaw, scale, foot=0.7, trunk=None):
        """Where the origin must go so the footprint's middle is at (x, z), and the lowest ground under the footprint.
        trunk: place by the origin instead (a tree stands on its trunk), sampling a circle of this radius."""
        sx, sy, sz = scale
        c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        if trunk is None:
            ox = a['cx'] * sx * c - a['cy'] * sy * s     # the mesh's +x and +y are the world's x and z (Unreal's x and y)
            oz = a['cx'] * sx * s + a['cy'] * sy * c
            hx, hy = a['size'][0] * sx / 2 * foot, a['size'][1] * sy / 2 * foot
            local = [(0, 0), (hx, hy), (-hx, hy), (hx, -hy), (-hx, -hy), (hx, 0), (-hx, 0), (0, hy), (0, -hy)]
            px = np.array([x + lx * c - ly * s for lx, ly in local]); pz = np.array([z + lx * s + ly * c for lx, ly in local])
        else:
            ox = oz = 0.0
            ang = np.linspace(0, 2 * math.pi, 8, endpoint=False)
            px = np.concatenate([[x], x + np.cos(ang) * trunk]); pz = np.concatenate([[z], z + np.sin(ang) * trunk])
        return x - ox, z - oz, px, pz, math.hypot(ox, oz)

    def surface(self, x, z):
        """What a thing set down here stands on: the floor or step where the player walks (and a little beyond),
        the terrain elsewhere (the web game's level2.js ground())."""
        h, t, sd = self.field(x, z, 0), self.field(x, z, 1), self.field(x, z, 2)
        return np.where(sd < 1.2, np.maximum(h, t), t)

    def ground(self, a, x, z, yaw, scale, sink=0.0, foot=0.7, trunk=None, k=0, pitch=0.0, roll=0.0, hism=False, shadow=True, floor=None, force=False):
        """Puts a scanned mesh at (x, z), its foot on the lowest ground under its footprint, `sink` metres below that.
        k: 0 height, 1 terrain, 's' surface(). floor: where the web game set the thing down; used instead when it is well
        above the ground found (a pot on a pedestal, a stone on a slab), or always with force."""
        s = scale if isinstance(scale, (list, tuple)) else (scale, scale, scale)
        px, pz, sx, sz, moved = self.footprint(a, x, z, yaw, s, foot, trunk)
        g = float(np.min(self.surface(sx, sz) if k == 's' else self.field(sx, sz, k)))
        if floor is not None and (force or floor - g > 0.35):
            g = floor
        y = g - sink - a['minz'] * s[2]
        self.put(a['mesh'], px, y, pz, yaw, s, pitch, roll, hism, shadow)
        self.stats['placed'] += 1
        if moved > 0.05:
            self.stats['moved'] += 1
            self.stats['maxMove'] = max(self.stats['maxMove'], moved)
        return px, y, pz

    def write(self, components, hide):
        scene = {'note': 'generated by unreal/art/make_scene*.py', 'hideParts': hide, 'components': components, 'meshes': list(self.groups.values())}
        out = os.path.join(ART, f'l{self.level}', 'scene.json')
        with open(out, 'w', encoding='utf8') as f:
            json.dump(scene, f, separators=(',', ':'))
        total = sum(len(g['at']) // 9 for g in self.groups.values())
        print('scene: %d mesh kinds, %d instances -> %s, %.1f MB' % (len(self.groups), total, out, os.path.getsize(out) / 1e6))
        print('placed on the ground: %d, of which %d had their origin off the piece (up to %.1f m: now corrected)' % (self.stats['placed'], self.stats['moved'], self.stats['maxMove']))
        return out
