"""The art pass's Unreal side for every level that has generated meshes: imports unreal/art-src/gen/l<N>/*.glb into
/Game/Art/L<N>, builds the art materials in /Game/Art/Mat and puts them on the meshes' slots by name.

    unreal/art.ps1 build_art_level

Writes Content/Bhasma/art/l<N>/gen.json (each mesh with its asset path) for each level; judge the step by those files.
Every connect is asserted: editor Python otherwise fails without a word.
"""
import json
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
GEN_ROOT = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'gen'))
ART = os.path.normpath(os.path.join(HERE, '..', 'Bhasma', 'Content', 'Bhasma', 'art'))
LEVELS = sorted(int(d[1:]) for d in os.listdir(GEN_ROOT) if d.startswith('l') and d[1:].isdigit() and os.path.isdir(os.path.join(GEN_ROOT, d)))
AT = unreal.AssetToolsHelpers.get_asset_tools()
MEL = unreal.MaterialEditingLibrary
EAL = unreal.EditorAssetLibrary
MATS = '/Game/Art/Mat'
MP = unreal.MaterialProperty
CM = unreal.CustomMaterialOutputType
ST = unreal.MaterialSamplerType
catalog = json.load(open(os.path.join(ART, 'catalog.json'), encoding='utf8'))
for lv in LEVELS:
    if os.path.exists(os.path.join(ART, f'l{lv}', 'gen.json')):
        os.remove(os.path.join(ART, f'l{lv}', 'gen.json'))


def tex(aid, key):
    t = unreal.load_asset(catalog['textures'][aid][key])
    assert t, f'missing texture {aid} {key}: run unreal/art.ps1 build_art'
    return t


# ---------------- material graph helpers ----------------
def link(a, pin_out, b, pin_in):
    assert MEL.connect_material_expressions(a, pin_out, b, pin_in), f'connect {a.get_name()}.{pin_out} -> {b.get_name()}.{pin_in}'


def output(a, pin_out, prop):
    assert MEL.connect_material_property(a, pin_out, prop), f'connect {a.get_name()}.{pin_out} -> {prop}'


def scalar(m, name, value, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -900, y)
    e.set_editor_property('parameter_name', name)
    e.set_editor_property('default_value', value)
    return e


def vector(m, name, value, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, -900, y)
    e.set_editor_property('parameter_name', name)
    e.set_editor_property('default_value', unreal.LinearColor(*value))
    return e


def texobj(m, name, default, sampler, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionTextureObjectParameter, -1200, y)
    e.set_editor_property('parameter_name', name)
    e.set_editor_property('texture', default)
    e.set_editor_property('sampler_type', sampler)
    return e


def custom(m, code, inputs, outputs, out_type=None):
    c = MEL.create_material_expression(m, unreal.MaterialExpressionCustom, -400, 0)
    c.set_editor_property('code', code)
    c.set_editor_property('output_type', out_type or CM.CMOT_FLOAT3)
    ins = []
    for name in inputs:
        i = unreal.CustomInput()
        i.set_editor_property('input_name', name)
        ins.append(i)
    c.set_editor_property('inputs', ins)
    outs = []
    for name, typ in outputs:
        o = unreal.CustomOutput()
        o.set_editor_property('output_name', name)
        o.set_editor_property('output_type', typ)
        outs.append(o)
    c.set_editor_property('additional_outputs', outs)
    return c


def material(name, build, mesh=True):
    path = f'{MATS}/{name}'
    m = unreal.load_asset(path) if EAL.does_asset_exist(path) else AT.create_asset(name, MATS, unreal.Material, unreal.MaterialFactoryNew())
    assert m, name
    m.modify()
    for expression in list(MEL.get_material_expressions(m)):
        MEL.delete_material_expression(m, expression)
    assert MEL.get_num_material_expressions(m) == 0, name
    build(m)
    if mesh:  # everything in the art scene is drawn as instances of Nanite meshes; without these the game shows the grey default
        m.set_editor_property('used_with_instanced_static_meshes', True)
        m.set_editor_property('used_with_nanite', True)
    MEL.recompile_material(m)
    assert EAL.save_loaded_asset(m), name
    print('ART material', name, MEL.get_num_material_expressions(m), 'nodes')
    return m


