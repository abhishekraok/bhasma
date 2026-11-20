# Bhasma in Unreal 5.8: plan

Planning only (2026-11-19). No Unreal project exists and no game code was changed.

## Verdict

| Question | Verdict | Why |
|---|---|---|
| Copy the Shankaranarayana pipeline? | Yes, with three changes | No Blender step; gameplay is ported as code, not imported as collision; hand-made art sits beside generated content |
| Source of truth | The web game, for layout, collision, spawns and combat numbers | Exported to JSON and GLB by a dev-only `?export` page |
| Gameplay code | C++, a line-for-line port of the JS state machines | About 1,700 lines of numeric JS; text in git; runs without the editor for the bot |
| Collision | The web's 2D shapes and height function, ported. Unreal physics is not used for gameplay | Art changes can then never change how it plays |
| Rig and animation | The rig code is dropped; its data is kept | Blade paths are exported, so hits are identical before any animation exists |
| Temple | Web geometry is the grey-box, replaced zone by zone | Regional pieces (tiered roofs, serpent stones) are not stock assets |
| Kannada | Real text | UE 5.8 shapes Kannada by itself (checked in engine source); the three fonts are open-licence |
| Regression | The bot is ported with the game; three automatic checks | Same report fields on both sides |
| First milestone | Grey-box playable, about 3 to 5 days of agent work (my estimate) | Needs nothing bought |
| Money | None until final characters and animation | That is also the largest risk |

```
src/*.js ──?export──► unreal/export/*.json + *.glb ──editor Python──► generated map
                              │                                       + art map (hand-made)
                              └──► C++ game (same numbers) ◄── bot ──► JSON report
```

## How Shankaranarayana does it

`SN/` is `D:\repos\shankaranarayana-house` (main). `SNP/` is `D:\repos\shankaranarayana-photoreal` (branch `photoreal`, `c678eb4`).

