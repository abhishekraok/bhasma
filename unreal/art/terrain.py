"""The ground of level 1 as a dense mesh, from the game's own height function (so feet stand on what is drawn).
   uv run --with numpy python unreal/art/terrain.py
Reads unreal/art-src/gen/m1-grid.bin (simcheck --grid) and writes unreal/art-src/gen/l1/terrain.glb.
Vertex colour carries the masks the ground material blends by: R worn path, G ash of the burning ground, B beach sand,
A wet (at the water's edge). UVs are metres. Axes are the web game's (y up), as in the grey-box meshes."""
import json, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'gen'))
EXPORT = os.path.normpath(os.path.join(HERE, '..', 'export', 'l1'))
X0, X1, Z0, Z1 = -70.0, 70.0, -48.0, 45.0   # the web game's ground ends at z = -48, where the forecourt paving starts
SEA_Y = -1.3


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def value_noise(x, z, seed=0):
    def h(i, j):
        n = np.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453
        return n - np.floor(n)
    xi, zi = np.floor(x), np.floor(z)
    xf, zf = x - xi, z - zi
    u, v = xf * xf * (3 - 2 * xf), zf * zf * (3 - 2 * zf)
    return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v


def fbm(x, z, octaves=4, seed=0):
    a, f, s = 0.5, 1.0, 0.0
    for o in range(octaves):
        s += a * value_noise(x * f, z * f, seed + o)
        a *= 0.5; f *= 2.0
    return s  # about 0..1


def write_glb(path, pos, nor, uv, col, idx, material='ground'):
    def pad(b, fill=b'\0'):
        return b + fill * ((4 - len(b) % 4) % 4)
    chunks = [pos.astype('<f4').tobytes(), nor.astype('<f4').tobytes(), uv.astype('<f4').tobytes(), col.astype('u1').tobytes(), idx.astype('<u4').tobytes()]
    views, offset, blob = [], 0, b''
    for i, c in enumerate(chunks):
        c = pad(c)
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(chunks[i]), 'target': 34963 if i == 4 else 34962})
        blob += c; offset += len(c)
    n = len(pos)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'bhasma terrain.py'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'terrain'}],
        'materials': [{'name': material, 'pbrMetallicRoughness': {'roughnessFactor': 1, 'metallicFactor': 0}}],
        'meshes': [{'name': 'terrain', 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2, 'COLOR_0': 3}, 'indices': 4, 'material': 0}]}],
        'buffers': [{'byteLength': len(blob)}], 'bufferViews': views,
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': n, 'type': 'VEC3', 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()},
            {'bufferView': 1, 'componentType': 5126, 'count': n, 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5126, 'count': n, 'type': 'VEC2'},
            {'bufferView': 3, 'componentType': 5121, 'count': n, 'type': 'VEC4', 'normalized': True},
            {'bufferView': 4, 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'},
        ],
    }
    js = pad(json.dumps(gltf).encode('utf8'), b' ')
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(blob), b'BIN\0')); f.write(blob)


def shape_sd(s, x, z):
    """The web game's signed distance to a walkable shape (level.js _sd): circle, rectangle, or a path of width w."""
    if s['t'] == 'c':
        return np.hypot(x - s['x'], z - s['z']) - s['r']
    if s['t'] == 'r':
        dx = np.maximum(s['x0'] - x, x - s['x1']); dz = np.maximum(s['z0'] - z, z - s['z1'])
        return np.where((dx > 0) | (dz > 0), np.hypot(np.maximum(dx, 0), np.maximum(dz, 0)), np.maximum(dx, dz))
    best = np.full(np.shape(x), 1e9)
    P = s['pts']
    for (ax, az), (bx, bz) in zip(P[:-1], P[1:]):
        t = np.clip(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
        best = np.minimum(best, np.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t)))
    return best - s['w']


def masks_l2(X, Z, terrain, level, step):
    """Level 2: R worn earth on the threshing floor and the bund path, G bare rock on the steep hill and the summit,
    B mud on the floors of the flooded fields, A wet at the water's edge."""
    sh = level['shapes']
    sd = np.minimum(shape_sd(sh[0], X, Z), shape_sd(sh[1], X, Z))
    n1 = fbm(X * 0.3, Z * 0.3, 3, 1)
    path = (1 - smooth((sd + 1.0 + (n1 - 0.5) * 1.6) / 1.4)) * (Z > -46)
    gx = np.gradient(terrain, step, axis=1); gz = np.gradient(terrain, step, axis=0)
    slope = np.hypot(gx, gz)
    n2 = fbm(X * 0.5 + 7, Z * 0.5 + 3, 3, 4)
    rock = np.maximum(smooth((slope - 0.55 + (n2 - 0.5) * 0.5) / 0.5), smooth((terrain - 9.5) / 2.5) * smooth((-128 - Z) / 6) * 0.85) * (Z < -45)
    water_y = level['water']['pos'][1]
    mud = smooth((water_y - 0.05 - terrain) / 0.12) * (Z > -46)
    wet = smooth((water_y + 0.12 - terrain) / 0.2) * (1 - mud) * (Z > -46)
    return np.stack([path, rock, mud, wet], -1)


