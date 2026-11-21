"""The web game's sounds: imports unreal/export/snd_*.wav (rendered by its own synthesiser at export) into /Game/Art/Audio.
Beds and music loop.

    unreal/art.ps1 build_art_audio

Writes Content/Bhasma/art/audio.json (name -> sound); judge the step by that file.
"""
import json
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
EXPORT = os.path.normpath(os.path.join(HERE, '..', 'export'))
OUT = os.path.normpath(os.path.join(HERE, '..', 'Bhasma', 'Content', 'Bhasma', 'art', 'audio.json'))
AT = unreal.AssetToolsHelpers.get_asset_tools()
EAL = unreal.EditorAssetLibrary
if os.path.exists(OUT):
    os.remove(OUT)

files = sorted(f for f in os.listdir(EXPORT) if f.startswith('snd_') and f.endswith('.wav'))
assert files, 'no snd_*.wav in unreal/export: run `npm run export`'
tasks = []
for f in files:
    t = unreal.AssetImportTask()
    t.filename = os.path.join(EXPORT, f)
    t.destination_path = '/Game/Art/Audio'
    t.automated = True
    t.replace_existing = True
    t.save = True
    tasks.append(t)
AT.import_asset_tasks(tasks)
listed = {}
for f in files:
    name = os.path.splitext(f)[0]
    wave = unreal.load_asset('/Game/Art/Audio/' + name)
    assert isinstance(wave, unreal.SoundWave), f'{f} did not import'
    loop = name.startswith(('snd_amb_', 'snd_fire', 'snd_music_'))
    if wave.get_editor_property('looping') != loop:
        wave.set_editor_property('looping', loop)
        EAL.save_loaded_asset(wave)
    listed[name[4:]] = wave.get_path_name()
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(listed, open(OUT, 'w', encoding='utf8'), indent=1)
print('ART built audio:', len(listed), 'sounds ->', OUT)