def instance(name, parent, textures=None, scalars=None, vectors=None):
    path = f'{MATS}/{name}'
    mi = unreal.load_asset(path) if EAL.does_asset_exist(path) else AT.create_asset(name, MATS, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    assert mi, name
    MEL.set_material_instance_parent(mi, parent)
    # the setters' return values cannot be trusted (false on success), so each value is read back instead
    for k, v in (textures or {}).items():
        MEL.set_material_instance_texture_parameter_value(mi, k, v)
        assert MEL.get_material_instance_texture_parameter_value(mi, k) == v, f'{name}: texture parameter {k}'
    for k, v in (scalars or {}).items():
        MEL.set_material_instance_scalar_parameter_value(mi, k, v)
        assert abs(MEL.get_material_instance_scalar_parameter_value(mi, k) - v) < 1e-4, f'{name}: scalar parameter {k}'
    for k, v in (vectors or {}).items():
        MEL.set_material_instance_vector_parameter_value(mi, k, unreal.LinearColor(*v))
        got = MEL.get_material_instance_vector_parameter_value(mi, k)
        assert abs(got.r - v[0]) + abs(got.g - v[1]) + abs(got.b - v[2]) < 1e-3, f'{name}: vector parameter {k}'
    MEL.update_material_instance(mi)
    assert EAL.save_loaded_asset(mi), name
    return mi


# ---------------- M_Stone: one scanned surface on laid blocks ----------------
STONE = '''
float2 uv = UV * Tiling;
float3 b = Texture2DSample(TBase, TBaseSampler, uv).rgb;
float3 arm = Texture2DSample(TArm, TArmSampler, uv).rgb;
float3 n = UnpackNormalMap(Texture2DSample(TNorm, TNormSampler, uv)).xyz;
float3 far = Texture2DSample(TBase, TBaseSampler, uv * 0.173 + 0.31).rgb;      // the same surface, seen larger: breaks the repeat
float lum = dot(far, 0.3333);
b *= lerp(1.0, 0.55 + lum * 1.8, Macro);
b *= Tint.rgb * (1.0 + (VR - 0.5) * 2.0 * Var);                                 // every block its own shade
b *= lerp(float3(1.05, 1.0, 0.94), float3(0.95, 1.0, 1.06), VB);                // and a little warmer or cooler
float cav = 1.0 - arm.r;
float mk = saturate((VG * MossAmount + cav * 0.5 + (lum - 0.5) * 0.5 - 0.42) * 3.5) * step(0.001, MossAmount);
b = lerp(b, MossColor.rgb * (0.5 + 1.2 * dot(b, 0.3333)), mk);                  // moss and damp, thickest in the hollows
float rough = saturate(arm.g * RoughScale);
rough = lerp(rough, 0.9, mk * 0.8);
n.xy *= NormalK;
OutNormal = normalize(n);
OutRough = rough;
OutAO = arm.r;
return b;
'''


def build_stone(m):
    uv = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -1200, -300)
    vc = MEL.create_material_expression(m, unreal.MaterialExpressionVertexColor, -1200, -150)
    c = custom(m, STONE, ['UV', 'VR', 'VG', 'VB', 'TBase', 'TNorm', 'TArm', 'Tiling', 'Var', 'Macro', 'MossAmount', 'RoughScale', 'NormalK', 'Tint', 'MossColor'],
               [('OutNormal', CM.CMOT_FLOAT3), ('OutRough', CM.CMOT_FLOAT1), ('OutAO', CM.CMOT_FLOAT1)])
    link(uv, '', c, 'UV')
    for ch in 'RGB':
        link(vc, ch, c, 'V' + ch)
    link(texobj(m, 'BaseTex', tex('rock_face', 'diff'), ST.SAMPLERTYPE_COLOR, 0), '', c, 'TBase')
    link(texobj(m, 'NormTex', tex('rock_face', 'nor'), ST.SAMPLERTYPE_NORMAL, 200), '', c, 'TNorm')
    link(texobj(m, 'ArmTex', tex('rock_face', 'arm'), ST.SAMPLERTYPE_MASKS, 400), '', c, 'TArm')
    y = 600
    for name, value in (('Tiling', 0.5), ('Var', 0.18), ('Macro', 0.45), ('MossAmount', 1.0), ('RoughScale', 1.0), ('NormalK', 1.0)):
        link(scalar(m, name, value, y), '', c, name); y += 120
    link(vector(m, 'Tint', (1, 1, 1, 1), y), '', c, 'Tint')
    link(vector(m, 'MossColor', (0.07, 0.10, 0.035, 1), y + 250), '', c, 'MossColor')
    output(c, '', MP.MP_BASE_COLOR)
    output(c, 'OutNormal', MP.MP_NORMAL)
    output(c, 'OutRough', MP.MP_ROUGHNESS)
    output(c, 'OutAO', MP.MP_AMBIENT_OCCLUSION)
    output(scalar(m, 'Metal', 0.0, y + 500), '', MP.MP_METALLIC)