def main():
    level_n = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    if level_n != 1:
        return main_other(level_n)
    head = json.load(open(os.path.join(GEN, 'm1-grid.json')))
    g = np.fromfile(os.path.join(GEN, 'm1-grid.bin'), '<f4').reshape(head['nz'], head['nx'], 3)
    step = head['step']
    i0, i1 = round((X0 - head['x0']) / step), round((X1 - head['x0']) / step)
    j0, j1 = round((Z0 - head['z0']) / step), round((Z1 - head['z0']) / step)
    assert i0 >= 0 and j0 >= 0 and i1 < head['nx'] and j1 < head['nz'], 'the grid does not cover the terrain: rerun simcheck --grid'
    sub = g[j0:j1 + 1, i0:i1 + 1]
    terrain, sd = sub[..., 1].astype('f8'), sub[..., 2].astype('f8')
    nz, nx = terrain.shape
    xs = X0 + np.arange(nx) * step
    zs = Z0 + np.arange(nz) * step
    X, Z = np.meshgrid(xs, zs)
    # normals from the height field
    dzdx = np.gradient(terrain, step, axis=1); dzdz = np.gradient(terrain, step, axis=0)
    N = np.stack([-dzdx, np.ones_like(terrain), -dzdz], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    # masks
    level = json.load(open(os.path.join(EXPORT, 'level.json'), encoding='utf8'))
    n1 = fbm(X * 0.3, Z * 0.3, 3, 1)
    path = 1 - smooth((sd + 1.6 + (n1 - 0.5) * 2.4) / 2.6)          # worn where people walk, ragged at the edge
    ash = smooth(1 - np.hypot(X, Z) / 9.5) * 0.9
    for f in level['fires']:                                         # scorched ground round every pyre and fire on the earth
        if f['pos'][2] > Z0:
            d = np.hypot(X - f['pos'][0], Z - f['pos'][2])
            ash = np.maximum(ash, smooth(1 - d / (1.6 + 1.8 * f['size'])))
    ash = np.clip(ash + (fbm(X * 0.9, Z * 0.9, 3, 5) - 0.5) * 0.5 * (ash > 0.02), 0, 1)
    beach = smooth((0.35 - terrain) / 0.9) * (X < -12)
    wet = smooth((SEA_Y + 0.45 - terrain) / 0.5) * (X < -12)
    col = np.stack([path, ash, beach, wet], -1)
    col = np.clip(col * 255 + 0.5, 0, 255).astype('u1').reshape(-1, 4)
    pos = np.stack([X, terrain, Z], -1).reshape(-1, 3)
    uv = np.stack([X, Z], -1).reshape(-1, 2)
    # two triangles per cell, the diagonal alternating so no direction shows
    a = (np.arange(nz - 1)[:, None] * nx + np.arange(nx - 1)[None, :])
    b, c, d = a + 1, a + nx, a + nx + 1
    flip = ((np.arange(nz - 1)[:, None] + np.arange(nx - 1)[None, :]) % 2).astype(bool)
    t1 = np.where(flip[..., None], np.stack([a, c, b], -1), np.stack([a, c, d], -1))
    t2 = np.where(flip[..., None], np.stack([b, c, d], -1), np.stack([a, d, b], -1))
    idx = np.concatenate([t1.reshape(-1, 3), t2.reshape(-1, 3)]).reshape(-1)
    out = os.path.join(GEN, 'l1')
    os.makedirs(out, exist_ok=True)
    write_glb(os.path.join(out, 'terrain.glb'), pos, N.reshape(-1, 3), uv, col, idx)
    print('terrain: %d x %d vertices, %d triangles, height %.2f..%.2f -> %s' % (nx, nz, len(idx) // 3, terrain.min(), terrain.max(), os.path.join(out, 'terrain.glb')))


def grid_mesh(X, Z, terrain, step, col, out, material):
    dzdx = np.gradient(terrain, step, axis=1); dzdz = np.gradient(terrain, step, axis=0)
    N = np.stack([-dzdx, np.ones_like(terrain), -dzdz], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    nz, nx = terrain.shape
    col = np.clip(col * 255 + 0.5, 0, 255).astype('u1').reshape(-1, 4)
    pos = np.stack([X, terrain, Z], -1).reshape(-1, 3)
    uv = np.stack([X, Z], -1).reshape(-1, 2)
    a = (np.arange(nz - 1)[:, None] * nx + np.arange(nx - 1)[None, :])
    b, c, d = a + 1, a + nx, a + nx + 1
    flip = ((np.arange(nz - 1)[:, None] + np.arange(nx - 1)[None, :]) % 2).astype(bool)
    t1 = np.where(flip[..., None], np.stack([a, c, b], -1), np.stack([a, c, d], -1))
    t2 = np.where(flip[..., None], np.stack([b, c, d], -1), np.stack([a, d, b], -1))
    idx = np.concatenate([t1.reshape(-1, 3), t2.reshape(-1, 3)]).reshape(-1)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    write_glb(out, pos, N.reshape(-1, 3), uv, col.reshape(-1, 4), idx, material)
    print('terrain: %d x %d vertices, %d triangles, height %.2f..%.2f -> %s' % (nx, nz, len(idx) // 3, terrain.min(), terrain.max(), out))


def main_other(level_n):
    """Any level after the first: the whole grid simcheck sampled (unreal/art/terrain.py 2 after simcheck --level 2 --grid ...)."""
    head = json.load(open(os.path.join(GEN, f'l{level_n}-grid.json')))
    g = np.fromfile(os.path.join(GEN, f'l{level_n}-grid.bin'), '<f4').reshape(head['nz'], head['nx'], 3)
    terrain = g[..., 1].astype('f8')
    nz, nx = terrain.shape
    X, Z = np.meshgrid(head['x0'] + np.arange(nx) * head['step'], head['z0'] + np.arange(nz) * head['step'])
    level = json.load(open(os.path.join(HERE, '..', 'export', f'l{level_n}', 'level.json'), encoding='utf8'))
    col = {2: masks_l2}[level_n](X, Z, terrain, level, head['step'])
    grid_mesh(X, Z, terrain, head['step'], col, os.path.join(GEN, f'l{level_n}', 'terrain.glb'), f'ground{level_n}')


if __name__ == '__main__':
    main()
