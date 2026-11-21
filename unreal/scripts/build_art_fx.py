"""The particle materials of the art pass (flames and glowing points; smoke and dust), for BhFx.cpp.

    unreal/art.ps1 build_art_fx

Each particle is one instance of a plane; its colour, alpha, age, seed and kind arrive as per-instance data.
Writes Content/Bhasma/art/fx.json when both materials are saved.
"""
import json
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'Bhasma', 'Content', 'Bhasma', 'art', 'fx.json'))
AT = unreal.AssetToolsHelpers.get_asset_tools()
MEL = unreal.MaterialEditingLibrary
EAL = unreal.EditorAssetLibrary
MATS = '/Game/Art/Mat'
MP = unreal.MaterialProperty
CM = unreal.CustomMaterialOutputType
if os.path.exists(OUT):
    os.remove(OUT)

NOISE = '''
struct FN {
  float h(float2 p) { return frac(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
  float n(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3.0 - 2.0 * f); return lerp(lerp(h(i), h(i + float2(1, 0)), f.x), lerp(h(i + float2(0, 1)), h(i + float2(1, 1)), f.x), f.y); }
};
FN nz;
float2 p = UV * 2.0 - 1.0;
float r = length(p);
'''
ADD = NOISE + '''
float dotShape = saturate(1.0 - r); dotShape *= dotShape;
// a flame: wide at the foot, licking to a point, eaten away by noise that climbs
float up = lerp(UV.y, 1.0 - UV.y, VFlip);
float w = lerp(0.9, 0.06, pow(up, 0.75));
float body = saturate(1.0 - abs(p.x) / max(w, 0.001)) * smoothstep(0.0, 0.14, up) * (1.0 - smoothstep(0.7, 1.0, up));
float t = Time * 1.7 + Seed * 31.0;
float n1 = nz.n(float2(UV.x * 3.0 + Seed * 17.0, up * 2.6 - t));
float n2 = nz.n(float2(UV.x * 7.0 - Seed * 9.0, up * 6.0 - t * 1.9));
float flame = saturate((body * (0.5 + 0.95 * n1) + body * n2 * 0.35 - 0.16 - Age * 0.22) * 3.0);
float core = saturate(flame * 1.7 - 0.7);
float3 lit = C * flame + C * float3(0.7, 0.55, 0.3) * core;
return lerp(C * dotShape, lit, saturate(Flame)) * A;
'''
SMOKE = NOISE + '''
float soft = saturate(1.0 - r);
float n1 = nz.n(UV * 2.5 + Seed * 23.0 + float2(0.0, Time * 0.25));
float n2 = nz.n(UV * 6.0 - Seed * 7.0 - float2(Time * 0.2, 0.0));
OutAlpha = saturate(soft * (0.55 + 0.9 * n1) * (0.75 + 0.5 * n2) * 1.6 - 0.12) * A;
return C;
'''


def link(a, pin_out, b, pin_in):
    assert MEL.connect_material_expressions(a, pin_out, b, pin_in), f'connect {a.get_name()}.{pin_out} -> {b.get_name()}.{pin_in}'


def build(name, code, outputs, setup, wire):
    path = f'{MATS}/{name}'
    m = unreal.load_asset(path) if EAL.does_asset_exist(path) else AT.create_asset(name, MATS, unreal.Material, unreal.MaterialFactoryNew())
    assert m, name
    m.modify()
    for e in list(MEL.get_material_expressions(m)):
        MEL.delete_material_expression(m, e)
    setup(m)
    names = ['UV', 'Time', 'C', 'A', 'Age', 'Seed', 'Flame', 'VFlip']
    c = MEL.create_material_expression(m, unreal.MaterialExpressionCustom, -400, 0)
    c.set_editor_property('code', code)
    c.set_editor_property('output_type', CM.CMOT_FLOAT3)
    ins = []
    for n in names:
        i = unreal.CustomInput()
        i.set_editor_property('input_name', n)
        ins.append(i)
    c.set_editor_property('inputs', ins)
    outs = []
    for n, t in outputs:
        o = unreal.CustomOutput()
        o.set_editor_property('output_name', n)
        o.set_editor_property('output_type', t)
        outs.append(o)
    c.set_editor_property('additional_outputs', outs)
    link(MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -900, -300), '', c, 'UV')
    link(MEL.create_material_expression(m, unreal.MaterialExpressionTime, -900, -200), '', c, 'Time')
    col = MEL.create_material_expression(m, unreal.MaterialExpressionPerInstanceCustomData3Vector, -900, -100)
    col.set_editor_property('data_index', 0)
    link(col, '', c, 'C')
    for k, n in enumerate(('A', 'Age', 'Seed', 'Flame')):
        e = MEL.create_material_expression(m, unreal.MaterialExpressionPerInstanceCustomData, -900, 50 + k * 100)
        e.set_editor_property('data_index', 3 + k)
        link(e, '', c, n)
    flip = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -900, 500)
    flip.set_editor_property('parameter_name', 'VFlip')
    flip.set_editor_property('default_value', 1.0)
    link(flip, '', c, 'VFlip')
    wire(m, c)
    m.set_editor_property('used_with_instanced_static_meshes', True)
    MEL.recompile_material(m)
    assert EAL.save_loaded_asset(m), name
    print('ART material', name)
    return m


def setup_add(m):
    m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_ADDITIVE)
    m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
    m.set_editor_property('two_sided', True)


def wire_add(m, c):
    assert MEL.connect_material_property(c, '', MP.MP_EMISSIVE_COLOR)


def setup_smoke(m):
    m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT)
    m.set_editor_property('two_sided', True)
    m.set_editor_property('translucency_lighting_mode', unreal.TranslucencyLightingMode.TLM_VOLUMETRIC_NON_DIRECTIONAL)


def wire_smoke(m, c):
    assert MEL.connect_material_property(c, '', MP.MP_BASE_COLOR)
    assert MEL.connect_material_property(c, 'OutAlpha', MP.MP_OPACITY)
    one = MEL.create_material_expression(m, unreal.MaterialExpressionConstant, -150, 300)
    one.set_editor_property('r', 1.0)
    assert MEL.connect_material_property(one, '', MP.MP_ROUGHNESS)


def build_trail():
    # the streak of a blade: a ribbon whose colour and fade are in its vertices
    path = f'{MATS}/M_Trail'
    m = unreal.load_asset(path) if EAL.does_asset_exist(path) else AT.create_asset('M_Trail', MATS, unreal.Material, unreal.MaterialFactoryNew())
    m.modify()
    for e in list(MEL.get_material_expressions(m)):
        MEL.delete_material_expression(m, e)
    m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_ADDITIVE)
    m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
    m.set_editor_property('two_sided', True)
    vc = MEL.create_material_expression(m, unreal.MaterialExpressionVertexColor, -500, 0)
    mul = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, -250, 0)
    link(vc, '', mul, 'A')
    link(vc, 'A', mul, 'B')
    assert MEL.connect_material_property(mul, '', MP.MP_EMISSIVE_COLOR)
    MEL.recompile_material(m)
    assert EAL.save_loaded_asset(m)
    print('ART material M_Trail')
    return m


build_trail()
a = build('M_FxAdd', ADD, [], setup_add, wire_add)
s = build('M_FxSmoke', SMOKE, [('OutAlpha', CM.CMOT_FLOAT1)], setup_smoke, wire_smoke)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({'add': a.get_path_name(), 'smoke': s.get_path_name()}, open(OUT, 'w', encoding='utf8'))
print('ART built fx materials ->', OUT)