# ---------------- M_Ground: four scanned surfaces blended by the terrain's vertex colour ----------------
GROUND = '''
float2 u1 = UV * Tile1, u2 = UV * Tile2, u3 = UV * Tile3, u4 = UV * Tile4;
float3 b1 = Texture2DSample(T1B, T1BSampler, u1).rgb, b2 = Texture2DSample(T2B, T2BSampler, u2).rgb, b3 = Texture2DSample(T3B, T3BSampler, u3).rgb, b4 = Texture2DSample(T4B, T4BSampler, u4).rgb;
float3 a1 = Texture2DSample(T1A, T1ASampler, u1).rgb, a2 = Texture2DSample(T2A, T2ASampler, u2).rgb, a3 = Texture2DSample(T3A, T3ASampler, u3).rgb, a4 = Texture2DSample(T4A, T4ASampler, u4).rgb;
float3 n1 = UnpackNormalMap(Texture2DSample(T1N, T1NSampler, u1)).xyz, n2 = UnpackNormalMap(Texture2DSample(T2N, T2NSampler, u2)).xyz;
float3 n3 = UnpackNormalMap(Texture2DSample(T3N, T3NSampler, u3)).xyz, n4 = UnpackNormalMap(Texture2DSample(T4N, T4NSampler, u4)).xyz;
float3 far = Texture2DSample(T1B, T1BSampler, u1 * 0.19 + 0.37).rgb;            // the leaf litter again, larger: breaks the repeat
float nz = dot(far, 0.3333) / max(dot(Texture2DSampleLevel(T1B, T1BSampler, u1, 9).rgb, 0.3333), 0.01);   // about 1 on average
b1 *= lerp(1.0, nz, 0.5);
float mp = saturate((VR - 0.5) * 3.0 + 0.5 + (nz - 1.0) * 0.7);
float ma = saturate((VG - 0.45) * 3.5 + 0.5 + (nz - 1.0) * 0.6);
float mb = saturate((VB - 0.5) * 4.0 + 0.5);
float3 b = lerp(b1 * Tint1.rgb, b2 * Tint2.rgb, mp), a = lerp(a1, a2, mp), n = lerp(n1, n2, mp);
b = lerp(b, b3 * Tint3.rgb, ma); a = lerp(a, a3, ma); n = lerp(n, n3, ma);
b = lerp(b, b4 * Tint4.rgb, mb); a = lerp(a, a4, mb); n = lerp(n, n4, mb);
b *= lerp(1.0, 0.4, VA);                                                        // wet at the water's edge: darker and smooth
OutNormal = normalize(n);
OutRough = lerp(a.g, 0.12, VA * 0.85);
OutAO = a.r;
return b;
'''
GROUND_LAYERS = (('forest_leaves_03', 0.5, (0.72, 0.72, 0.68)), ('forest_ground_04', 0.4, (0.5, 0.46, 0.42)), ('burned_ground_01', 0.45, (0.4, 0.38, 0.37)), ('coast_sand_01', 0.35, (0.7, 0.64, 0.52)))


def build_ground(m):
    uv = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -1200, -300)
    vc = MEL.create_material_expression(m, unreal.MaterialExpressionVertexColor, -1200, -150)
    names = ['UV', 'VR', 'VG', 'VB', 'VA']
    for i in range(1, 5):
        names += [f'T{i}B', f'T{i}N', f'T{i}A', f'Tile{i}', f'Tint{i}']
    c = custom(m, GROUND, names, [('OutNormal', CM.CMOT_FLOAT3), ('OutRough', CM.CMOT_FLOAT1), ('OutAO', CM.CMOT_FLOAT1)])
    link(uv, '', c, 'UV')
    for ch in 'RGBA':
        link(vc, ch, c, 'V' + ch)
    y = 0
    for i, (aid, tile, tint) in enumerate(GROUND_LAYERS, 1):
        link(texobj(m, f'Base{i}', tex(aid, 'diff'), ST.SAMPLERTYPE_COLOR, y), '', c, f'T{i}B')
        link(texobj(m, f'Norm{i}', tex(aid, 'nor'), ST.SAMPLERTYPE_NORMAL, y + 150), '', c, f'T{i}N')
        link(texobj(m, f'Arm{i}', tex(aid, 'arm'), ST.SAMPLERTYPE_MASKS, y + 300), '', c, f'T{i}A')
        link(scalar(m, f'Tile{i}', tile, y + 450), '', c, f'Tile{i}')
        link(vector(m, f'Tint{i}', tint + (1,), y + 550), '', c, f'Tint{i}')
        y += 800
    output(c, '', MP.MP_BASE_COLOR)
    output(c, 'OutNormal', MP.MP_NORMAL)
    output(c, 'OutRough', MP.MP_ROUGHNESS)
    output(c, 'OutAO', MP.MP_AMBIENT_OCCLUSION)


# ---------------- M_PalmLeaf: leaflets that are real geometry ----------------
def build_palm_leaf(m):
    m.set_editor_property('two_sided', True)
    m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
    uv = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -1200, -300)
    vc = MEL.create_material_expression(m, unreal.MaterialExpressionVertexColor, -1200, -150)
    c = custom(m, 'return Color.rgb * (0.65 + 0.7 * VR) * lerp(0.7, 1.05, saturate(UV.y));', ['UV', 'VR', 'Color'], [])
    link(uv, '', c, 'UV')
    link(vc, 'R', c, 'VR')
    link(vector(m, 'Color', (0.035, 0.07, 0.02, 1), 0), '', c, 'Color')
    output(c, '', MP.MP_BASE_COLOR)
    output(vector(m, 'Subsurface', (0.05, 0.11, 0.02, 1), 250), '', MP.MP_SUBSURFACE_COLOR)
    output(scalar(m, 'Roughness', 0.45, 500), '', MP.MP_ROUGHNESS)


# ---------------- M_Sky: a photographed night sky on a dome, with the moon's disc where the moonlight comes from ----------------
SKY = '''
float3 d = normalize(-CamVec);
float2 uv = float2(atan2(d.y, d.x) / 6.2831853 + 0.5 + Turn, acos(clamp(d.z, -1.0, 1.0)) / 3.14159265);
float3 sky = Texture2DSampleLevel(THdr, THdrSampler, uv, 0).rgb * Gain * Tint.rgb;
float m = dot(d, normalize(MoonDir.rgb));
float disc = smoothstep(cos(MoonSize * 1.08), cos(MoonSize * 0.96), m);
float halo = pow(saturate(m), 900.0) * 0.06 + pow(saturate(m), 60.0) * 0.012;
return sky + MoonColor.rgb * (disc + halo) * MoonGain;
'''
LEVEL = json.load(open(os.path.normpath(os.path.join(HERE, '..', 'export', 'l1', 'level.json')), encoding='utf8'))


