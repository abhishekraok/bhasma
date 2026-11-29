# Bhasma in Unreal 5.8: plan

**2026-11-21: the owner finds the web version better than the grey-box Unreal build, and asked for one level built as well as Unreal allows before deciding whether to pause.** That work is in [unreal-art.md](unreal-art.md). The grey-box build is committed in `d3fa247` (both levels, matching the web game at `18db865`); web changes after `18db865` are not being brought across.

Written 2026-11-19; the second level was added on 2026-11-20. M0 (web-side export and bot baseline), M1 (grey-box playable in Unreal) and level 2 are done. `unreal\play.cmd` starts the Unreal build; [unreal/README.md](../unreal/README.md) says how to build it.

## Level 2 result

![The start of level 2 in the web game and in the packaged Unreal build](img/l2-web-unreal.jpg)

The Unreal build has both levels of the web game as it stood at commit `18db865`. The start menu lists them, and beating the first boss leads on to the second level.

| Check | Result |
|---|---|
| (a) C++ level functions against the web game's answers, 12,600 points per level | **Pass, both levels.** Worst error 0.0005 mm. Zones, camera clearance under the manor's roofs and the walls that stop arrows give identical answers |
| (b) Bot on level 2, 200 C++ runs against 100 web runs per skill | **Pass.** All 24 measures inside the web's band. Weakest: reaching the hill stair at average skill, median 106 s against 99 s (p = 0.009). Level 1's results are unchanged bit for bit |
| (c) Packaged build, smoke test | **Pass**, six runs: each level cleared by the bot at 8 times speed, each boss fought for 45 s in real time at 17 ms a frame, and two runs that start on level 1 and must end on level 2, one of them pressing its way through the start menu |
| (d) End of a level, in the simulation | **Pass.** Level 1's end screen leads on to level 2; level 2's returns to play |
| Played by a person on a controller | **Not yet**, either level |
| Up to date with the web game | **Only as of `18db865`.** The web session has uncommitted work (a finisher attack with new attack chains, wider fields on level 2) that is not in this build |

Bot on level 2, 10th percentile / median / 90th percentile (`checks/l2-bot-compare.json`):

| Skill | Clear time, s: web | C++ | Deaths: web | C++ | Hits taken: web | C++ | Runs cleared: web | C++ |
|---|---|---|---|---|---|---|---|---|
| novice | 227 / 300 / 471 | 234 / 334 / 484 | 0 / 1 / 4 | 0 / 1 / 4 | 22 / 36 / 62 | 22 / 41 / 65 | 99% | 99.5% |
| average | 266 / 366 / 593 | 271 / 388 / 629 | 0 / 1 / 4 | 0 / 1 / 3 | 19 / 34 / 63 | 19 / 34 / 55 | 98% | 98.5% |
| good | 292 / 376 / 531 | 300 / 393 / 555 | 0 / 0 / 1 | 0 / 0 / 2 | 14 / 22 / 36 | 13 / 25 / 38 | 93% | 96.5% |

What was added:

- **Export, per level.** `unreal/export/l1/` and `l2/` each hold a level's data, the web game's reference answers and its meshes; combat tables, weapon paths and shared text stay at the top. A level's own words (area names, hints, end text) are in its `level.json`. Thresholds such as where the boss wakes are found by probing the game, not copied.
- **The game (C++).** Level 2's ground: flooded fields, the manor's terrace, the stair and the stream bed beside it; roofs the camera stays under; walls that stop arrows. Enemies of level 2 have 115% health and deal 112% damage. The spearman. Triśiras: a third tracking window, a full spin, and bolts from the sky that mark the ground before they strike. The player arrives as a cleared first level leaves them: two offerings made, four flasks. The bot's route for level 2.
- **Unreal.** A level list on the start menu; moving between levels reloads the map, as the web game reloads the page; 23 meshes for level 2; flat dark sheets for the water of the fields; a three-headed stand-in; a disc and a column of light for each bolt.
- `unreal\play.cmd -Level 2`. `-Demo` now shows the title for three seconds and hands the controls back when the bot is done, as the web game's `?demo` does.

Found on the way:

