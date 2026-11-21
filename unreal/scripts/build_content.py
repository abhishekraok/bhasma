"""Imports the grey-box meshes and makes the three materials the game needs.

    UnrealEditor-Cmd <uproject> -run=pythonscript -script=<absolute path>/build_content.py -unattended -nosplash

Run it after `npm run export` and after the editor module is built. It writes Content/Bhasma/assets.json, the
list of meshes the game loads for each level; judge the step by that file, not by the editor's exit code.
Every connect and import is asserted: editor Python otherwise fails without a word.
Meshes go to /Game/Scene/L<level>/<part>; unreal/build.ps1 empties /Game/Scene first, so nothing stale is cooked.
"""
import json
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
EXPORT = os.path.normpath(os.path.join(HERE, '..', 'export'))
OUT = os.path.normpath(os.path.join(HERE, '..', 'Bhasma', 'Content', 'Bhasma', 'assets.json'))
AT = unreal.AssetToolsHelpers.get_asset_tools()
MEL = unreal.MaterialEditingLibrary
EAL = unreal.EditorAssetLibrary
MATERIALS = '/Game/BhMaterials'
LEVELS = json.load(open(os.path.join(EXPORT, 'manifest.json'), encoding='utf8'))['levels']
# every part of every level, each remembering its level
parts = [dict(p, level=n) for n in LEVELS for p in json.load(open(os.path.join(EXPORT, f'l{n}', 'parts.json'), encoding='utf8'))]
if os.path.exists(OUT):
    os.remove(OUT)


# ---------------- materials ----------------
def link(a, pin_out, b, pin_in):
    assert MEL.connect_material_expressions(a, pin_out, b, pin_in), f'connect {a.get_name()} -> {b.get_name()}.{pin_in}'


def output(a, prop):
    assert MEL.connect_material_property(a, '', prop), f'connect {a.get_name()} -> {prop}'


def scalar(m, name, value, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -700, y)
    e.set_editor_property('parameter_name', name)
    e.set_editor_property('default_value', value)
    return e


def vector(m, name, value, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, -700, y)
    e.set_editor_property('parameter_name', name)
    e.set_editor_property('default_value', unreal.LinearColor(*value))
    return e


def material(name, build):
    path = f'{MATERIALS}/{name}'
    m = unreal.load_asset(path) if EAL.does_asset_exist(path) else AT.create_asset(name, MATERIALS, unreal.Material, unreal.MaterialFactoryNew())
    assert m, name
    m.modify()
    # UE 5.8 delete_all_material_expressions can leave nodes behind; delete a snapshot instead.
    for expression in list(MEL.get_material_expressions(m)):
        MEL.delete_material_expression(m, expression)
    assert MEL.get_num_material_expressions(m) == 0, name
    build(m)
    m.set_editor_property('used_with_nanite', True)  # the importer builds Nanite meshes; unflagged, a packaged game draws them grey
    MEL.recompile_material(m)
    assert EAL.save_loaded_asset(m), name
    return m


def vertex_colour(m):
    # The exponent is a hook for look-dev (-BhGamma=): the imported colours are already linear, so it stays 1.
    colour = MEL.create_material_expression(m, unreal.MaterialExpressionVertexColor, -900, 0)
    power = MEL.create_material_expression(m, unreal.MaterialExpressionPower, -450, 0)
    link(colour, '', power, 'Base')
    link(scalar(m, 'VertexGamma', 1.0, 200), '', power, 'Exp')
    return power


def build_vertex(m):
    output(vertex_colour(m), unreal.MaterialProperty.MP_BASE_COLOR)
    output(scalar(m, 'Roughness', 0.92, 400), unreal.MaterialProperty.MP_ROUGHNESS)


def build_backdrop(m):  # the far temple and hills: flat dark shapes that take no light
    m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
    output(vertex_colour(m), unreal.MaterialProperty.MP_EMISSIVE_COLOR)