def sky_texture():
    folder = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'polyhaven', 'hdris', 'qwantani_night_puresky'))
    files = [f for f in os.listdir(folder) if f.lower().endswith(('.exr', '.hdr'))]
    assert files, f'no sky in {folder}: run unreal/art/fetch_assets.py'
    path = '/Game/Art/Sky/' + os.path.splitext(files[0])[0]
    if not EAL.does_asset_exist(path):
        t = unreal.AssetImportTask()
        t.filename = os.path.join(folder, files[0])
        t.destination_path = '/Game/Art/Sky'
        t.automated = True
        t.replace_existing = True
        t.save = True
        AT.import_asset_tasks([t])
    tex = unreal.load_asset(path)
    assert isinstance(tex, unreal.Texture), f'sky did not import: {path} ({type(tex)})'
    if tex.get_editor_property('compression_settings') != unreal.TextureCompressionSettings.TC_HDR or tex.get_editor_property('srgb'):
        tex.modify()
        tex.set_editor_property('compression_settings', unreal.TextureCompressionSettings.TC_HDR)
        tex.set_editor_property('srgb', False)
        EAL.save_loaded_asset(tex)
    return tex


def build_sky(m):
    m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
    m.set_editor_property('two_sided', True)
    m.set_editor_property('is_sky', True)
    cam = MEL.create_material_expression(m, unreal.MaterialExpressionCameraVectorWS, -1200, -300)
    c = custom(m, SKY, ['CamVec', 'THdr', 'Gain', 'Turn', 'Tint', 'MoonDir', 'MoonSize', 'MoonGain', 'MoonColor'], [])
    link(cam, '', c, 'CamVec')
    link(texobj(m, 'Sky', sky_texture(), ST.SAMPLERTYPE_LINEAR_COLOR, 0), '', c, 'THdr')
    md = LEVEL['moonDir']   # web axes (x, y up, z) -> Unreal (x, z, y up)
    y = 200
    for name, value in (('Gain', 1.0), ('Turn', 0.0), ('MoonSize', 0.014), ('MoonGain', 6.0)):
        link(scalar(m, name, value, y), '', c, name); y += 120
    link(vector(m, 'Tint', (1, 1, 1, 1), y), '', c, 'Tint')
    link(vector(m, 'MoonDir', (md[0], md[2], md[1], 1), y + 250), '', c, 'MoonDir')
    link(vector(m, 'MoonColor', (0.85, 0.92, 1.0, 1), y + 500), '', c, 'MoonColor')
    output(c, '', MP.MP_EMISSIVE_COLOR)


# ---------------- M_Water: still, dark water that mirrors the fires; ripples from noise ----------------
WATER = '''
struct FN {
  float h(float2 p) { return frac(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
  float n(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3.0 - 2.0 * f); return lerp(lerp(h(i), h(i + float2(1, 0)), f.x), lerp(h(i + float2(0, 1)), h(i + float2(1, 1)), f.x), f.y); }
  float w(float2 p, float t) { return n(p * 1.3 + t * 0.25) + n(p * 2.9 - t * 0.33) * 0.5 + n(p * 6.1 + float2(t * 0.2, -t * 0.27)) * 0.25; }
};
FN nz;
float2 q = WP.xy * 0.01 * Scale;
float t = Time * Speed, e = 0.08;
float a = nz.w(q, t);
return normalize(float3((a - nz.w(q + float2(e, 0.0), t)) * Strength, (a - nz.w(q + float2(0.0, e), t)) * Strength, 1.0));
'''


def build_water(m):
    wp = MEL.create_material_expression(m, unreal.MaterialExpressionWorldPosition, -1200, -300)
    tm = MEL.create_material_expression(m, unreal.MaterialExpressionTime, -1200, -150)
    c = custom(m, WATER, ['WP', 'Time', 'Scale', 'Speed', 'Strength'], [])
    link(wp, '', c, 'WP')
    link(tm, '', c, 'Time')
    y = 0
    for name, value in (('Scale', 1.0), ('Speed', 1.0), ('Strength', 0.35)):
        link(scalar(m, name, value, y), '', c, name); y += 120
    output(c, '', MP.MP_NORMAL)
    output(vector(m, 'Color', (0.006, 0.010, 0.014, 1), y), '', MP.MP_BASE_COLOR)
    output(scalar(m, 'Roughness', 0.03, y + 250), '', MP.MP_ROUGHNESS)


