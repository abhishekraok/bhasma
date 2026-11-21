"""Mesh building for the art pass, in plain numpy: chamfered stone blocks, masonry, lathes, and a GLB writer.
Axes are the web game's (metres, y up). One Builder makes one mesh with a material slot per name.
Vertex colour: R a random value per block, G moss and damp (low on walls, on ledges), B a second random value, A unused."""
import json, struct
import numpy as np

RNG = np.random.default_rng(20261121)


# ---------------------------------------------------------------- writer
class Builder:
    def __init__(self):
        self.parts = {}  # material -> lists of arrays

    def add(self, material, pos, nor, uv, col, idx):
        p = self.parts.setdefault(material, {'pos': [], 'nor': [], 'uv': [], 'col': [], 'idx': [], 'n': 0})
        p['pos'].append(np.asarray(pos, 'f4').reshape(-1, 3)); p['nor'].append(np.asarray(nor, 'f4').reshape(-1, 3))
        p['uv'].append(np.asarray(uv, 'f4').reshape(-1, 2)); p['col'].append(np.asarray(col, 'f4').reshape(-1, 4))
        p['idx'].append(np.asarray(idx, 'u4').reshape(-1) + p['n'])
        p['n'] += len(p['pos'][-1])

    def triangles(self):
        return sum(sum(len(i) for i in p['idx']) for p in self.parts.values()) // 3

    def write(self, path, name='mesh'):
        def pad(b, fill=b'\0'):
            return b + fill * ((4 - len(b) % 4) % 4)
        blob, views, accessors, prims, materials = b'', [], [], [], []
        def view(data, target):
            nonlocal blob
            views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target})
            blob += pad(data)
            return len(views) - 1
        for m, (mat, p) in enumerate(sorted(self.parts.items())):
            pos = np.concatenate(p['pos']); nor = np.concatenate(p['nor']); uv = np.concatenate(p['uv'])
            col = np.clip(np.concatenate(p['col']) * 255 + 0.5, 0, 255).astype('u1'); idx = np.concatenate(p['idx'])
            ln = np.linalg.norm(nor, axis=1, keepdims=True); nor = nor / np.where(ln > 1e-9, ln, 1)
            a0 = len(accessors)
            accessors += [
                {'bufferView': view(pos.astype('<f4').tobytes(), 34962), 'componentType': 5126, 'count': len(pos), 'type': 'VEC3', 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()},
                {'bufferView': view(nor.astype('<f4').tobytes(), 34962), 'componentType': 5126, 'count': len(pos), 'type': 'VEC3'},
                {'bufferView': view(uv.astype('<f4').tobytes(), 34962), 'componentType': 5126, 'count': len(pos), 'type': 'VEC2'},
                {'bufferView': view(col.tobytes(), 34962), 'componentType': 5121, 'count': len(pos), 'type': 'VEC4', 'normalized': True},
                {'bufferView': view(idx.astype('<u4').tobytes(), 34963), 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'},
            ]
            prims.append({'attributes': {'POSITION': a0, 'NORMAL': a0 + 1, 'TEXCOORD_0': a0 + 2, 'COLOR_0': a0 + 3}, 'indices': a0 + 4, 'material': m})
            materials.append({'name': mat, 'pbrMetallicRoughness': {'roughnessFactor': 1, 'metallicFactor': 0}})
        gltf = {'asset': {'version': '2.0', 'generator': 'bhasma glbkit.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': name}],
                'materials': materials, 'meshes': [{'name': name, 'primitives': prims}], 'buffers': [{'byteLength': len(blob)}], 'bufferViews': views, 'accessors': accessors}
        js = pad(json.dumps(gltf).encode('utf8'), b' ')
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)))
            f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
            f.write(struct.pack('<I4s', len(blob), b'BIN\0')); f.write(blob)
        return [m for m, _ in sorted(self.parts.items())]


