"""Imports the CC0 scans (unreal/art-src/polyhaven, fetched by unreal/art/fetch_assets.py) into /Game/Art.

    UnrealEditor-Cmd <uproject> -run=pythonscript -script=<absolute path>/build_art.py [-BhArtOnly=textures|models] -unattended -nosplash

Writes Content/Bhasma/art/catalog.json: every texture set and every mesh with its size, for the scripts that
build materials and place things. Judge the step by that file. Imports already in /Game/Art are kept unless
their source file is newer (delete Content/Art to start over).
"""
import json
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.normpath(os.path.join(HERE, '..', 'art'))
SRC = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'polyhaven'))
OUT = os.path.normpath(os.path.join(HERE, '..', 'Bhasma', 'Content', 'Bhasma', 'art', 'catalog.json'))
AT = unreal.AssetToolsHelpers.get_asset_tools()
EAL = unreal.EditorAssetLibrary
MANIFEST = json.load(open(os.path.join(ART, 'assets.json'), encoding='utf8'))
ONLY = None
for token in unreal.SystemLibrary.get_command_line().split():
    if token.lower().startswith('-bhartonly='):
        ONLY = token.split('=', 1)[1].lower()
catalog = json.load(open(OUT, encoding='utf8')) if os.path.exists(OUT) else {}
catalog.setdefault('textures', {})
catalog.setdefault('models', {})

TC = unreal.TextureCompressionSettings
TG = unreal.TextureGroup
KINDS = {  # map suffix -> (key, sRGB, compression, group)
    '_diff_': ('diff', True, TC.TC_DEFAULT, TG.TEXTUREGROUP_WORLD),
    '_nor_dx_': ('nor', False, TC.TC_NORMALMAP, TG.TEXTUREGROUP_WORLD_NORMAL_MAP),
    '_arm_': ('arm', False, TC.TC_MASKS, TG.TEXTUREGROUP_WORLD_SPECULAR),
    '_disp_': ('disp', False, TC.TC_ALPHA, TG.TEXTUREGROUP_WORLD),
}


def task(filename, destination, options=None):
    t = unreal.AssetImportTask()
    t.filename = filename
    t.destination_path = destination
    t.automated = True
    t.replace_existing = True
    t.save = True
    if options:
        t.options = options
    return t


# ---------------- textures ----------------
def textures():
    tasks, wanted = [], []
    for aid in MANIFEST['textures']['ids']:
        folder = os.path.join(SRC, 'textures', aid)
        assert os.path.isdir(folder), f'Missing {folder}: run unreal/art/fetch_assets.py'
        for f in sorted(os.listdir(folder)):
            kind = next((k for k in KINDS if k in f), None)
            if not kind or not f.lower().endswith('.jpg'):
                continue
            dest = f'/Game/Art/Tex/{aid}'
            path = f'{dest}/{os.path.splitext(f)[0]}'
            wanted.append((aid, kind, path))
            if not EAL.does_asset_exist(path):
                tasks.append(task(os.path.join(folder, f), dest))
    print('ART textures to import:', len(tasks), 'of', len(wanted))
    if tasks:
        AT.import_asset_tasks(tasks)
    for aid, kind, path in wanted:
        tex = unreal.load_asset(path)
        assert isinstance(tex, unreal.Texture2D), f'texture did not import: {path}'
        key, srgb, comp, group = KINDS[kind]
        if tex.get_editor_property('srgb') != srgb or tex.get_editor_property('compression_settings') != comp or tex.get_editor_property('lod_group') != group:
            tex.modify()
            tex.set_editor_property('srgb', srgb)
            tex.set_editor_property('compression_settings', comp)
            tex.set_editor_property('lod_group', group)
            assert EAL.save_loaded_asset(tex), path
        catalog['textures'].setdefault(aid, {})[key] = tex.get_path_name()
    for aid in MANIFEST['textures']['ids']:
        have = catalog['textures'].get(aid, {})
        assert 'diff' in have and 'nor' in have and 'arm' in have, f'{aid}: incomplete texture set {list(have)}'


