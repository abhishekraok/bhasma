# Bhasma in Unreal: the art pass

Started 2026-11-21 at the owner's request: "give Unreal a fair chance, build one level to the best of your ability. M4 and beyond. Don't be limited by the web version." The decision to pause or go on with Unreal waits for this result.

![The web game beside the packaged Unreal build: start, forecourt, the boss's tank](img/art-web-unreal.jpg)

**Status after the first day (2026-11-21): level 1 is playable start to finish in the packaged build with the art pass on.** `unreal\play.cmd` starts it. Nobody has played it by hand yet.

| Part | State | What it is |
|---|---|---|
| Ground, stone, wood | **In** | Scanned CC0 surfaces. Terrain resampled from the game's height function at 25 cm. Walls, steps and floors are individually laid, chamfered blocks (1.8 million triangles, Nanite); pillars are turned; roofs are rows of tiles |
| Trees, grass, rocks | **In** | Scanned trees, shrubs, rocks and 33,000 grass tufts at the web game's places; 59 palms built as geometry |
| Light and air | **In, not yet tuned** | Moon, ray-traced bounce light (Lumen), volumetric fog with shafts, 29 fire lights |
| Fire, embers, smoke, sparks | **In** | A port of the web game's particles with flame-shaped quads; weapon trails; a curtain of smoke at the boss door |
| Water | **In** | The tank mirrors the fight; the sea is there |
| Characters and animation | **In, at web quality** | The web game's nine characters as skeletal meshes, posed joint by joint by a C++ port of its rig and clips. Checked against 114 poses recorded from the web rig: worst joint 0.17 mm off |
| Sound | **In, not heard by anyone** | 75 files rendered by the web game's own synthesiser: every cue, four ambience beds, fire, the tanpura and both boss drum loops |
| Mandalas, flags, the hero's sash | **In** | Ground decals that glow once a homa is kindled, tattered cloth that sways in the material, two simulated strips of cloth |
| Paragon characters | **Not started** | Waits on the owner downloading the packs; the web characters stand in |
| Feel, camera, HUD | **Unchanged** from the grey-box build | |

Checks on the packaged build, both levels with the art pass: the six-run smoke test passes (the bot clears level 1 in 410 game seconds and level 2 in 397 at 8 times speed; each boss fight runs at 17 ms a frame at 1080p, the frame limiter's 60 fps). A smoke run now also fails if any art mesh or material fails to load. Bot comparison against the web baseline passes on both levels.

**Level 2, Kroda's Hill (added the same day at the owner's request; where the better asset and Tulunadu differ, the better asset wins):** the same pass, from level 2's own recorded build. Flooded fields with 5,900 rice tufts standing in still water and 39,000 grass tufts on the bunds and slopes; the manor with lime-washed walls, a red-oxide floor, turned wooden posts and a tiled roof that slopes into the open court; the hill stair, the stream's falls, the summit's standing stones. Its own pieces: areca palms and bananas built as geometry, haystacks and the watch-hut in thatch, scarecrows in sacking, scanned brass pots and hanging brass lanterns in the hall. Level-specific look in `unreal/art/l2/look.json` (less fog: open country).

![The web game beside the packaged Unreal build on level 2](img/art-web-unreal-l2.jpg)

## What is being built

Both levels. Rules, collision and the bot stay as they are (`4d51efd`), so the bot checks keep passing and the levels stay winnable.

Still to do, roughly in order of what it buys:

1. **Tune the look**: firelight against moonlight, stars and moon in the sky, colour grading. Each is a number in `unreal/art/l<N>/look.json`.
2. **Dress the temple and the manor**: brass lamps and pots at the shrines, a carved bull for the pavilion, leaf litter and roots under the trees, banyans with their own trunks (they borrow a scanned tree's crown now); in level 2, a better scarecrow and real rice plants (scanned lawn grass stands in).
3. **Characters**: skin, cloth and metal shading; Paragon meshes on the same animation if the packs arrive.
4. **Feel**: camera, hit pause and shake by playing it; a styled HUD.
5. **4K frame time**, measured and tuned.

## Asset sources

- **CC0, fetched by script** (owner agreed 2026-11-21 to polyhaven.com, ambientcg.com and blender.org; only Poly Haven has been used: 51 surface sets, 63 models, 3 skies, about 3.5 GB). The list is `unreal/art/assets.json`, every file with its checksum is in `unreal/art/assets.lock.json`; the files live in `unreal/art-src/` (git-ignored).
- **Epic's free Fab packs** (owner downloads; Unreal-only licence, never in a public repo): Paragon: Kwang (hero), Sevarog (boss), Minions (pretas, archers), Grux (brute), Khaimera (pishacha), Feng Mao (sentinel); Dark Ruins Megascans Sample (broken stonework).
- Not on this machine: any scanned material, tree or themed character. The engine ships only the grey mannequin and prototype blocks.

## How it is built

Everything is generated by script from the web game's own build; nothing is placed by hand.

| Step | Command | Makes |
|---|---|---|
| 1. Record the level's build | `npm run export` (or `unreal/export-clean.ps1`) | `unreal/export/l<N>/build.json`: every prop the web game places and the pieces it is made of (level 1: 398 and 2,927; level 2: 359 and 3,959), with exact places and sizes |
| 2. Fetch scans | `python unreal/art/fetch_assets.py` | `unreal/art-src/polyhaven/` (git-ignored); the list is `unreal/art/assets.json` |
| 3. Sample the ground | `simcheck ... --level <N> --grid x0 x1 z0 z1 0.25` | the game's height and walk-distance functions on a 25 cm grid (level 1: -70 70 -175 45; level 2: -74 62 -192 36) |
| 4. Generate | `uv run --with numpy python unreal/art/terrain.py <N>`, then `build_level.py <N>` | dense terrain; stonework as individually laid, chamfered blocks; turned pillars; tiled roofs; plastered walls; coconut and areca palms and bananas with real leaves; where each tree, shrub, rock, pot and lamp goes |
| 5. Import into Unreal | `unreal/art.ps1 build_art`, then `build_art_level` | `/Game/Art`: scans, generated meshes for every level, materials |
| 6. Place | `uv run --with numpy python unreal/art/make_scene.py` (level 1), `make_scene_l2.py` | `scene.json`, read by the game at run time. Every scanned piece is placed by the middle of its own footprint and rests on the lowest ground under it (`scene_kit.py`) |
| 5b. Characters, effects, sound | `unreal/art.ps1 build_art_chars`, `build_art_fx`, `build_art_audio` | skeletal meshes, particle materials, sounds |
| 7. Look at it | `unreal/shots.ps1` (add `-Packaged` for the cooked game), `unreal/action.ps1` | twelve fixed views as PNG, or a picture every few seconds of the bot playing; off screen, silent |
| 8. Web side by side | `node unreal/art/web-shots.mjs`, then `unreal/art/sheet.py --pair` | the same views from the web game |

`unreal/export-clean.ps1` runs the web export on the committed source in a throwaway worktree, for when the main folder holds someone's uncommitted edits.

- **Look values** (lights, fog, colour grading) are in `unreal/art/l1/look.json`: components by class name with their properties, set through Unreal's reflection, so any light or post-process setting can be changed without compiling. The game re-reads the file while running.
- **Game code** for this is `BhArt.cpp` (the data-driven scene) and the shot mode in `Bhasma.cpp`.
- `-BhasmaGrey` shows the grey-box look again.

## Log

- 2026-11-21: survey. Blender 5.2 and the 4090 are free; Fab library cache empty; the old particle system (Cascade) has no editor in 5.8, so Paragon's own effects are not relied on.
- 2026-11-21: everything in the status table. Blender turned out not to be needed: meshes are written by plain Python (numpy).

Found on the way:

- **Unreal shows a grey checker instead of a material that is not flagged for how it is drawn** (instanced, Nanite, skeletal). In the editor the flag is set silently; in a game it is not. Every art material sets its flags in the build script; the importer's own materials on the scans were replaced for the same reason.
- **`set_material_instance_*_parameter_value` returns false on success** in 5.8's Python. The scripts read each value back instead.
- **Poly Haven's plants are true to size**: its grass is 15 cm tall and its "island trees" 3 to 5 m. The game stretches them, and a clump stretched more than about three times reads as planks.
- **The web game's sound could be recorded exactly**, by handing its synthesiser an offline audio context at export. No sound was re-made by hand.
- **Renders from the editor do not prove the packaged game**: level 2's generated meshes were missing from the first package because only level 1's folder was listed for cooking, while the editor renders looked complete. Pictures are now also taken from the package (`unreal/shots.ps1 -Packaged`), and the smoke test fails on any art asset that does not load.
- **A generated mesh with no tangents can draw black**: the hero's sash tails did, until they were given a full tangent frame and texture coordinates.
- **The web pictures of level 2 come from the committed source** (`b9eed88`), taken in a throwaway checkout: the web session's uncommitted edits change level 2's fields.
- **Floating plants and rocks** (owner, 2026-11-21: "so many floating objects"). Poly Haven ships a set of grass tufts, shrubs or rocks as one file with the pieces laid out side by side, so each piece's origin sits up to 3 m from the piece. Placed by the origin, scaled up to three times and turned, 30,926 of 33,841 placed pieces landed up to 13.5 m from their spot, often on a slope, a step or a wall top. Now each is placed by the middle of its own footprint, on the lowest ground under it. The oil-lamp flames also hung in the air with nothing under them: each has its clay cup now, and the pickups are pots on the ground instead of glowing balls.
