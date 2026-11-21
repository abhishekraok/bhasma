"""The web game's characters as skeletal meshes: imports unreal/export/char_<kind>.glb into /Game/Art/Chars/<kind> and
gives each material slot an instance of M_Char with the colour the web game uses.

    unreal/art.ps1 build_art_chars

Writes Content/Bhasma/art/chars.json (kind -> skeletal mesh); judge the step by that file.
"""
import json
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
EXPORT = os.path.normpath(os.path.join(HERE, '..', 'export'))
ART = os.path.normpath(os.path.join(HERE, '..', 'Bhasma', 'Content', 'Bhasma', 'art'))
OUT = os.path.join(ART, 'chars.json')
AT = unreal.AssetToolsHelpers.get_asset_tools()
MEL = unreal.MaterialEditingLibrary
EAL = unreal.EditorAssetLibrary
MATS = '/Game/Art/Mat'
MP = unreal.MaterialProperty
if os.path.exists(OUT):
    os.remove(OUT)


def link_out(a, prop):
    assert MEL.connect_material_property(a, '', prop), f'connect {a.get_name()} -> {prop}'


def param(m, cls, name, value, y):
    e = MEL.create_material_expression(m, cls, -500, y)
    e.set_editor_property('parameter_name', name)
    e.set_editor_property('default_value', value)
    return e


def build_char():
    path = f'{MATS}/M_Char'
    m = unreal.load_asset(path) if EAL.does_asset_exist(path) else AT.create_asset('M_Char', MATS, unreal.Material, unreal.MaterialFactoryNew())
    m.modify()
    for e in list(MEL.get_material_expressions(m)):
        MEL.delete_material_expression(m, e)
    m.set_editor_property('two_sided', True)   # cloth is a single sheet
    link_out(param(m, unreal.MaterialExpressionVectorParameter, 'Color', unreal.LinearColor(0.5, 0.5, 0.5, 1), 0), MP.MP_BASE_COLOR)
    link_out(param(m, unreal.MaterialExpressionScalarParameter, 'Roughness', 0.8, 250), MP.MP_ROUGHNESS)
    link_out(param(m, unreal.MaterialExpressionScalarParameter, 'Metal', 0.0, 350), MP.MP_METALLIC)
    link_out(param(m, unreal.MaterialExpressionVectorParameter, 'Glow', unreal.LinearColor(0, 0, 0, 1), 450), MP.MP_EMISSIVE_COLOR)
    m.set_editor_property('used_with_skeletal_mesh', True)
    MEL.recompile_material(m)
    assert EAL.save_loaded_asset(m)
    return m


m_char = build_char()


def pipelines():
    stack = unreal.InterchangePipelineStackOverride()
    source = unreal.load_asset('/Interchange/Pipelines/DefaultGLTFAssetsPipeline.DefaultGLTFAssetsPipeline')
    gltf = unreal.load_asset('/Interchange/Pipelines/DefaultGLTFPipeline.DefaultGLTFPipeline')
    assert isinstance(source, unreal.InterchangeGenericAssetsPipeline) and gltf, 'Missing UE glTF pipelines'
    assets = unreal.SystemLibrary.duplicate_object(source, stack, 'BhasmaCharGLTFAssets')
    assets.set_editor_property('use_source_name_for_asset', True)
    assets.set_editor_property('scene_name_sub_folder', False)
    assets.set_editor_property('asset_type_sub_folders', True)
    assets.set_editor_property('reimport_strategy', unreal.ReimportStrategyFlags.APPLY_PIPELINE_PROPERTIES)
    stack.add_pipeline(assets)
    stack.add_pipeline(gltf)
    return stack, assets, gltf


keep = pipelines()
listed = {}
for f in sorted(os.listdir(EXPORT)):
    if not (f.startswith('char_') and f.endswith('.glb')):
        continue
    kind = f[5:-4]
    t = unreal.AssetImportTask()
    t.filename = os.path.join(EXPORT, f)
    t.destination_path = f'/Game/Art/Chars/{kind}'
    t.automated = True
    t.replace_existing = True
    t.save = True
    t.options = keep[0]
    AT.import_asset_tasks([t])
    loaded = [unreal.load_asset(p) for p in t.imported_object_paths]
    meshes = [x for x in loaded if isinstance(x, unreal.SkeletalMesh)]
    assert len(meshes) == 1, f'{kind}: expected one skeletal mesh, got {list(t.imported_object_paths)}'
    sk = meshes[0]
    mats = list(sk.get_editor_property('materials'))
    names = []
    for s in mats:
        slot = str(s.get_editor_property('material_slot_name'))
        src = s.get_editor_property('material_interface')
        colour, rough, metal = unreal.LinearColor(0.5, 0.5, 0.5, 1), 0.8, 0.0
        if isinstance(src, unreal.MaterialInstanceConstant):
            colour = MEL.get_material_instance_vector_parameter_value(src, 'BaseColorFactor')
            rough = MEL.get_material_instance_scalar_parameter_value(src, 'RoughnessFactor')
            metal = MEL.get_material_instance_scalar_parameter_value(src, 'MetallicFactor')
        name = f'MI_{kind}_{slot}'
        path = f'{MATS}/Chars/{name}'
        mi = unreal.load_asset(path) if EAL.does_asset_exist(path) else AT.create_asset(name, f'{MATS}/Chars', unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
        MEL.set_material_instance_parent(mi, m_char)
        MEL.set_material_instance_vector_parameter_value(mi, 'Color', colour)
        MEL.set_material_instance_scalar_parameter_value(mi, 'Roughness', rough if slot != 'eye' else 0.3)
        MEL.set_material_instance_scalar_parameter_value(mi, 'Metal', metal)
        if slot == 'eye':   # the eyes burn
            MEL.set_material_instance_vector_parameter_value(mi, 'Glow', unreal.LinearColor(colour.r * 30, colour.g * 30, colour.b * 30, 1))
        MEL.update_material_instance(mi)
        assert EAL.save_loaded_asset(mi), name
        s.set_editor_property('material_interface', mi)
        names.append(slot)
    sk.set_editor_property('materials', mats)
    assert EAL.save_loaded_asset(sk), kind
    skeleton = sk.get_editor_property('skeleton')
    listed[kind] = {'mesh': sk.get_path_name(), 'slots': names}
    print('ART char', kind, names, 'skeleton', skeleton.get_name() if skeleton else None)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf8') as f:
    json.dump(listed, f, indent=1)
print('ART built characters:', len(listed), '->', OUT)