# ---------------------------------------------------------------- chamfered block
def _block_template():
    """24 vertices (each corner once per face it touches) and 44 triangles of a box with cut edges and corners."""
    sign, axis = [], []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for a in range(3):
                    sign.append((sx, sy, sz)); axis.append(a)
    sign, axis = np.array(sign, 'f8'), np.array(axis)
    vid = {(tuple(sign[i]), axis[i]): i for i in range(24)}
    polys = []
    for a in range(3):  # six faces
        b, c = (a + 1) % 3, (a + 2) % 3
        for s in (-1, 1):
            q = []
            for sb, sc in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                sg = [0, 0, 0]; sg[a], sg[b], sg[c] = s, sb, sc
                q.append(vid[(tuple(float(v) for v in sg), a)])
            polys.append(q)
    for e in range(3):  # twelve edges
        b, c = (e + 1) % 3, (e + 2) % 3
        for sb in (-1, 1):
            for sc in (-1, 1):
                q = []
                for se, face in ((-1, b), (1, b), (1, c), (-1, c)):
                    sg = [0, 0, 0]; sg[e], sg[b], sg[c] = se, sb, sc
                    q.append(vid[(tuple(float(v) for v in sg), face)])
                polys.append(q)
    for i in range(0, 24, 3):  # eight corners
        polys.append([i, i + 1, i + 2])
    # wind every polygon outwards, tested on a real block
    half, cut = np.array([1.0, 0.7, 0.5]), 0.1
    inset = np.ones((24, 3)); inset[np.arange(24), axis] = 0
    P = sign * (half - cut * inset)
    tris = []
    for q in polys:
        n = np.cross(P[q[1]] - P[q[0]], P[q[2]] - P[q[0]])
        if np.dot(n, P[q].mean(0)) < 0:
            q = q[::-1]
        for k in range(1, len(q) - 1):
            tris.append((q[0], q[k], q[k + 1]))
    nor = np.zeros((24, 3)); nor[np.arange(24), axis] = sign[np.arange(24), axis]
    return sign, axis, inset, nor, np.array(tris, 'u4')


_SIGN, _AXIS, _INSET, _NOR, _TRIS = _block_template()
_UAX = np.array([2, 0, 0])[_AXIS]   # texture u runs along z on x faces, along x on the others
_VAX = np.array([1, 2, 1])[_AXIS]   # texture v runs up the wall; on top faces along z


def blocks(B, material, centre, half, rot=None, cut=0.012, moss=None, tint=None, uv_scale=1.0):
    """Many chamfered boxes at once. centre (n,3), half sizes (n,3), rot (n,3,3) or None, cut scalar or (n,).
    moss: (n,) weight at the block's base fading to zero at its top, or None."""
    centre = np.asarray(centre, 'f8').reshape(-1, 3); half = np.asarray(half, 'f8').reshape(-1, 3)
    n = len(centre)
    if n == 0:
        return
    cut = np.minimum(np.broadcast_to(np.asarray(cut, 'f8'), (n,)), half.min(1) * 0.45)
    L = _SIGN[None] * (half[:, None, :] - cut[:, None, None] * _INSET[None])      # local positions (n,24,3)
    N = np.broadcast_to(_NOR[None], (n, 24, 3))
    off = RNG.random((n, 1, 2)) * 37.0
    uv = np.stack([np.take_along_axis(L, np.broadcast_to(_UAX[None, :, None], (n, 24, 1)), 2)[..., 0], np.take_along_axis(L, np.broadcast_to(_VAX[None, :, None], (n, 24, 1)), 2)[..., 0]], -1)
    uv = (uv + off) * uv_scale
    if rot is not None:
        rot = np.asarray(rot, 'f8').reshape(-1, 3, 3)
        P = np.einsum('nij,nvj->nvi', rot, L) + centre[:, None, :]
        N = np.einsum('nij,nvj->nvi', rot, N)
    else:
        P = L + centre[:, None, :]
    col = np.ones((n, 24, 4))
    col[..., 0] = (RNG.random((n, 1)) if tint is None else np.asarray(tint).reshape(n, 1))
    col[..., 2] = RNG.random((n, 1))
    if moss is None:
        col[..., 1] = 0
    else:
        up = (L[..., 1] + half[:, None, 1]) / np.maximum(2 * half[:, None, 1], 1e-6)   # 0 at the base of the block, 1 at its top
        col[..., 1] = np.clip(np.asarray(moss).reshape(n, 1) * (1 - up * 0.6), 0, 1)
    idx = (_TRIS[None] + (np.arange(n) * 24)[:, None, None]).reshape(-1)
    B.add(material, P.reshape(-1, 3), N.reshape(-1, 3), uv.reshape(-1, 2), col.reshape(-1, 4), idx)


# ---------------------------------------------------------------- masonry
def _split(length, unit, jitter=0.25, lo=0.45):
    """Cuts a length into pieces of about `unit`, sizes varied; returns the piece boundaries."""
    if length <= unit * 1.35:
        return np.array([0.0, length])
    k = max(1, int(round(length / unit)))
    w = 1 + (RNG.random(k) - 0.5) * 2 * jitter
    w = np.maximum(w, lo)
    edges = np.concatenate([[0], np.cumsum(w)]) * (length / w.sum())
    return edges