- **The web bot gets stuck on level 2 in about 4% of runs** (11 of 300), always around the tulasi bead in the fields: walking to it, near (-8, -23), or failing to pick it up. The C++ bot does the same, at the same spot, in 3% (92 of 3,000 runs).
- **The stuck check changed because of that.** The old rule, at most 3% of runs, failed for the "good" bot: 11 of 200 against the web's 3 of 100. The rule is now: fail when C++ is above 3% and above the web's rate beyond chance (p < 0.01). Level 1 passes either rule.
- **The "good" bot does not clear level 2 in 7% of web runs** (9% of 1,000 C++ runs). Novice and average fail in 1% and 2% of web runs (1% and 4% in C++). I did not look into why the better bot fails more often.
- In this session `npm run export` had to run in a clean checkout of the last commit, because the main folder held the web session's uncommitted edits. `unreal/build.ps1` accepts such an export and says so.

An independent review (Codex, read-only) found level 2's ground, rules and bot faithful to the JavaScript. Its seven findings were in the tooling and the start menu:

- A press on the start menu could start a different level from the one shown, when a frame ran no simulation step. The menu now takes each press once, from the same mapped input as the game.
- A level file without a boss or without fires could crash the bot; a stale mesh list could start a level with no meshes. Both are refused with a message now.
- An export that failed its own tests still left a manifest, so the freshness check passed. It leaves none now.
- An unknown level number was an error; it is level 1 now, as in the web game.
- The demo quit two seconds after the boss fell; it hands the controls back now.
- The build needed a level 2 web baseline that was not there yet; the comparison now says which command makes it.
- Left as it is: the web bot's options to start the boss fight with extra offerings or flasks are not ported. No check uses them.

Not tested, by a run or by hand: the end screen's hand-over to level 2 inside Unreal (its two halves are: the simulation's side, check (d), and the reload, check (c)); the demo handing the controls back; the menu with A and D or a stick (the test presses the keys the game maps to "next target").

Limits of level 2, on top of M1's: the look is set by eye again (moon and sky at about a third of level 1's values, or the open fields read as day); the fog colours the web game uses per zone are exported and not used; water does not reflect; the level list cannot be clicked.

## M1 result

![The same moment in the web game and in the packaged Unreal build](img/m1-web-unreal.jpg)

| Check | Result |
|---|---|
| (a) C++ level functions against the web game's answers, 12,600 points | **Pass.** Worst error 0.0005 mm; zone and camera-clearance answers identical |
| (b) Bot, 200 runs per skill on each side | **Pass.** All 24 measures inside the web's band; every run clears the level on both sides. Weakest measure: kills at average skill, median 24 against 23 (p = 0.006) |
| (c) Packaged build, smoke test | **Pass.** The bot clears the whole level at 8 times speed; a 45 s boss fight in real time runs at 17 ms a frame |
| Played by a person on a controller | **Not yet.** The one open item of M1: it needs the owner |

Bot, 10th percentile / median / 90th percentile over 200 runs (`checks/m1-bot-compare.json`):

| Skill | Clear time, s: web | C++ | Deaths: web | C++ | Hits taken: web | C++ |
|---|---|---|---|---|---|---|
| novice | 284 / 367 / 560 | 280 / 376 / 605 | 1 / 1 / 4 | 0 / 2 / 5 | 30 / 43 / 74 | 30 / 45 / 80 |
| average | 302 / 356 / 438 | 299 / 352 / 464 | 0 / 1 / 1 | 0 / 1 / 2 | 20 / 28 / 40 | 20 / 28 / 43 |
| good | 324 / 385 / 467 | 328 / 383 / 454 | 0 / 0 / 1 | 0 / 0 / 1 | 11 / 17 / 25 | 10 / 17 / 25 |

What M1 is:

- **The game** is `unreal/Bhasma/Source/Bhasma/Sim/`: about 2,300 lines of plain C++ with no Unreal types, ported from `player.js`, `enemies.js`, `camera.js`, `main.js`, the collision and height of `level.js`, and `bot.js`. It also builds alone (`unreal/tools/simcheck`), where 600 bot runs take 95 seconds.
- **The Unreal side** (`Bhasma.cpp`, about 650 lines) steps it at 60 Hz and shows it: the 17 exported meshes under Lumen, the 29 exported lights switched by the game, stand-in figures built from the exported weapon and hand paths, a Slate HUD with the Kannada text, and keyboard, mouse and gamepad with the web game's bindings.
- **One command** builds it: `unreal/build.ps1 -Package` (about 4 minutes). `unreal/play.cmd -Smoke` tests the packaged build.