# ---------------- M_Flag: tattered cloth that hangs and stirs ----------------
FLAG = '''
struct FN {
  float h(float2 p) { return frac(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
  float n(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3.0 - 2.0 * f); return lerp(lerp(h(i), h(i + float2(1, 0)), f.x), lerp(h(i + float2(0, 1)), h(i + float2(1, 1)), f.x), f.y); }
};
FN nz;
float u = UV.x, ph = WP.x * 0.013;
float rag = nz.n(float2(UV.y * 7.0 + ph, 3.1));                      // the free end is torn to different lengths
float hole = nz.n(UV * float2(9.0, 14.0) + ph);
OutMask = (1.0 - step(0.78 + 0.22 * rag, u)) * (1.0 - step(hole, 0.16) * step(0.35, u));
float sway = sin(Time * 2.6 + u * 5.0 + ph) * 0.14 * u + sin(Time * 4.1 + u * 9.0) * 0.04 * u;
float sag = u * u * 0.16 - sin(Time * 2.1 + u * 4.0 + ph) * 0.04 * u;
OutOffset = (normalize(N) * sway - float3(0.0, 0.0, 1.0) * sag) * 100.0;
float weave = 0.82 + 0.3 * nz.n(UV * float2(60.0, 90.0));
return C * weave * lerp(1.0, 0.6, smoothstep(0.5, 1.0, u));           // dirtier toward the end
'''


def build_flag(m):
    m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_MASKED)
    m.set_editor_property('two_sided', True)
    uv = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -1200, -300)
    vc = MEL.create_material_expression(m, unreal.MaterialExpressionVertexColor, -1200, -150)
    vn = MEL.create_material_expression(m, unreal.MaterialExpressionVertexNormalWS, -1200, 0)
    wp = MEL.create_material_expression(m, unreal.MaterialExpressionWorldPosition, -1200, 150)
    tm = MEL.create_material_expression(m, unreal.MaterialExpressionTime, -1200, 300)
    c = custom(m, FLAG, ['UV', 'C', 'N', 'WP', 'Time'], [('OutMask', CM.CMOT_FLOAT1), ('OutOffset', CM.CMOT_FLOAT3)])
    link(uv, '', c, 'UV'); link(vc, '', c, 'C'); link(vn, '', c, 'N'); link(wp, '', c, 'WP'); link(tm, '', c, 'Time')
    output(c, '', MP.MP_BASE_COLOR)
    output(c, 'OutMask', MP.MP_OPACITY_MASK)
    output(c, 'OutOffset', MP.MP_WORLD_POSITION_OFFSET)
    output(scalar(m, 'Roughness', 0.9, 500), '', MP.MP_ROUGHNESS)


# ---------------- M_Mandala: the yantra that glows on the ground round a kindled homa (a decal, so it lies on steps and earth alike) ----------------
MANDALA = '''
float2 p = UV - 0.5;
float a = Time * 0.03, s = sin(a), c = cos(a);
float2 q = float2(p.x * c - p.y * s, p.x * s + p.y * c) + 0.5;      // it turns, very slowly
float m = Texture2DSample(TMask, TMaskSampler, q).r * step(abs(q.x - 0.5), 0.5) * step(abs(q.y - 0.5), 0.5);
OutOpacity = saturate(m * Opacity);
return Color.rgb * m * Opacity * Glow;
'''


def mandala_texture():
    src = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'gen', 'mandala.png'))
    assert os.path.isfile(src), 'run unreal/art/mandala.py'
    path = '/Game/Art/Tex/mandala'
    if not EAL.does_asset_exist(path):
        t = unreal.AssetImportTask()
        t.filename = src
        t.destination_path = '/Game/Art/Tex'
        t.automated = True
        t.replace_existing = True
        t.save = True
        AT.import_asset_tasks([t])
    tex = unreal.load_asset(path)
    assert isinstance(tex, unreal.Texture2D), 'mandala.png did not import'
    if tex.get_editor_property('srgb') or tex.get_editor_property('compression_settings') != unreal.TextureCompressionSettings.TC_MASKS:
        tex.modify()
        tex.set_editor_property('srgb', False)
        tex.set_editor_property('compression_settings', unreal.TextureCompressionSettings.TC_MASKS)
        EAL.save_loaded_asset(tex)
    return tex


def build_mandala(m):
    m.set_editor_property('material_domain', unreal.MaterialDomain.MD_DEFERRED_DECAL)
    m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT)
    uv = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -1200, -300)
    tm = MEL.create_material_expression(m, unreal.MaterialExpressionTime, -1200, -150)
    c = custom(m, MANDALA, ['UV', 'Time', 'TMask', 'Opacity', 'Glow', 'Color'], [('OutOpacity', CM.CMOT_FLOAT1)])
    link(uv, '', c, 'UV'); link(tm, '', c, 'Time')
    link(texobj(m, 'Mask', mandala_texture(), ST.SAMPLERTYPE_MASKS, 0), '', c, 'TMask')
    link(scalar(m, 'Opacity', 0.36, 200), '', c, 'Opacity')
    link(scalar(m, 'Glow', 6.0, 320), '', c, 'Glow')
    link(vector(m, 'Color', (1.0, 0.33, 0.07, 1), 440), '', c, 'Color')
    output(c, '', MP.MP_EMISSIVE_COLOR)
    output(c, 'OutOpacity', MP.MP_OPACITY)


