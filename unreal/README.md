# Bhasma in Unreal 5.8

The web game is the source. Its level, combat tables and weapon paths are exported to `unreal/export/`
(`npm run export`); the Unreal version plays them through a C++ port of the game's simulation.
The plan and the results so far are in [docs/unreal-plan.md](../docs/unreal-plan.md).

## Play

```powershell
unreal\play.cmd
```

Starts the packaged build (`unreal/build/Windows`), or the project through the editor if there is none.
Controls are the web game's, on keyboard and mouse or an Xbox controller. Progress is not saved.

`unreal\play.cmd -Demo` lets the game play itself: the test bot runs the whole level in real time
(about 6 minutes), then the game closes. `-Skill novice|average|good` picks how well it plays.

## Build

```powershell
powershell -ExecutionPolicy Bypass -File unreal\build.ps1 -Package
```

Needs Unreal 5.8 at `I:\Epic\UE_5.8`, the Visual Studio C++ build tools, Node, `uv`, and `npm install` done.
Steps, each judged by the file it writes: export is current, data and fonts into `Bhasma/Content/Bhasma`,
simulation checks, editor module, meshes and materials by editor Python, package.
`-SkipContent` reuses imported meshes; `-SkipChecks` skips the simulation checks. One Unreal job at a time.

## What is where

| Path | What |
|---|---|
| `Bhasma/Source/Bhasma/Sim/` | The game: plain C++ with no Unreal types, a port of `src/player.js`, `enemies.js`, `camera.js`, the flow in `main.js`, the collision and height of `level.js`, and `bot.js`. Fixed 60 Hz step, double precision |
| `Bhasma/Source/Bhasma/Bhasma.cpp` | The Unreal side: input, scene, stand-in figures, HUD, automated runs |
| `scripts/build_content.py` | Editor Python: imports the grey-box meshes, makes three materials, writes `assets.json` |
| `scripts/install_data.py` | Copies the export and converts the web game's fonts to TTF |
| `tools/simcheck/` | The simulation built alone with MSVC: level answers and bot runs in seconds |
| `Bhasma/Content`, `Binaries`, `Intermediate`, `Saved`, `build/`, `smoke-runs/` | Generated, git-ignored |

The scene is spawned at run time in the engine's empty map: there is no map asset and nothing hand-made.

## Checks

| Check | Command | Report |
|---|---|---|
| Level functions against the web game's answers | `unreal\tools\simcheck\build.cmd`, then `simcheck.exe unreal/export checks --golden` | `checks/m1-golden.json` |
| Bot runs against the web baseline | `simcheck.exe unreal/export checks --bot 50`, then `node tools/bot-compare.mjs` | `checks/m1-bot.json`, `checks/m1-bot-compare.json` |
| Packaged build | `unreal\play.cmd -Smoke` | `checks/m1-smoke/` |

`build.ps1` runs the first two. The smoke test plays the packaged build twice with the bot, hidden, each in
a throwaway user folder: the whole level at 8x speed, then the boss fight in real time.

## Flags for automated runs and captures

`unreal/run.ps1 -GameArgs '...'` runs once and prints the folder holding reports and screenshots.

| Flag | Effect |
|---|---|
| `-BhasmaBot=novice\|average\|good` | The bot plays |
| `-BhasmaFrom=well` | Start at the last fire, before the boss |
| `-BhasmaSpeed=8` | Simulation steps per frame |
| `-BhasmaSeed=n` | Random seed (a bot run is repeatable for a given seed) |
| `-BhasmaMaxSeconds=45`, `-BhasmaExitAt=6` | Stop after that many game seconds |
| `-BhasmaReport=name.json` | Write a report with `passed`, then exit 0 or 1 |
| `-BhasmaShotAt=3` | Screenshot at that game second |
| `-BhasmaSkip`, `-BhasmaTpX=0 -BhasmaTpZ=-52` | Skip the wake-up; place the player |
| `-BhEV=`, `-BhMoon=`, `-BhSky=`, `-BhFire=`, `-BhFog=`, `-BhGamma=` | Look-dev overrides |