def masonry(B, material, m, size, style, core='dark', moss_at=None):
    """A box of dressed stone. m: 4x4 matrix placing a unit cube centred on the origin (rotation and scale as in the web game);
    size (w, h, d) in metres. style: dict(course, length, depth, gap, cut, jitter). Laid as the stone would be: one block,
    a row of blocks, paving, or a walled mass with courses and a dark core behind the joints."""
    w, h, d = size
    R = m[:3, :3] / np.array(size)[None, :]            # pure rotation
    T = m[:3, 3]
    course, length, gap, cut = style['course'], style['length'], style['gap'], style['cut']
    cs, hs = [], []
    def put(c, hf):
        cs.append(c); hs.append(hf)
    lay_h = _split(h, course, 0.12, 0.7) if h > course * 1.6 else np.array([0.0, h])
    wide_x, wide_z = w > length * 1.5, d > length * 1.5
    depth = style['depth']
    solid = (w <= depth * 2.4) or (d <= depth * 2.4) or (h <= course * 1.6)   # thin walls, steps and slabs are solid stone
    for k in range(len(lay_h) - 1):
        y0, y1 = lay_h[k], lay_h[k + 1]
        yc, yh = (y0 + y1) / 2 - h / 2, (y1 - y0) / 2 - gap / 2
        if solid:
            ex = _split(w, length * (1.0 + 0.5 * RNG.random()), style['jitter']) if wide_x else np.array([0.0, w])
            if k % 2 and len(ex) > 2:   # break the joints
                ex = np.concatenate([[0], np.clip(ex[1:-1] + (RNG.random(len(ex) - 2) - 0.5) * length * 0.5, 0.1, w - 0.1), [w]])
            for i in range(len(ex) - 1):
                ez = _split(d, length * (0.8 + 0.5 * RNG.random()), style['jitter']) if wide_z else np.array([0.0, d])
                for j in range(len(ez) - 1):
                    put(((ex[i] + ex[i + 1]) / 2 - w / 2, yc, (ez[j] + ez[j + 1]) / 2 - d / 2), ((ex[i + 1] - ex[i]) / 2 - gap / 2, yh, (ez[j + 1] - ez[j]) / 2 - gap / 2))
        else:
            # a shell of blocks round the four sides; corners alternate which side runs through
            top = k == len(lay_h) - 2
            for side in range(4):
                along, thick = (w, d) if side < 2 else (d, w)
                run_full = (k + side // 2) % 2 == 0
                a0, a1 = (0.0, along) if run_full else (depth, along - depth)
                e = a0 + _split(a1 - a0, length * (0.85 + 0.4 * RNG.random()), style['jitter'])
                if k % 2 and len(e) > 2:
                    e = np.concatenate([[a0], np.clip(e[1:-1] + (RNG.random(len(e) - 2) - 0.5) * length * 0.5, a0 + 0.1, a1 - 0.1), [a1]])
                for i in range(len(e) - 1):
                    ac, ah = (e[i] + e[i + 1]) / 2 - along / 2, (e[i + 1] - e[i]) / 2 - gap / 2
                    dj = depth * (0.9 + 0.2 * RNG.random())
                    tc = (thick / 2 - dj / 2) * (1 if side % 2 == 0 else -1)
                    if side < 2: put((ac, yc, tc), (ah, yh, dj / 2))
                    else: put((tc, yc, ac), (dj / 2, yh, ah))
            if top:  # capping stones across the whole top
                ex = _split(w, length * 1.2, style['jitter']); ez = _split(d, length * 1.2, style['jitter'])
                for i in range(len(ex) - 1):
                    for j in range(len(ez) - 1):
                        if ex[i] < depth * 0.5 or ex[i + 1] > w - depth * 0.5 or ez[j] < depth * 0.5 or ez[j + 1] > d - depth * 0.5:
                            continue  # the rim is the shell's own top course
                        put(((ex[i] + ex[i + 1]) / 2 - w / 2, yc, (ez[j] + ez[j + 1]) / 2 - d / 2), ((ex[i + 1] - ex[i]) / 2 - gap / 2, yh, (ez[j + 1] - ez[j]) / 2 - gap / 2))
    cs, hs = np.array(cs, 'f8').reshape(-1, 3), np.array(hs, 'f8').reshape(-1, 3)
    n = len(cs)
    # stone is never laid exactly: each block sits a few millimetres off
    cs = cs + (RNG.random((n, 3)) - 0.5) * style.get('wobble', 0.006)
    world = cs @ R.T + T
    mossw = None
    if moss_at is not None:
        base = (cs[:, 1] - hs[:, 1] + h / 2)                       # height of the block's base above the box's base
        mossw = np.clip(1 - base / max(moss_at, 1e-3), 0, 1) * (0.55 + 0.45 * RNG.random(n))
    blocks(B, material, world, np.maximum(hs, 0.004), np.broadcast_to(R, (n, 3, 3)), cut, mossw)
    if not solid and core:
        g = gap * 2 + 0.02
        blocks(B, core, T[None], [[w / 2 - g, h / 2 - g, d / 2 - g]], R[None], 0.001)
    return n


# ---------------------------------------------------------------- lathe
def lathe(B, material, m, profile, segments=24, facets=False, uv_scale=1.0, moss=0.0, cap=True):
    """Turns a profile [(radius, y), ...] round the y axis. m: 4x4 matrix (rotation, uniform scale, translation).
    facets: flat sides (a faceted shaft) instead of a round one."""
    prof = np.asarray(profile, 'f8')
    ang = np.arange(segments + 1) / segments * 2 * np.pi
    if facets:  # each side its own vertices, so the sides stay flat
        ang = np.repeat(np.arange(segments) / segments * 2 * np.pi, 2).reshape(segments, 2); ang[:, 1] += 2 * np.pi / segments
        ang = ang.reshape(-1)
    r, y = prof[:, 0], prof[:, 1]
    X = np.sin(ang)[None, :] * r[:, None]; Z = np.cos(ang)[None, :] * r[:, None]; Y = np.broadcast_to(y[:, None], X.shape)
    P = np.stack([X, Y, Z], -1)
    # normals: along the profile's own slope, round the axis (or the facet's middle)
    dr = np.gradient(r); dy = np.gradient(y)
    nr, ny = dy, -dr
    ln = np.hypot(nr, ny); nr, ny = nr / np.where(ln > 1e-9, ln, 1), ny / np.where(ln > 1e-9, ln, 1)
    na = ang if not facets else (np.repeat(np.arange(segments), 2) + 0.5) / segments * 2 * np.pi
    N = np.stack([np.sin(na)[None, :] * nr[:, None], np.broadcast_to(ny[:, None], X.shape), np.cos(na)[None, :] * nr[:, None]], -1)
    arc = np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(y)))])
    U = (ang / (2 * np.pi))[None, :] * (2 * np.pi * max(r.max(), 0.05)) + 0 * X
    V = np.broadcast_to(arc[:, None], X.shape)
    cols = P.shape[1]
    idx = []
    step = 2 if facets else 1
    for i in range(len(prof) - 1):
        for j in range(0, cols - 1, step):
            a, b, c, d = i * cols + j, i * cols + j + 1, (i + 1) * cols + j, (i + 1) * cols + j + 1
            idx += [a, b, d, a, d, c]
    R = m[:3, :3]; s = np.linalg.norm(R[:, 0]); Rn = R / s
    Pw = P.reshape(-1, 3) @ R.T + m[:3, 3]
    Nw = N.reshape(-1, 3) @ Rn.T
    # make sure the surface faces outwards
    idx = np.array(idx, 'u4').reshape(-1, 3)
    if len(idx):
        t = idx[len(idx) // 2]
        fn = np.cross(Pw[t[1]] - Pw[t[0]], Pw[t[2]] - Pw[t[0]])
        if np.dot(fn, Nw[t[0]]) < 0:
            idx = idx[:, ::-1]
    col = np.ones((len(Pw), 4)); col[:, 0] = RNG.random(); col[:, 2] = RNG.random()
    h0, h1 = y.min(), y.max()
    col[:, 1] = np.clip(moss * (1 - (np.broadcast_to(y[:, None], X.shape).reshape(-1) - h0) / max(h1 - h0, 1e-6) * 2.5), 0, 1)
    off = RNG.random(2) * 11
    B.add(material, Pw, Nw, (np.stack([U, V], -1).reshape(-1, 2) * s + off) * uv_scale, col, idx.reshape(-1))


def smooth_profile(points, rounds=2, keep_ends=True):
    """Rounds the corners of a lathe profile by corner cutting, so mouldings read as turned stone, not as cones."""
    p = np.asarray(points, 'f8')
    for _ in range(rounds):
        q = [p[0]] if keep_ends else []
        for i in range(len(p) - 1):
            q.append(p[i] * 0.75 + p[i + 1] * 0.25); q.append(p[i] * 0.25 + p[i + 1] * 0.75)
        if keep_ends:
            q.append(p[-1])
        p = np.array(q)
    return p


def decompose(elements):
    """three.js column-major Matrix4 elements -> (4x4 numpy matrix, scale vector)."""
    m = np.array(elements, 'f8').reshape(4, 4).T
    return m, np.linalg.norm(m[:3, :3], axis=0)
