# Bhasma in Unreal 5.8

The web game is the source. Its levels, combat tables and weapon paths are exported to `unreal/export/`
(`npm run export`); the Unreal version plays them through a C++ port of the game's simulation.
Both levels are in: the Sunken Kalyani and Kroda's Hill.
The plan and the results so far are in [docs/unreal-plan.md](../docs/unreal-plan.md).

Both levels have an **art pass** on top: scanned surfaces and plants, laid stonework, the web game's characters and
animation, particles and sound. What it is, how it is built and what is left: [docs/unreal-art.md](../docs/unreal-art.md).
It is used whenever its files are there; `-BhasmaGrey` on the game's command line shows the grey box again.
The art pass is not rebuilt by `build.ps1`: its steps are the table in that document, and the downloaded scans
(about 3.5 GB, `unreal/art-src/`) and imported content (4 GB, `Bhasma/Content/Art`) are not in git.

## Play

```powershell
unreal\play.cmd
```

Starts the packaged build (`unreal/build/Windows`), or the project through the editor if there is none.
Controls are the web game's, on keyboard and mouse or an Xbox controller. Progress is not saved.
The start menu lists the levels: A and D (or the D-pad) choose one, Enter (or A on the pad) starts it.
Beating a level's boss leads on to the next. `-Level 2` opens the menu on the second level.

`unreal\play.cmd -Demo` lets the game play itself: the test bot runs a whole level in real time
(about 6 minutes), then the game closes. `-Skill novice|average|good` picks how well it plays,
`-Level 2` which level.

## Build

```powershell
powershell -ExecutionPolicy Bypass -File unreal\build.ps1 -Package
```

Needs Unreal 5.8 (the scripts look in `I:\Epic\UE_5.8`; pass `-Engine <path>` for another place), the Visual Studio C++ build tools, Node, `uv`, and `npm install` done.
Steps, each judged by the file it writes: export is current, data and fonts into `Bhasma/Content/Bhasma`,
simulation checks, editor module, meshes and materials by editor Python, package.
`-SkipContent` reuses imported meshes; `-SkipChecks` skips the simulation checks. One Unreal job at a time.

## What is where

| Path | What |
|---|---|
| `Bhasma/Source/Bhasma/Sim/` | The game: plain C++ with no Unreal types, a port of `src/player.js`, `enemies.js`, `camera.js`, the flow in `main.js`, the collision and height of `level.js` and `level2.js`, and `bot.js`. Fixed 60 Hz step, double precision |
| `export/` | What the web game exports: `combat.json`, `sweeps.json` and `text.json` for every level, and one folder per level (`l1/`, `l2/`) with `level.json`, the web game's reference answers `golden.json`, and the grey-box meshes |
| `Bhasma/Source/Bhasma/Bhasma.cpp` | The Unreal side: input, scene, stand-in figures, HUD, automated runs |
| `scripts/build_content.py` | Editor Python: imports the grey-box meshes, makes three materials, writes `assets.json` |
| `scripts/install_data.py` | Copies the export and converts the web game's fonts to TTF |
| `tools/simcheck/` | The simulation built alone with MSVC: level answers and bot runs in seconds |
| `Bhasma/Content`, `Binaries`, `Intermediate`, `Saved`, `build/`, `smoke-runs/` | Generated, git-ignored |

The scene is spawned at run time in the engine's empty map: there is no map asset and nothing hand-made.

## Checks

| Check | Command | Report |
|---|---|---|
| Level functions against the web game's answers | `unreal\tools\simcheck\build.cmd`, then `simcheck.exe unreal/export checks --level 2 --golden` | `checks/m1-golden.json`, `checks/l2-golden.json` |
| Bot runs against the web baseline | `simcheck.exe unreal/export checks --level 2 --bot 50`, then `node tools/bot-compare.mjs --level 2` | `checks/m1-bot.json`, `checks/m1-bot-compare.json`, and the same with `l2-` |
| Packaged build | `unreal\play.cmd -Smoke` | `checks/m1-smoke/` |

Level 1's reports keep the `m1-` names they had before there was a second level; `--level` defaults to 1.
`build.ps1` runs the first two for every level. The smoke test plays the packaged build with the bot, hidden,
each run in a throwaway user folder: per level, the whole level at 8x speed, then the boss fight in real time;
then two runs that start on level 1 and must end on level 2, one through the start menu.
`simcheck --flow` checks what the end screen does: on to the next level, or back to play after the last.
The web baselines are `checks/bot-baseline.json` and `checks/bot-baseline-l2.json`
(`npm run bot-baseline -- --level 2 --runs 200`).

## Flags for automated runs and captures

`unreal/run.ps1 -GameArgs '...'` runs once and prints the folder holding reports and screenshots.

| Flag | Effect |
|---|---|
| `-BhasmaLevel=2` | Which level (default 1) |
| `-BhasmaBot=novice\|average\|good` | The bot plays |
| `-BhasmaDemo` | With a bot: show the title for 3 s, and hand the controls back when the bot is done instead of exiting |
| `-BhasmaTravelTo=2` | Move to that level once, as the start menu does (tests the reload between levels) |
| `-BhasmaMenuTest=2` | Press through the start menu, one press a second, until that level is chosen and confirmed |
| `-BhasmaFrom=well` | Start at the level's last fire, before the boss |
| `-BhasmaSpeed=8` | Simulation steps per frame |
| `-BhasmaSeed=n` | Random seed (a bot run is repeatable for a given seed) |
| `-BhasmaMaxSeconds=45`, `-BhasmaExitAt=6` | Stop after that many game seconds |
| `-BhasmaReport=name.json` | Write a report with `passed`, then exit 0 or 1 |
| `-BhasmaShotAt=3` | Screenshot at that game second |
| `-BhasmaSkip`, `-BhasmaTpX=0 -BhasmaTpZ=-52` | Skip the wake-up; place the player |
| `-BhEV=`, `-BhMoon=`, `-BhSky=`, `-BhFire=`, `-BhFog=`, `-BhGamma=` | Look-dev overrides |