m_stone = material('M_Stone', build_stone)
m_ground = material('M_Ground', build_ground)
m_flag = material('M_Flag', build_flag)
m_mandala = material('M_Mandala', build_mandala, mesh=False)
m_palm = material('M_PalmLeaf', build_palm_leaf)
m_sky = material('M_Sky', build_sky)
m_water = material('M_Water', build_water)
mi_tank = instance('MI_water_tank', m_water, None, dict(Scale=1.6, Speed=0.5, Strength=0.12, Roughness=0.02))
mi_sea = instance('MI_water_sea', m_water, None, dict(Scale=0.25, Speed=1.0, Strength=0.6, Roughness=0.06), dict(Color=(0.004, 0.008, 0.014, 1)))
mi_paddy = instance('MI_water_paddy', m_water, None, dict(Scale=0.9, Speed=0.35, Strength=0.1, Roughness=0.03), dict(Color=(0.006, 0.008, 0.007, 1)))   # still, muddy
mi_falls = instance('MI_water_falls', m_water, None, dict(Scale=2.5, Speed=3.0, Strength=0.5, Roughness=0.05), dict(Color=(0.02, 0.03, 0.035, 1)))   # the stream: dark pools that mirror, moving

# slot name -> surface, tiling per metre, tint, other parameters
SLOTS = {
    'laterite': ('rock_pitted_mossy', 0.55, (0.60, 0.36, 0.28), dict(Var=0.22)),
    'lateriteD': ('rock_face', 0.5, (0.70, 0.52, 0.46), dict(Var=0.2)),
    'granite': ('coral_fort_wall_02', 0.45, (0.50, 0.50, 0.53), dict(Var=0.14)),
    'graniteD': ('lichen_rock', 0.5, (0.55, 0.55, 0.58), dict(Var=0.14)),
    'basalt': ('rock_boulder_dry', 0.45, (0.33, 0.34, 0.37), dict(Var=0.16)),
    'basaltD': ('dark_rock', 0.5, (1.5, 1.5, 1.6), dict(Var=0.16)),
    'mossRock': ('mossy_rock', 0.5, (0.7, 0.7, 0.7), dict(Var=0.15)),
    'wood': ('weathered_brown_planks', 0.8, (0.5, 0.42, 0.36), dict(MossAmount=0.0, Var=0.25)),
    'tile': ('red_plaster_weathered', 1.0, (0.80, 0.38, 0.24), dict(Var=0.35, MossAmount=0.7)),
    'gold': ('rusty_metal_02', 1.0, (0.85, 0.58, 0.20), dict(Metal=1.0, RoughScale=0.55, MossAmount=0.0, Var=0.05)),
    'dark': ('dark_rock', 0.5, (0.22, 0.22, 0.25), dict(MossAmount=0.0)),
    'earth': ('red_laterite_soil_stones', 0.4, (0.42, 0.36, 0.33), dict(MossAmount=0.0, Var=0.0)),
    'char': ('bark_brown_02', 1.2, (0.07, 0.06, 0.06), dict(MossAmount=0.0)),
    'clay': ('red_plaster_weathered', 1.0, (0.55, 0.30, 0.22), dict(MossAmount=0.0)),
    'iron': ('rusty_metal_02', 1.0, (0.10, 0.085, 0.075), dict(Metal=1.0, RoughScale=0.9, MossAmount=0.0)),
    'steel': ('rusty_metal_02', 1.0, (0.32, 0.30, 0.27), dict(Metal=1.0, RoughScale=0.7, MossAmount=0.0)),
    'bark': ('bark_brown_02', 0.5, (0.65, 0.6, 0.55), dict(MossAmount=0.6, Macro=0.2)),
    'palmBark': ('palm_tree_bark', 0.7, (0.42, 0.38, 0.33), dict(MossAmount=0.3, Macro=0.2)),
    # level 2: the manor and the fields
    'lime': ('white_plaster_rough_01', 0.45, (0.78, 0.74, 0.62), dict(Var=0.05, MossAmount=1.2, Macro=0.5)),
    'oxide': ('clay_floor_001', 0.6, (0.62, 0.30, 0.22), dict(Var=0.0, MossAmount=0.0, RoughScale=0.55)),
    'woodD': ('dark_wooden_planks', 0.6, (0.55, 0.5, 0.46), dict(Var=0.0, MossAmount=0.0)),
    'straw': ('thatch_roof_angled', 0.7, (0.85, 0.78, 0.62), dict(Var=0.15, MossAmount=0.3)),
    'brass': ('rusty_metal_02', 1.0, (0.82, 0.6, 0.28), dict(Metal=1.0, RoughScale=0.45, MossAmount=0.0, Var=0.05)),
    'menhir': ('lichen_rock', 0.35, (0.62, 0.62, 0.65), dict(Var=0.2, MossAmount=0.6, Macro=0.6)),
    'cloth': ('hessian_230', 1.4, (0.7, 0.6, 0.48), dict(Var=0.2, MossAmount=0.0)),
}
slot_mats = {}
for slot, (aid, tiling, tint, extra) in SLOTS.items():
    sc = dict(Tiling=tiling)
    sc.update(extra)
    slot_mats[slot] = instance('MI_' + slot, m_stone, dict(BaseTex=tex(aid, 'diff'), NormTex=tex(aid, 'nor'), ArmTex=tex(aid, 'arm')), sc, dict(Tint=tint + (1,)))