| Step | What happens | Source |
|---|---|---|
| Ownership | The web app is the source of truth; the Unreal side "regenerates everything from the web model; nothing is authored there by hand" | `SN/HANDOFF.md:882-892` |
| Export | `export-scene.mjs` runs the production builders in Node with a Canvas stand-in and writes `scene.json`, `nav.json` (colliders, surfaces, ramps), `scene.bin`, textures | `SNP/blender/export-scene.mjs:1-14` |
| Via Blender | Blender builds a blockout, then `export_unreal.py` writes GLB parts grouped by surface role and 8 m cells, at most 48 material sections each | `SNP/unreal/rebuild-all.sh:18-19`, `SNP/unreal/rebuild-scene.sh:10-12`, `SNP/unreal/README.md:125-128` |
| Import | Editor Python imports each GLB, keeps source normals, turns Nanite on | `SNP/unreal/scripts/import_scene.py` (`normal_preserving_pipelines`, the Nanite loop) |
| Materials | Rebuilt from `scene.json`, because glTF import drops per-instance colours | `SNP/unreal/scripts/materials.py:1-8` |
| Level | `build_level.py` clears the map, spawns one mesh actor per part with per-triangle collision, then sky, sun, lamp lights and the player start from the export. Web metres (x, y, z) become Unreal centimetres (x, z, y) | `SNP/unreal/scripts/build_level.py:5,20-28,35-53,81-103` |
| Game code | C++ module tracked in `unreal/game/Source`, copied into the git-ignored project by `install_game.py`. Menus and HUD are C++ Slate (Unreal's code-only UI layer), so there are no hand-made assets | `SNP/unreal/README.md:42-45,90-91`, `SNP/unreal/game/Source/QuietWalk/QuietWalk.cpp:190,402` |
| Package | `build.ps1` merges main, refuses a scene older than its source (hash check), builds, runs a lighting check, then cooks a Windows build | `SNP/unreal/build.ps1:6-10,38-55`, `SNP/unreal/scripts/check_model_source.py` |
| Smoke test | `play.ps1 -Smoke` starts the packaged exe twice (`-WalkSmoke`, then a cold restart) in a throwaway user folder, 300 s limit each; passes only on exit 0 plus a fresh JSON report with `passed: true`. The checks run inside the game with real key events | `SNP/unreal/play.ps1:71-118`, `QuietWalk.cpp:1446-1456` |
| One command | `rebuild-all.sh` does merge, export, import, materials, level, package, smoke in about 15 minutes | `SNP/unreal/rebuild-all.sh:2-5,17-25` |
| Play | `play.cmd` calls `play.ps1`, which uses the package only if it is newer than content and source | `SNP/unreal/play.cmd:2`, `SNP/unreal/play.ps1:10-25` |

### What went wrong there, and the rule for Bhasma

| Problem | Source | Rule |
|---|---|---|
| Editor Python fails silently: a UV node was wired to a pin name that does not exist, so every mapped material ignored its tiling "since the start" | `SNP/PHOTOREAL-NOTES.md:326-330`, `materials.py:136-138` | Assert every connect and import |
| Settings lost on reload or stacked on rebuild: the sky lost its texture; ten exposure volumes piled up | `SNP/unreal/README.md:207-209`, `build_level.py:23-26`, `SNP/PHOTOREAL-NOTES.md:352` | Verify in a fresh process, after reload |
| The editor crashes on exit after a script has finished | `SNP/unreal/rebuild-scene.sh:16-17`, `SNP/PHOTOREAL-NOTES.md:27-28` | Judge a step by the file it wrote, not its exit code |
| Scripts keyed on web object and material names broke when the web model renamed things (four at once); the exporter replays some web calls by regex | `SN/HANDOFF.md:212-215,295-299,412-414,482` | Export data with stable ids; no name matching |
| The look did not transfer: web light changes never reach the game, colours need per-material game multipliers, emissive maps turn into white glow | `SN/HANDOFF.md:293-294,401-404` | Do not export materials or lighting; redo them in Unreal |
| Stale builds; child processes outlive a stopped shell; one Unreal job at a time | `SNP/unreal/play.ps1:10-25`, `SNP/PHOTOREAL-NOTES.md:377-380`, `SNP/unreal/rebuild-all.sh:5` | Keep the freshness checks; one build queue |
| Mesh limits: material-section cap forced 13 groups; an "Auto" setting silently dropped triangles; a water mesh became an invisible floor | `SNP/PHOTOREAL-NOTES.md:210,353`, `build_level.py:47-52` | Mostly gone here: six materials, no mesh collision |
| Scope: the game file grew to 2,016 lines with DPI, save-migration and water-recovery checks | `QuietWalk.cpp` (line count), `SNP/unreal/README.md:58-82` | Hold the first milestone to parity only |

## What stays web-side, and how it is exported

A dev-only `src/export.js`, loaded by `?export` the way `?bot` is (`src/main.js:321`), writes `unreal/export/`; a small headless-Chrome script drives it. No Node canvas stand-in is needed (Shankaranarayana needed `@napi-rs/canvas`: `SN/HANDOFF.md:898-900`).

| Data | In the web game | Export |
|---|---|---|
| Walkable shapes (8), obstacle circles and boxes, boss gate, arena | `src/level.js:78-90,215-216` | `level.json` |
| Height: noise terrain, three stair ramps, archer terrace | `src/level.js:170-196` | Sampled grid for the terrain; ramps as records |
| Spawns (15), start, homa fires (3), pickups (2), fire lights, boss trigger | `src/main.js:17-36,94,230`, `src/level.js:240-244,350,443,453,505,507` | `level.json` |
| Hints (5) and the 10 Kannada strings | `src/main.js:37-44,139,160,176,232`, `index.html:30,41,49` | `text.json` |
| Attack, roll and enemy tables | `src/player.js:9-18`, `src/enemies.js:13-57` | `combat.json` |
| Sweep tracks: per clip, the weapon base and tip, left hand and chest sampled at 60 Hz in character space | `src/rig.js:410-412,426-427,446-447` | `sweeps.json` |
| Grey-box geometry: six merged material batches plus terrain, split by zone | `src/level.js:22-63,546` | GLB from three's exporter |
| Golden grid: about 10,000 points with the web's height, walk-distance and push-out answers | `src/level.js:94-149` | `golden.json` |

Hits are a swept blade segment against a capsule (`src/player.js:286-312`, `src/enemies.js:326-349`), which is why the sweep tracks are enough to make combat exact with no animation at all.

Not exported: materials, lighting, particles, audio synthesis, HUD styling, the rig runtime. Constants written inline (stagger 0.5 s, stamina regain: `src/player.js:251-264`) are ported by hand and guarded by the bot check. One web change is needed: `SPAWNS`, `HINTS` and `AREAS` are private to `main.js` and move to a `src/data.js`.

## What is re-authored in Unreal

| Thing | First version (free, already on disk) | Final version |
|---|---|---|
| Player and 6 enemy kinds (`src/rig.js:180-216`) | Engine Mannequin, scaled and tinted per kind, box weapons | Custom: the Yakshagana crown, khanda and dhal are not stock. MetaHuman body plus modelled costume, Fab undead packs for pretas, generated or commissioned boss |
| Melee animation: 15 player clips, about 30 enemy clips (`src/anims.js:58,186`) | A: bake the web clips. The rig is a real joint hierarchy (`src/rig.js:381-448`), so each clip can be sampled onto a skeleton and retargeted | B: stock motion capture: Mixamo sword-and-shield set (free), Paragon characters (free on Fab), or a paid Fab pack. The engine itself ships only two attack montages |
| Temple kit | Exported grey-box under Unreal lighting | Scanned surfaces (laterite, granite, basalt, clay tile) on the same shapes, then modelled hero pieces: pillars, bull pavilion, lamp towers, kalyani steps, sanctum |
| Trees and grass | Exported blobs | Nanite foliage scattered by the exported walk-distance mask |
| Kannada text | Slate text with Noto Serif Kannada, Rozha One, Eczar (`package.json:13-15`; TTF files needed) | Same. Fallback: 10 PNGs rendered by the browser |
| Fire, embers, ash, smoke | Point lights only | Niagara (Unreal's particle system), volumetric fog |
| Audio | The web's synthesized cues rendered to WAV | Recordings (conch, bell, chenda) |

Kannada check: UE 5.8 sends U+0C80 to U+0CFF through full HarfBuzz shaping automatically (`I:\Epic\UE_5.8\Engine\Source\Runtime\SlateCore\Private\Fonts\SlateTextShaper.cpp:209-210,273`). Keep letter spacing at zero, as the web does (`src/style.css:91-92`).

Whichever animation source is used, playback is slaved to game time through a retime map: per clip, which source frames mean "wind-up ends", "hit ends", "clip ends". A 0.19 s wind-up stays 0.19 s.

## How the gameplay ports

- **C++, tracked as text**, installed into the generated project by script, as Shankaranarayana does (`SNP/unreal/README.md:42-45`).
- **Sim core**: plain C++ classes mirroring `player.js`, `enemies.js`, the collision half of `level.js`, `camera.js` and the flow in `main.js`, on a fixed 60 Hz step, reading the exported JSON. It does not depend on an Unreal world, so the bot can run it headless.
- **Unreal is the view**: each frame actors are placed from sim state and animation time is set from sim time. Hit-stop (`src/main.js:205`) and the boss's 1.14× speed-up (`src/enemies.js:422`) then need no extra work.
- **Why not Blueprint**: Blueprints are binary files that agents cannot diff or review; the JS maps line for line to C++; the bot needs the game outside the editor; the C++ toolchain already works here (Shankaranarayana's `QuietWalk.exe` was built on this machine on 2026-10-11).
- **Not used**: Unreal's character movement, ability system, StateTree AI, or animation-notify hit traces (what the engine's own Combat template does: `I:\Epic\UE_5.8\Templates\TP_ThirdPerson\Source\TP_ThirdPerson\Variant_Combat\Animation\AnimNotify_DoAttackTrace.h`). They make animation assets own the timing, and the web tables stop being the truth.
- **Assets only where unavoidable**: one small animation blueprint, particle systems, materials.
- **Input**: raw key and gamepad polling as Shankaranarayana does (`QuietWalk.cpp:1087-1105`), into the same virtual-input struct the bot writes (`src/input.js:74-76`, `src/bot.js:25-26`).

## Bot and regression checks

| Check | What | Pass |
|---|---|---|
| 1. Data parity, seconds | C++ height, walk-distance and push-out against `golden.json`; export hashes fresh (as `check_model_source.py` does) | Exact to 1e-4 |
| 2. Bot parity, headless | `bot.js` ported with the sim; 20 runs per skill on web and Unreal; compare the `botBrief` fields (`src/bot.js:250-256`): finishes, deaths, section times, boss attempts, hits by attacker | Within the web's own run-to-run spread; stuck, NaN and out-of-bounds all zero |
| 3. Packaged smoke | Packaged exe with a `-BhasmaSmoke` flag: the bot plays from the last fire to the boss (`src/bot.js:232-238`) with rendering on; JSON report, exit code, time limit and throwaway user folder as in `SNP/unreal/play.ps1:71-118` | `passed: true`, exit 0, frame time reported |
| 4. Look, by eye | Fixed camera captures per zone, web beside Unreal (as `SNP/unreal/README.md:110-118`); attack contact sheets (`src/bot.js:263-289`) | Blade is where the sweep track says during the hit window |

Exact frame-by-frame parity is not a goal: enemy AI uses unseeded randomness (`src/enemies.js:11`) and float differences diverge.

## Milestones

Durations are my estimates.

| | Milestone | Done means | Size |
|---|---|---|---|
| M0 | Export and baseline, web side | `git init`; `data.js`, `export.js`; files in `unreal/export/`; bot baseline for three skills | 1 day |
| M1 | **Grey-box playable** | Project made by script; sim core; web geometry under Unreal lighting; Mannequins with drawn blades; fire lights; HUD with Kannada; gamepad; checks 1 to 3 green; packaged; the owner plays start to boss on a controller | 3 to 5 days |
| M2 | Animated characters | Mannequin with baked web clips (Mixamo if the bake retargets badly, one-day limit); retime map; contact sheets | 1 week |
| M3 | Light and effects: the 4090 pass | Hardware ray-traced Lumen (Unreal's global illumination), moon and fog, shadowed fires, particles, sanctum water, Nanite grass, audio; 4K frame-time report | 1 week |
| M4 | Art, zone by zone | Surfaces, then hero pieces, then player and boss, then the other enemies. Collision never changes, so check 2 stays green | Open-ended |

## Risks

1. **Animation is the weak joint.** Retargeting and the animation blueprint are editor work on binary assets, and stock motion capture will not read like the hand-keyed telegraphs. Sweep tracks keep hits correct regardless.
2. **Hand-made assets break "regenerate everything".** Shankaranarayana's level script deletes every actor on rebuild (`build_level.py:20-26`) and all its content is disposable. Bhasma needs a generated map and a separate art map, and the art needs a backup.
3. **Feel drift** from the fixed step, hand-ported constants and the camera. Check 2 plus one owner playtest at M1.
4. **Editor scripting fragility and scope creep**, as in the table above. Reuse Shankaranarayana's working scripts as the reference for 5.8 Python calls; I have not checked those API names myself.
5. **Machine contention**: one Unreal job at a time (`SNP/unreal/rebuild-all.sh:5`), and other sessions build here too.
6. **Licences**: Fab, Megascans, Paragon and MetaHuman content is Unreal-only and must stay out of a public repo.

## Open decisions for the owner

1. **Go or wait**: start M0 and M1 now, or park this?
2. **Look**: stylised (keep the faceted shapes, relit; M3 is nearly the end) or realistic (M4; months or money). Suggest deciding after seeing M3.
3. **Animation source for M2**: bake the web clips (suggested first), Mixamo, or a paid Fab pack.
4. **Final characters**: who makes the player and Dhūmrākṣa: bought and modified, generated, or commissioned, and at what budget. Not needed before M4.
5. **Where tuning happens after M1**: suggest the web stays the place to change layout and numbers through M3.
6. **Repo and disk**: `D:\Codex\bhasma` is not a git repo today. Suggest `git init` there and the project under `bhasma\unreal\` (D: has 483 GB free; Shankaranarayana's project is 8.8 GB plus a 1.4 GB package).
7. **Megascans**: check in Fab whether your Epic account holds the Megascans library. As far as I know the free claim ended with 2024; otherwise surfaces are bought one by one.
8. **Saves and settings**: the web game has neither (the checkpoint lives in memory: `src/main.js:68,140`). Skip for M1?

Nothing needs buying for M0 to M3.