# ---------------- models ----------------
def pipelines():
    stack = unreal.InterchangePipelineStackOverride()
    source = unreal.load_asset('/Interchange/Pipelines/DefaultGLTFAssetsPipeline.DefaultGLTFAssetsPipeline')
    gltf = unreal.load_asset('/Interchange/Pipelines/DefaultGLTFPipeline.DefaultGLTFPipeline')
    assert isinstance(source, unreal.InterchangeGenericAssetsPipeline) and gltf, 'Missing UE glTF pipelines'
    assets = unreal.SystemLibrary.duplicate_object(source, stack, 'BhasmaArtGLTFAssets')
    assets.set_editor_property('use_source_name_for_asset', True)
    assets.set_editor_property('scene_name_sub_folder', False)
    assets.set_editor_property('asset_type_sub_folders', True)
    assets.set_editor_property('reimport_strategy', unreal.ReimportStrategyFlags.APPLY_PIPELINE_PROPERTIES)
    stack.add_pipeline(assets)
    stack.add_pipeline(gltf)
    return stack, assets, gltf


def nanite(mesh, foliage):
    sub = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    ns = mesh.get_editor_property('nanite_settings')
    if ns.get_editor_property('enabled'):
        return True
    ns.set_editor_property('enabled', True)
    if foliage:  # thin leaf cards vanish with distance unless their area is kept
        try:
            ns.set_editor_property('shape_preservation', unreal.NaniteShapePreservation.PRESERVE_AREA)
        except Exception as ex:  # older or newer name
            print('ART nanite: no shape_preservation:', ex)
    sub.set_nanite_settings(mesh, ns, True)
    return mesh.get_editor_property('nanite_settings').get_editor_property('enabled')


def models():
    keep = pipelines()
    ids = MANIFEST['models']['ids']
    todo = []
    for aid in ids:
        folder = os.path.join(SRC, 'models', aid)
        gltfs = [f for f in os.listdir(folder) if f.lower().endswith('.gltf')] if os.path.isdir(folder) else []
        assert len(gltfs) == 1, f'{aid}: expected one .gltf in {folder}'
        if aid in catalog['models'] and all(EAL.does_asset_exist(m['mesh']) for m in catalog['models'][aid]) and catalog['models'][aid]:
            continue
        todo.append((aid, task(os.path.join(folder, gltfs[0]), f'/Game/Art/PH/{aid}', keep[0])))
    print('ART models to import:', len(todo), 'of', len(ids))
    for n, (aid, t) in enumerate(todo):  # one at a time: a failure names its model, and the catalogue is saved as it grows
        AT.import_asset_tasks([t])
        meshes = [unreal.load_asset(p) for p in t.imported_object_paths]
        meshes = [m for m in meshes if isinstance(m, unreal.StaticMesh)]
        if not meshes:
            print('ART FAILED', aid, list(t.imported_object_paths))
            continue
        entry = []
        for mesh in meshes:
            tris = mesh.get_num_triangles(0)
            mats = [str(s.material_interface.get_path_name()) if s.material_interface else '' for s in mesh.static_materials]
            foliage = any(k in aid for k in ('tree', 'fern', 'shrub', 'grass', 'plant', 'calathea', 'anthurium', 'pachira', 'searsia', 'moss', 'nettle', 'periwinkle', 'jacaranda'))
            is_nanite = nanite(mesh, foliage) if tris >= 3000 else False
            EAL.save_loaded_asset(mesh)
            b = mesh.get_bounding_box()
            entry.append({'mesh': mesh.get_path_name(), 'tris': tris, 'nanite': bool(is_nanite), 'materials': mats,
                          'boundsCm': [[b.min.x, b.min.y, b.min.z], [b.max.x, b.max.y, b.max.z]]})
        catalog['models'][aid] = entry
        save()
        print('ART model %d/%d %s: %d meshes, %d tris' % (n + 1, len(todo), aid, len(entry), sum(e['tris'] for e in entry)))


def save():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf8') as f:
        json.dump(catalog, f, indent=1)


if ONLY in (None, 'textures'):
    textures()
    save()
if ONLY in (None, 'models'):
    models()
    save()
missing = [a for a in MANIFEST['models']['ids'] if not catalog['models'].get(a)] if ONLY in (None, 'models') else []
catalog['complete'] = not missing
save()
print('ART built: %d texture sets, %d models, missing %s -> %s' % (len(catalog['textures']), len(catalog['models']), missing, OUT))
