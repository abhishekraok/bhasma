"""Blender: what the exported grey-box parts are made of. For each part: triangles, loose pieces, and the vertex colours
by share of surface area with the box each colour covers.
   blender -b --python unreal/art/inspect_parts.py -- <export level dir> [part names...]"""
import bpy, bmesh, json, os, sys
from collections import defaultdict
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
folder, only = args[0], args[1:]
parts = json.load(open(os.path.join(folder, 'parts.json'), encoding='utf8'))


def srgb(c):
    return '#%02x%02x%02x' % tuple(round(255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)) for v in c[:3])


for part in parts:
    if only and part['name'] not in only:
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(folder, part['file']))
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    tris = 0
    by_colour = defaultdict(lambda: [0.0, Vector((1e9, 1e9, 1e9)), Vector((-1e9, -1e9, -1e9))])
    pieces = 0
    for o in objs:
        me = o.data
        bm = bmesh.new(); bm.from_mesh(me); bm.transform(o.matrix_world)
        layer = bm.loops.layers.color.active or (bm.loops.layers.float_color.active if hasattr(bm.loops.layers, 'float_color') else None)
        tris += len(bm.faces)
        # loose pieces
        seen = set()
        for v in bm.verts:
            if v.index in seen:
                continue
            pieces += 1
            stack = [v]; seen.add(v.index)
            while stack:
                a = stack.pop()
                for e in a.link_edges:
                    b = e.other_vert(a)
                    if b.index not in seen:
                        seen.add(b.index); stack.append(b)
        for f in bm.faces:
            if layer:
                c = [sum(l[layer][i] for l in f.loops) / len(f.loops) for i in range(3)]
            else:
                c = (1, 0, 1)
            key = tuple(round(v * 16) / 16 for v in c)
            e = by_colour[key]
            e[0] += f.calc_area()
            for l in f.loops:
                p = l.vert.co
                e[1] = Vector((min(e[1].x, p.x), min(e[1].y, p.y), min(e[1].z, p.z)))
                e[2] = Vector((max(e[2].x, p.x), max(e[2].y, p.y), max(e[2].z, p.z)))
        attrs = [a.name + ':' + a.domain + ':' + a.data_type for a in me.attributes]
        uv = len(me.uv_layers)
        bm.free()
    total = sum(e[0] for e in by_colour.values()) or 1
    print('PART %s  objects=%d tris=%d pieces=%d area=%.0f m2 uv=%d attrs=%s' % (part['name'], len(objs), tris, pieces, total, uv, ','.join(attrs)))
    for key, e in sorted(by_colour.items(), key=lambda kv: -kv[1][0])[:14]:
        print('   %5.1f%%  %s  lin(%.2f %.2f %.2f)  box x[%.0f,%.0f] y[%.0f,%.0f] z[%.1f,%.1f]' % (100 * e[0] / total, srgb(key), key[0], key[1], key[2], e[1].x, e[2].x, e[1].y, e[2].y, e[1].z, e[2].z))
    print('   colours: %d' % len(by_colour))