def build_solid(m):  # stand-in figures, props and fire glows; colour, glow and roughness set per instance
    output(vector(m, 'Color', (0.5, 0.5, 0.5, 1.0), 0), unreal.MaterialProperty.MP_BASE_COLOR)
    output(vector(m, 'Glow', (0.0, 0.0, 0.0, 1.0), 250), unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    output(scalar(m, 'Roughness', 0.85, 500), unreal.MaterialProperty.MP_ROUGHNESS)


vertex = material('M_Vertex', build_vertex)
backdrop = material('M_Backdrop', build_backdrop)
solid = material('M_Solid', build_solid)


# ---------------- meshes ----------------
def pipelines():
    # UE 5.8 takes this wrapper from AssetImportTask.options; keep the engine's glTF pipeline second.
    # Source normals are kept: the meshes are flat-shaded on purpose.
    stack = unreal.InterchangePipelineStackOverride()
    source = unreal.load_asset('/Interchange/Pipelines/DefaultGLTFAssetsPipeline.DefaultGLTFAssetsPipeline')
    gltf = unreal.load_asset('/Interchange/Pipelines/DefaultGLTFPipeline.DefaultGLTFPipeline')
    assert isinstance(source, unreal.InterchangeGenericAssetsPipeline) and gltf, 'Missing UE glTF pipelines'
    assets = unreal.SystemLibrary.duplicate_object(source, stack, 'BhasmaGLTFAssets')
    assets.set_editor_property('use_source_name_for_asset', True)
    assets.set_editor_property('scene_name_sub_folder', True)
    assets.set_editor_property('asset_type_sub_folders', True)
    assets.set_editor_property('reimport_strategy', unreal.ReimportStrategyFlags.APPLY_PIPELINE_PROPERTIES)
    common = assets.get_editor_property('common_meshes_properties')
    common.set_editor_property('recompute_normals', False)
    common.set_editor_property('recompute_tangents', True)
    stack.add_pipeline(assets)
    stack.add_pipeline(gltf)
    return stack, assets, gltf  # keep the transient objects alive through the import


keep = pipelines()
tasks = []
for part in parts:
    source = os.path.join(EXPORT, f"l{part['level']}", part['file'])
    assert os.path.isfile(source), f'Missing {source}: run `npm run export`'
    t = unreal.AssetImportTask()
    t.filename = source
    t.destination_path = f"/Game/Scene/L{part['level']}/{part['name']}"
    t.automated = True
    t.replace_existing = True
    t.save = True
    t.options = keep[0]
    tasks.append(t)
AT.import_asset_tasks(tasks)

listed = {str(n): [] for n in LEVELS}
for part, t in zip(parts, tasks):
    meshes = [p for p in t.imported_object_paths if isinstance(unreal.load_asset(p), unreal.StaticMesh)]
    assert len(meshes) == 1, f"level {part['level']} {part['name']}: expected one static mesh, got {list(t.imported_object_paths)}"
    mesh = unreal.load_asset(meshes[0])
    slots = list(mesh.static_materials)
    assert slots, part['name']
    for slot in slots:
        slot.material_interface = backdrop if part['kind'] == 'backdrop' else vertex
    mesh.set_editor_property('static_materials', slots)
    assert EAL.save_loaded_asset(mesh), part['name']
    bounds = mesh.get_bounding_box()
    listed[str(part['level'])].append({'name': part['name'], 'kind': part['kind'], 'zone': part['zone'], 'asset': mesh.get_path_name(), 'triangles': part['triangles'],
                                       'boundsCm': [[bounds.min.x, bounds.min.y, bounds.min.z], [bounds.max.x, bounds.max.y, bounds.max.z]]})
    print('MESH', part['level'], part['name'], mesh.get_path_name(), bounds.min, bounds.max)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf8') as f:
    json.dump({'levels': listed, 'materials': [m.get_path_name() for m in (vertex, backdrop, solid)]}, f, indent=1)
print('CONTENT built', len(parts), 'meshes ->', OUT)