slot_mats['ground'] = instance('MI_ground', m_ground)
# level 2's ground: grass and moss, worn earth on the paths, bare rock on the hill, mud under the flooded fields
GROUND2 = (('sparse_grass', 0.45, (0.62, 0.66, 0.55)), ('forest_ground_04', 0.4, (0.55, 0.5, 0.45)), ('rocky_trail', 0.3, (0.6, 0.6, 0.62)), ('brown_mud_02', 0.35, (0.5, 0.45, 0.4)))
g2 = {}
for i, (aid, tile, tint) in enumerate(GROUND2, 1):
    g2.update({f'Base{i}': tex(aid, 'diff'), f'Norm{i}': tex(aid, 'nor'), f'Arm{i}': tex(aid, 'arm')})
slot_mats['ground2'] = instance('MI_ground2', m_ground, g2, {f'Tile{i}': t for i, (_, t, _) in enumerate(GROUND2, 1)}, {f'Tint{i}': c + (1,) for i, (_, _, c) in enumerate(GROUND2, 1)})
slot_mats['palmLeaf'] = instance('MI_palmLeaf', m_palm)
slot_mats['flag'] = m_flag
print('ART instances', len(slot_mats))


# ---------------- generated meshes ----------------
def pipelines(nanite=True):
    stack = unreal.InterchangePipelineStackOverride()
    source = unreal.load_asset('/Interchange/Pipelines/DefaultGLTFAssetsPipeline.DefaultGLTFAssetsPipeline')
    gltf = unreal.load_asset('/Interchange/Pipelines/DefaultGLTFPipeline.DefaultGLTFPipeline')
    assert isinstance(source, unreal.InterchangeGenericAssetsPipeline) and gltf, 'Missing UE glTF pipelines'
    assets = unreal.SystemLibrary.duplicate_object(source, stack, 'BhasmaGenGLTFAssets' + ('' if nanite else 'Plain'))
    assets.get_editor_property('mesh_pipeline').set_editor_property('build_nanite', nanite)
    assets.set_editor_property('use_source_name_for_asset', True)
    assets.set_editor_property('scene_name_sub_folder', False)
    assets.set_editor_property('asset_type_sub_folders', False)
    assets.set_editor_property('reimport_strategy', unreal.ReimportStrategyFlags.APPLY_PIPELINE_PROPERTIES)
    common = assets.get_editor_property('common_meshes_properties')
    common.set_editor_property('recompute_normals', False)   # the generators write the normals they mean
    common.set_editor_property('recompute_tangents', True)
    try:
        assets.get_editor_property('material_pipeline').set_editor_property('import_materials', False)
    except Exception as ex:
        print('ART note: materials of generated meshes are imported too:', ex)
    stack.add_pipeline(assets)
    stack.add_pipeline(gltf)
    return stack, assets, gltf


keep = pipelines()
plain = pipelines(False)   # the flags move in the material: plain triangles for them
listed_by_level = {}
for lv in LEVELS:
  listed = listed_by_level[lv] = {}
  gen_dir = os.path.join(GEN_ROOT, f'l{lv}')
  for f in sorted(os.listdir(gen_dir)):
    if not f.lower().endswith('.glb'):
        continue
    name = os.path.splitext(f)[0]
    t = unreal.AssetImportTask()
    t.filename = os.path.join(gen_dir, f)
    t.destination_path = f'/Game/Art/L{lv}'
    t.automated = True
    t.replace_existing = True
    t.save = True
    t.options = (plain if name == 'flags' else keep)[0]
    AT.import_asset_tasks([t])
    meshes = [unreal.load_asset(p) for p in t.imported_object_paths]
    meshes = [x for x in meshes if isinstance(x, unreal.StaticMesh)]
    assert len(meshes) == 1, f'{name}: expected one static mesh, got {list(t.imported_object_paths)}'
    mesh = meshes[0]
    slots = list(mesh.static_materials)
    names = []
    for s in slots:
        key = str(s.material_slot_name)
        assert key in slot_mats, f'{name}: no art material for slot "{key}"'
        s.material_interface = slot_mats[key]
        names.append(key)
    mesh.set_editor_property('static_materials', slots)
    assert mesh.get_editor_property('nanite_settings').get_editor_property('enabled') == (name != 'flags'), f'{name}: Nanite is not as asked'
    assert EAL.save_loaded_asset(mesh), name
    b = mesh.get_bounding_box()
    listed[name] = {'mesh': mesh.get_path_name(), 'slots': names, 'boundsCm': [[b.min.x, b.min.y, b.min.z], [b.max.x, b.max.y, b.max.z]]}
    print('ART mesh', name, names)

# ---------------- scanned models: our own materials on them ----------------
# The importer's materials are instances of an engine material that is not flagged for instanced or Nanite drawing,
# so a packaged game would show the grey default. Each gets an instance of M_Scan or M_ScanLeaf with the same textures.
SCAN = '''
float4 b = Texture2DSample(TBase, TBaseSampler, UV);
float3 n = UnpackNormalMap(Texture2DSample(TNorm, TNormSampler, UV)).xyz;
float r = Texture2DSample(TRough, TRoughSampler, UV).g;
OutNormal = n;
OutRough = saturate(r * RoughScale);
OutAlpha = b.a;
return b.rgb * Tint.rgb;
'''
ref = {}
for key, name in (('base', 'BaseColorTexture'), ('norm', 'NormalTexture'), ('rough', 'MetallicRoughnessTexture')):
    ref[key] = MEL.get_material_instance_texture_parameter_value(unreal.load_asset('/Game/Art/PH/boulder_01/Materials/boulder_01'), name)
    assert ref[key], f'boulder_01 has no {name}: run unreal/art.ps1 build_art'