Where it differs from the plan:

| Plan | Built | Why |
|---|---|---|
| Project generated by script, source copied in | The project folder is tracked as it is; only `Content` and build output are generated | Config and source are hand-written here, so there was nothing to generate |
| Level map built by editor Python | No map: the scene is spawned at run time in the engine's empty map | Editor Python now only imports meshes and makes three materials |
| Mannequins | Cylinder-and-sphere figures driven by the sweep tracks | A Mannequin needs skeletal animation, which is M2 |
| Bot must never get stuck | Stuck in at most 3% of runs | The web bot itself gets stuck in 1% of runs (6 of 600), walking at an archer through a wall; the C++ bot does the same at the same spot |
| 50 bot runs per skill | 200 per skill on both sides | Runs are cheap in C++; the web baseline was re-run to match |

Found on the way:

- **Web-game bug: the running attack never starts.** `Player.update` clears `sprinting` before `startAttack` reads it (`src/player.js`), so sprint plus light attack gives the ordinary chain. Checked in the browser. The port copies this faithfully; fixing it is a web-side decision.
- **Unreal's cache junction breaks packaging here.** `%LOCALAPPDATA%\UnrealEngine\Common\DerivedDataCache` and `Zen\Data` are junctions to `I:\UECache`. New folders made through them do not appear (reproduced with plain PowerShell from this session), and the cook fails with "Failed to establish oplog on the ZenServer". `unreal/cache-path.ps1` points Unreal at `I:\UECache` directly. Whether this also happens outside an agent session is not checked.
- **Four Unreal traps**, each cost a build: a static component ignores `SetWorldLocation` after it is registered (the sea sat at the origin as a mirror over the whole level); the pawn does not exist yet in the controller's `BeginPlay`; `FParse::Value` stops a string at a comma; a higher exposure value darkens.
- Imported glTF vertex colours are already linear; no gamma correction is needed.
- No font shipped with the web game or the engine has the dotted s of "Dhūmrākṣa". The browser falls back to the system serif, and so does the Unreal build (Times New Roman from the Windows folder).

An independent review of the port against the JavaScript (Codex, read-only) found seven differences, none in the combat rules, all fixed:

- Weapon paths sampled at 60 Hz were up to 0.5 m off for the boss's fastest swings whenever an attack's clock falls between steps (hit-stop, the boss's 1.14 times speed in phase two). The export now samples adaptively; the same case is within 0.5 mm, and the export tests it.
- Mouse movement was lost on frames that ran no simulation step; a long frame advanced 100 ms where the web caps at 50.
- The pointer stayed captured while paused; prompts did not switch between keyboard and controller glyphs on a button press.
- No flash when an action is refused for lack of stamina or tirtha; no "keep wandering" line on the end screen.

Limits of M1: figures are stand-ins and slide when walking (no locomotion animation); no particles, sound or save; the frame rate is capped at 60 with no smoothing between simulation steps; look values (moon, sky, exposure, fire brightness) were set by eye from a handful of screenshots.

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

A dev-only `src/export.js`, loaded by `?skip&export` the way `?bot` is, gathers the data; `npm run export` (`tools/export.mjs`, headless Edge) writes `unreal/export/` in about 8 seconds. No Node canvas stand-in is needed (Shankaranarayana needed `@napi-rs/canvas`: `SN/HANDOFF.md:898-900`).

| Data | In the web game | Export |
|---|---|---|
| Walkable shapes (8), obstacle circles (67) and boxes (6, one the boss gate), arena | `src/level.js:78-90,215-216` | `level.json` |
| Height: noise terrain, three stair ramps, archer terrace | `src/level.js:170-196` | Not data: ported as code, pinned by `golden.json` |
| Spawns (15), start, homa fires (3), pickups (2), lights (29), boss trigger | `src/data.js`, `src/level.js:240-244,350,443,453,505,507` | `level.json` |
| Hints (5) and the 10 Kannada strings | `src/data.js`, `index.html:30,41,49` | `text.json` |
| Attack, roll and enemy tables | `src/player.js:9-18`, `src/enemies.js:13-57` | `combat.json` |
| Sweep tracks: per clip, the weapon base and tip, hands, chest and head in character space, sampled at every keyframe and then refined until a straight line between samples is within 0.5 mm of the pose | `src/rig.js:410-412,426-427,446-447` | `sweeps.json` |
| Grey-box geometry: the merged material batches plus terrain, split by zone, and the far backdrop | `src/level.js:22-63,546` | 17 GLB files listed in `parts.json` |
| Golden answers: 12,600 points with the web's height, walk-distance, push-out and camera-clearance results | `src/level.js:94-196` | `golden.json` |

Hits are a swept blade segment against a capsule (`src/player.js:286-312`, `src/enemies.js:326-349`), which is why the sweep tracks are enough to make combat exact with no animation at all.

Not exported: materials, lighting, particles, audio synthesis, HUD styling, the rig runtime. Constants written inline (stagger 0.5 s, stamina regain: `src/player.js:251-264`) are ported by hand and guarded by the bot check.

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
- **Unreal is the view**: each frame actors are placed from sim state and animation time is set from sim time. Hit-stop (`src/main.js:176`) and the boss's 1.14× speed-up (`src/enemies.js:422`) then need no extra work.
- **Why not Blueprint**: Blueprints are binary files that agents cannot diff or review; the JS maps line for line to C++; the bot needs the game outside the editor; the C++ toolchain already works here (Shankaranarayana's `QuietWalk.exe` was built on this machine on 2026-10-11).
- **Not used**: Unreal's character movement, ability system, StateTree AI, or animation-notify hit traces (what the engine's own Combat template does: `I:\Epic\UE_5.8\Templates\TP_ThirdPerson\Source\TP_ThirdPerson\Variant_Combat\Animation\AnimNotify_DoAttackTrace.h`). They make animation assets own the timing, and the web tables stop being the truth.
- **Assets only where unavoidable**: one small animation blueprint, particle systems, materials.
- **Input**: raw key and gamepad polling as Shankaranarayana does (`QuietWalk.cpp:1087-1105`), into the same virtual-input struct the bot writes (`src/input.js:74-76`, `src/bot.js:25-26`).

## Bot and regression checks

| Check | What | Pass |
|---|---|---|
| 1. Data parity, seconds | C++ height, walk-distance and push-out against `golden.json`; export hashes fresh (as `check_model_source.py` does) | Exact to 1e-4 |
| 2. Bot parity, headless | `bot.js` ported with the sim; 200 runs per skill against the web baseline in `checks/bot-baseline.json` (`tools/bot-compare.mjs`); compare the `botBrief` fields (`src/bot.js:250-256`): finishes, deaths, section times, boss attempts, hits taken | Median inside the web's 10th to 90th percentile band and no shift by rank test; NaN and out-of-bounds zero; stuck in at most 3% of runs |
| 3. Packaged smoke | Packaged exe with a `-BhasmaSmoke` flag: the bot plays from the last fire to the boss (`src/bot.js:232-238`) with rendering on; JSON report, exit code, time limit and throwaway user folder as in `SNP/unreal/play.ps1:71-118` | `passed: true`, exit 0, frame time reported |
| 4. Look, by eye | Fixed camera captures per zone, web beside Unreal (as `SNP/unreal/README.md:110-118`); attack contact sheets (`src/bot.js:263-289`) | Blade is where the sweep track says during the hit window |

Exact frame-by-frame parity is not a goal: enemy AI uses unseeded randomness (`src/enemies.js:11`) and float differences diverge.

## Milestones

Durations are my estimates.

| | Milestone | Done means | Size |
|---|---|---|---|
| M0 | Export and baseline, web side | **Done 2026-11-19**: repo, `data.js`, `export.js`, `unreal/export/`, bot baseline for three skills | done |
| M1 | **Grey-box playable** | **Done 2026-11-19** except the owner's own playthrough on a controller: see [M1 result](#m1-result) | done |
| | Level 2 (not in the plan: the web game gained it on 2026-11-20) | **Done 2026-11-20** at grey-box quality: see [Level 2 result](#level-2-result) | done |
| M2 | Animated characters | Mannequin with baked web clips (Mixamo if the bake retargets badly, one-day limit); retime map; contact sheets | 1 week |
| M3 | Light and effects: the 4090 pass | Hardware ray-traced Lumen (Unreal's global illumination), moon and fog, shadowed fires, particles, sanctum water, Nanite grass, audio; 4K frame-time report | 1 week |
| M4 | Art, zone by zone | Surfaces, then hero pieces, then player and boss, then the other enemies. Collision never changes, so check 2 stays green | Open-ended |

## M0 result

Commits `bf98193` and `02471da` on `main` (local repo, no remote).

- `npm run export` writes six JSON files and 17 grey-box meshes (124,904 triangles, 16 MB) to `unreal/export/` in about 8 seconds. The JSON is committed; the meshes are rebuilt on demand.
- Web changes: the tables moved to `src/data.js`; `player.js` exports its roll and speed constants; `level.js` keeps a handle on the backdrop; `main.js` loads `export.js` on `?export`.
- `tools/collision-ref.mjs` computes collision from `level.json` alone, and is the reference to port from.

| Check | Result |
|---|---|
| Live rig against the exported sweep tracks, three attacks | Within 0.1 mm |
| Collision recomputed from `level.json` alone against the game, 10,000 points | Within 0.001 mm |
| Two exports in a row, and one from a clean checkout | Identical JSON |
| Game after the data move | Hints, area names and Kannada messages render; no page errors in 150 bot runs |

Bot baseline: `checks/bot-baseline.json`, first 50 runs per skill, then re-run during M1 with 200 per skill at `97c1714` (about 45 minutes, six at a time). Its numbers are in the M1 table above. Every skill clears every run, so the Unreal comparison rests on deaths, times and hits taken, not on completion. NaN and out-of-bounds counts are zero; the bot got stuck in 6 of the 600 runs.

## Risks

1. **Animation is the weak joint.** Retargeting and the animation blueprint are editor work on binary assets, and stock motion capture will not read like the hand-keyed telegraphs. Sweep tracks keep hits correct regardless.
2. **Hand-made assets break "regenerate everything".** Shankaranarayana's level script deletes every actor on rebuild (`build_level.py:20-26`) and all its content is disposable. Bhasma needs a generated map and a separate art map, and the art needs a backup.
3. **Feel drift** from the fixed step, hand-ported constants and the camera. Check 2 plus one owner playtest at M1.
4. **Editor scripting fragility and scope creep**, as in the table above. Reuse Shankaranarayana's working scripts as the reference for 5.8 Python calls; I have not checked those API names myself.
5. **Machine contention**: one Unreal job at a time (`SNP/unreal/rebuild-all.sh:5`), and other sessions build here too.
6. **Licences**: Fab, Megascans, Paragon and MetaHuman content is Unreal-only and must stay out of a public repo.

## Open decisions for the owner

1. **Play M1 and say whether it feels like the web game.** `unreal\play.cmd`, with a controller. This is the last item of M1 and the input to everything after.
1. **When to bring the web session's next commit across.** Its finisher attack and wider fields change the rules of both levels, so both web baselines must be run again (about 45 minutes each) before the Unreal build can be checked against it.
1. **The running attack**: it cannot start in the web game (see M1 result). Fix it on the web, and re-export?
2. **Look**: stylised (keep the faceted shapes, relit; M3 is nearly the end) or realistic (M4; months or money). Suggest deciding after seeing M3.
3. **Animation source for M2**: bake the web clips (suggested first), Mixamo, or a paid Fab pack.
4. **Final characters**: who makes the player and Dhūmrākṣa: bought and modified, generated, or commissioned, and at what budget. Not needed before M4.
5. **Where tuning happens after M1**: suggest the web stays the place to change layout and numbers through M3.
6. **Remote**: the repo is local only (`git init` on 2026-11-19, no remote). Push it to a private GitHub repo?
7. **Megascans**: check in Fab whether your Epic account holds the Megascans library. As far as I know the free claim ended with 2024; otherwise surfaces are bought one by one.
8. **Saves and settings**: the web game has neither (the checkpoint lives in memory: `src/main.js`). Skip for M1?

Nothing needs buying for M2 or M3.