def build_scan(leaf):
    def build(m):
        if leaf:
            m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_MASKED)
            m.set_editor_property('two_sided', True)
            m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
        uv = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -1200, -300)
        c = custom(m, SCAN, ['UV', 'TBase', 'TNorm', 'TRough', 'RoughScale', 'Tint'], [('OutNormal', CM.CMOT_FLOAT3), ('OutRough', CM.CMOT_FLOAT1), ('OutAlpha', CM.CMOT_FLOAT1)])
        link(uv, '', c, 'UV')
        link(texobj(m, 'BaseTex', ref['base'], ST.SAMPLERTYPE_COLOR, 0), '', c, 'TBase')
        link(texobj(m, 'NormTex', ref['norm'], ST.SAMPLERTYPE_NORMAL, 200), '', c, 'TNorm')
        link(texobj(m, 'RoughTex', ref['rough'], ST.SAMPLERTYPE_LINEAR_COLOR, 400), '', c, 'TRough')
        link(scalar(m, 'RoughScale', 1.0, 600), '', c, 'RoughScale')
        link(vector(m, 'Tint', (1, 1, 1, 1), 720), '', c, 'Tint')
        output(c, '', MP.MP_BASE_COLOR)
        output(c, 'OutNormal', MP.MP_NORMAL)
        output(c, 'OutRough', MP.MP_ROUGHNESS)
        if leaf:
            output(c, 'OutAlpha', MP.MP_OPACITY_MASK)
            sub = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, -150, 300)
            link(c, '', sub, 'A')
            link(vector(m, 'Through', (0.55, 0.7, 0.3, 1), 950), '', sub, 'B')   # light coming through a leaf
            output(sub, '', MP.MP_SUBSURFACE_COLOR)
    return build


m_scan = material('M_Scan', build_scan(False))
m_leaf = material('M_ScanLeaf', build_scan(True))
SCANS = MATS + '/Scan'
made, skipped = {}, 0
for aid, meshes in catalog['models'].items():
    for entry in meshes:
        mesh = unreal.load_asset(entry['mesh'])
        if not mesh:
            continue
        slots = list(mesh.static_materials)
        changed = False
        for s, path in zip(slots, entry['materials']):
            src = unreal.load_asset(path) if path else None
            if not isinstance(src, unreal.MaterialInstanceConstant) or any(k in path.lower() for k in ('glass', 'flame')):
                skipped += 1
                continue
            if path not in made:
                base = MEL.get_material_instance_texture_parameter_value(src, 'BaseColorTexture')
                norm = MEL.get_material_instance_texture_parameter_value(src, 'NormalTexture')
                rough = MEL.get_material_instance_texture_parameter_value(src, 'MetallicRoughnessTexture')
                if not base or 'T_White' in base.get_name():
                    made[path] = None
                else:
                    parent = src.get_editor_property('parent')
                    leaf = bool(parent) and any(k in parent.get_name() for k in ('Mask', 'Blend'))
                    name = 'MI_' + path.split('.')[-1]
                    mi = unreal.load_asset(f'{SCANS}/{name}') if EAL.does_asset_exist(f'{SCANS}/{name}') else AT.create_asset(name, SCANS, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
                    MEL.set_material_instance_parent(mi, m_leaf if leaf else m_scan)
                    MEL.set_material_instance_texture_parameter_value(mi, 'BaseTex', base)
                    if norm and 'T_' not in norm.get_name()[:2]:
                        MEL.set_material_instance_texture_parameter_value(mi, 'NormTex', norm)
                    if rough and 'T_White' not in rough.get_name():
                        MEL.set_material_instance_texture_parameter_value(mi, 'RoughTex', rough)
                    assert MEL.get_material_instance_texture_parameter_value(mi, 'BaseTex') == base, name
                    MEL.update_material_instance(mi)
                    assert EAL.save_loaded_asset(mi), name
                    made[path] = mi
            if made[path] and s.material_interface != made[path]:
                s.material_interface = made[path]
                changed = True
        if changed:
            mesh.set_editor_property('static_materials', slots)
            assert EAL.save_loaded_asset(mesh), entry['mesh']
print('ART scan materials:', sum(1 for v in made.values() if v), 'made,', skipped, 'slots left as imported')

extra = {'sky': m_sky.get_path_name(), 'waterTank': mi_tank.get_path_name(), 'waterSea': mi_sea.get_path_name(), 'waterPaddy': mi_paddy.get_path_name(), 'waterFalls': mi_falls.get_path_name()}
for lv, listed in listed_by_level.items():
    out = os.path.join(ART, f'l{lv}', 'gen.json')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf8') as f:
        json.dump({'meshes': listed, 'materials': {k: v.get_path_name() for k, v in slot_mats.items()}, 'extra': extra}, f, indent=1)
    print(f'ART built level {lv}:', len(listed), 'meshes ->', out)
