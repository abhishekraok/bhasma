# Building a level (levels 4 to 13)

Levels 1 to 3 live in the engine. Every later level is a **pack**: one folder, `src/l<N>/`, loaded only when that
level is played. This file is the contract between a pack and the engine. Read [STORY.md](STORY.md) first: it has the
story, your level's row, and seven rules that bind every level.

## What you may touch

| | |
|---|---|
| Yours | `src/l<N>/**` (entry: `src/l<N>/index.js`) and `shots/l<N>/**` (screenshots, working notes; not tracked) |
| Read-only | Everything else. Other levels are being built in this same folder at the same time. |

These rules were written for agents building several levels at once in the owner's checkout. In a clone of your
own, the git and npm rules below do not apply; the rest does.

- If the engine lacks something, do it inside your folder: subclass, override a method, use a hook, copy a helper
  and change the copy. If that is truly impossible, do without it and say so in your report.
- Never run: a git command that changes anything (add, commit, stash, checkout, reset, clean), `npm install`,
  `npm run build` (it publishes to the owner's play server), a dev server, or a kill-by-name (`pkill`, `taskkill /IM`).
- Write files with the Write and Edit tools, not shell heredocs: Kannada text and backticks break them.
- Everything is procedural: geometry, textures, animation, sound. No downloaded assets, no new dependencies.

## The entry: `src/l<N>/index.js`

```js
import { Level9 } from './world.js';
import './foes.js';                       // registers this level's own kinds (see Foes)
const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2; // facing; N = toward -z, the way levels run

export default {
  kn: '…', name: '…',                     // Kannada title (ornament) and English title
  lore: `Two or three sentences.<br>One line said to the player.`,   // Choose a level shows only the line after <br>
  Level: Level9,
  spawns: [ { k: 'preta', x, z, yaw, group: 1, aggroR: 7, leash: 12, idle: 'kneel' }, …, { k: 'boss', x, z, yaw } ],
                                          // aggroR: how near you come before it wakes; on Hard, one looking straight at you sees 1.25 times as far (levels.js, HARD_SIGHT, narrows that for a level)
  hints: [ { x, z, r, t: `Text with {dodge} glyphs.` } ],   // {interact} {light} {heavy} {dodge} {block} {sprint} {lock} {heal} {offer}
                                                            // in route order. Never shown in play: the menus' Hints page lists them up to the furthest one the player has come within r of
  areas: ['Zone 0 name', 'Zone 1', 'Zone 2'],   // shown once on entering each zone
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],       // where you wake; the point the title camera circles
  bossKind: 'durgama', slain: 'Asura Slain',
  trigger: (p) => p.z < -137,             // stepping past this shuts the gate and wakes the boss
  phase2: 'One line for the moment the boss turns.',         // a cue: see world.cue below
  zones: ['a', 'b', 'c', 'arena'],        // names for the gameplay log
  end: { kn: '…', title: '… is unmade', lore: `The ending card: what changed, and where the road goes next.` },
  route: [ … ],                           // the playtest bot's path (see The bot)
  bot: { fight(bot, e, dt) {}, tick(bot, dt) {} },   // optional: return true to steer the bot yourself this tick
  hooks: { init(world) {}, tick(world, dt) {}, … },  // optional (see Hooks)
};
```

Left out and filled in for you: `level0`, `arrive` (what the player has on arrival) and `tier` (how tough ordinary
foes are). Do not set them unless your level's idea needs it (say so in your report).

The model to copy is level 3: its entry in `src/levels.js`, its world `src/level3.js`, its foes `src/boar.js`. Read
`src/level3.js` top to bottom before you design anything.

## The world: a `Level` subclass

A level is 2D collision plus a height function. Base class: `src/level.js` (lines 77 to 212 are the contract; the
rest of that file is helpers, and level 1's own `_build`, which you can skip).

- `_init()` sets `this.arena = { x, z, r, y }`, `this.shapes` (the walkable ground: circles `c`, paths `p`, rects `r`;
  neighbours must overlap by more than a body's width) and `this.gate` (a box across the arena's mouth).
- `height(x, z)`, `zone(z)` (0, 1, 2 = the three named areas, 3 = the arena), `wet(x, z)`, `surface(x, z)`,
  `ambience(zone)` (0 loud crickets, 1 quiet, 2 dripping stone, 3 none).
- `_build(renderer)` makes everything you see and fills `this.circles` and `this.boxes` (obstacles), `this.fires`,
  `this.shrines` (use `_dhuni`), `this.pickups` (use `_pickup`), `this.arenaFires`.
- The base gives you `_kit` (stock props), `Batch` (merged static geometry by material key: stone, ground, bark, leaf,
  metal, cloth), `_outline` (the edge of the walkable ground, for lining it), `_grass`/`_scatterGrass`, `_decal`,
  `_veil`, `_reflector`, `_sky`, `_lights`, `_atmos` (fog and light per zone), `update`, `_ambient` (drifting particles).
- `this.water`, `this.arenaDecal` and `this.veil` are optional. The rest is required.
- A pack that builds its own `Reflector` calls `twinMirror(water, this.scene)` (`level.js`), as `src/l8/world.js`
  does: without it each reflection makes three.js re-derive the scene's shader programs.

Every level must have:

- **The way running toward -z.** Start near z = +9, arena around z = -150, 150 to 190 m of walking. The bot and the
  zone logic both assume progress means z falling. Side rooms are fine; a main path that doubles back is not.
- **Three fires** (homa, the checkpoints): one by the start, one about halfway, one just before the arena. Keep the
  ground between the last fire and the gate empty of foes, and keep archers where they cannot see a fire.
- **Two keepsakes** on short side trips: one `soma` (kamandalu, +1 tirtha) and one `bead` (+stamina).
- **14 to 20 ordinary foes** in groups that teach something, and a boss.
- **No invisible walls.** Wherever the walkable ground ends there is something standing: rock, brush, a rail, a fence,
  a drop edged with stones. `_outline` gives you the edge to line.
- **A look of its own.** Its own palette, skyline and one set-piece nobody could mistake for another level. Every
  level so far is night; yours is night too unless your brief says otherwise.

## Foes

Ordinary kinds you can place: `preta`, `archer` (stationary), `sentinel` (shield), `pishacha` (fast, leaps), `brute`
(heavy), `shula` (spear), `handi` (boar: charges). Their tables are `EDEF` in `src/enemies.js` (and `src/boar.js`).
Read `src/enemies.js` in full before you write a boss: the attack table (`act`, `track`, `lunge`, `leap`, `aoe`,
`spin`, `charge`, `wave`, `bolts`, `phase`, `close`, `unblockable`, `heavyHit`, `parry`; and `rear`, beside the
table, for the blow kept for one standing behind), `Enemy`, `Boss`, `Trishira`.

Your own kinds go in your folder and register themselves when imported:

```js
import { Enemy, Boss, EDEF, BOSSES, KLASS } from '../enemies.js';
EDEF.durgama = { rig: 'durgama', name: 'Durgama, …', hp: …, boss: true, voice: [44, true], attacks: [ … ] };
BOSSES.durgama = class extends Boss { … };     // the entry's bossKind
EDEF.dustling = { … }; KLASS.dustling = class extends Enemy { … };   // an ordinary kind with its own class (optional)
```

- Names must not collide with a kind that exists. `voice: [pitch in Hz, big?]` gives it a growl; pitch 0 is silence.
- In text, asura names carry their marks as on the boss bar (Mahiṣa, Śumbha, Niśumbha, Caṇḍa, Cikṣura, Aruṇa); gods and
  places stay in plain English spelling (Vishnu, Brahma, Hampi).
- A two-legged look can set its own cloth in `KINDS`: `dhoti: 1.1` reaches the ankle (a king), `0.5` is the default,
  `ragged: true` tears the hem.
- **A two-legged body** uses `Rig` (`src/rig.js`): add a look to `KINDS`, a rest pose to `EB` and clips to `EC`
  (`src/anims.js`, keyed by attack id, plus `stag`, `death`, and for a boss `sit`, `rise`, `roar`, `stun`). Triśiras
  is the model. Weapon, shield and head come from fixed lists in `rig.js`; for anything else, override `makeRig()`
  and dress the rig yourself with the exported helpers (`limb`, `ball`, `box`, `at`, `std`, `bladeGeo`, `makeWeapon`).
  What a look's `head` and `costume` put straight on a joint becomes part of the body's one mesh, so a piece the level
  later moves, hides or gives another material goes in a group of its own; a body that fades sets `fades: true`.
- **Any other body** (four legs, a rider, a swarm) brings its own rig class. `src/boar.js` is the model: a rig with
  its own pose keys and a per-frame pose function, mixed into `Enemy`/`Boss` by overriding `makeRig`, `_animate`,
  `_hits`. Copy it into your folder and change the copy.
- **The boss.** Spawn `k: 'boss'`; exactly one enemy in the level has `def.boss`, and the level ends when it dies.
  `Boss` gives you: asleep until the trigger, a rise, a second phase at 52% (the `phase2` line is given as a cue), a stun when
  poise breaks. A fight of several bodies keeps the others as non-boss kinds, keeps the `def.boss` body alive until
  the last one falls, and draws the bar itself (`barFrac()` on the boss, or `world.bossBar(frac, name)`).
- Ordinary foes get `tier` applied (hp and damage); a boss carries its own numbers.

### What the engine gives a pack (`world`, also `window.__g`)

| | |
|---|---|
| `world.spawn(kind, x, z, opt)` | A foe that joins mid-fight. It leaves again at the next rest or death. |
| `world.bossBar(frac, name)` | Set the boss bar's fill and, if given, its name. |
| `boss.barFrac()` | If your boss defines it, the bar shows what it returns instead of hp / max. |
| `world.after(seconds, fn)` | A timer on game time. |
| `world.cue(text, seconds)` | A line about a foe or what to do, at its moment (`{dodge}` glyphs work). It joins the menus' Hints page; only level 1 also shows it in play. |
| `world.hud.hint(text, seconds)` | One line of text at the top, in any level: only for what the player's own act just did (a pickup, a drink). |
| `world.fx`, `world.audio`, `world.proj` | Particles and lights, sound, projectiles. Read the methods you use. |
| `world.player`, `world.enemies`, `world.level`, `world.tier`, `world.boss` | The state. |

Hooks (all optional, in the entry's `hooks`, each called with `world` first): `init` (once, after everything is
built), `tick(dt)`, `bossWake`, `bossPhase`, `bossSlain`, `enemyDeath(e)`, `playerDeath`, `respawn`, `rest(shrine)`,
`kindle(shrine)`, `reset` (after foes are put back at a rest or a death).

A trap or other moving part of the level is built in the world file and run from `tick` and `reset`: level 8's
rolling boulder (`src/l8/boulder.js`) and level 12's floor spikes (`src/l12/trap.js`) are the models, each with its
bot handling and its check in `checks/`.

## Numbers

What the player has on arriving. Every test run starts from this table. A player who walks on from the level before
also keeps any offerings made beyond it (each: +12 health, +5 stamina, +0.05 damage); keepsakes do not carry.

| Level | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 |
|---|---|---|---|---|---|---|---|---|---|---|
| Player level | 7 | 9 | 11 | 13 | 15 | 17 | 19 | 21 | 23 | 25 |
| Health | 172 | 196 | 220 | 244 | 268 | 292 | 316 | 340 | 364 | 388 |
| Stamina | 160 | 170 | 180 | 190 | 200 | 210 | 220 | 230 | 240 | 250 |
| Damage × | 1.3 | 1.4 | 1.5 | 1.6 | 1.7 | 1.8 | 1.9 | 2.0 | 2.1 | 2.2 |
| Tirtha (heals) | 6 | 6 | 6 | 6 | 6 | 6 | 6 | 6 | 6 | 6 |
| Foe health × | 1.47 | 1.64 | 1.81 | 1.98 | 2.15 | 2.32 | 2.49 | 2.66 | 2.83 | 3.0 |
| Foe damage × | 1.39 | 1.54 | 1.69 | 1.84 | 1.99 | 2.14 | 2.29 | 2.44 | 2.59 | 2.74 |

Starting points for a boss, then tune with the bot: health about `1300 × damage× × (1 + 0.05 × (level - 3))` (level
3's boar has 1500 at 1.2); an ordinary boss hit takes 22 to 30% of the arrival health, the one big telegraphed hit up
to 40%. Each level should be a step harder than the one before, never a wall.

## Testing: `tools/play.mjs`

It runs the game in headless Edge on the source as it is on disk. No dev server, no reload. Screenshots land in
`shots/l<N>/`; look at them with the Read tool.

```
node tools/play.mjs --level 9 --check                       # loads, steps two seconds: errors, floating props, frame cost
node tools/play.mjs --level 9 --map                         # shots/l9/map.jpg: walkable ground from above, fires, foes
node tools/play.mjs --level 9 --tour "0,5 0,-40,180 6,-90,90,0.4"   # a screenshot at each x,z[,yawDeg[,pitch]]
node tools/play.mjs --level 9 --bot average                 # a whole playthrough by the playtest bot
node tools/play.mjs --level 9 --bot novice --from boss      # the boss alone, from the last fire
node tools/play.mjs --level 9 --script shots/l9/try.js      # your own script in the page; prints what it returns
```

In a script: `g` is the world; `g.tp(x, z, yaw, camYaw, pitch)` places the player; `g.step(1/60, n)` advances time;
`g.shot()` steps and renders; `await snap('name')` saves a screenshot; `await bot({ skill, from })`; `await map()`;
`await frameMs()`. `g.enemySheet(index, attackIndex, times…)` and `g.sheet(…)` in `src/bot.js` lay out an animation
as a contact sheet. Yaw 180° looks toward -z (the way forward).

The bot's summary: `done`, `t` (seconds of game time), `deaths`, `deathsBy`, `sec` (time each zone was reached),
`boss` (one line per attempt: length, WIN or loss, boss health left, hits dealt and taken), `hitsBy`, `stuck`
(route steps it could not complete), `nan`, `oob` (left the walkable ground). Without `--seed` runs differ: one run is a
sample, so run a boss several times before you trust a number.

## The bot's route

```js
route: [ { go: [0, 5.4] }, { use: 'shrine' },                       // walk there; kindle the fire
  { go: [-4, -12] }, { go: [-9, -24] },
  { go: [-12.6, -26.6], explore: true }, { use: 'pickup', explore: true }, { go: [-9, -24.5], explore: true },
  …, { go: [1.9, -70.4] }, { use: 'shrine' }, { use: 'rest', cp: 'ledge' },   // rest (and offer tejas) at a lit fire
  …, { boss: true } ]                                               // walk to the arena's centre and fight
```

- A `go` step is done within 0.9 m. A plain `go` is also skipped once the bot is 2.5 m past it in -z (a fight can
  carry it forward), so the main path must keep z falling.
- A side trip is `explore: true` on every step of it, the walk back out included.
- The bot fights whatever notices it, dodges or blocks by what an attack's table says, and heals. If your boss needs
  a different way of fighting (lure it somewhere, hit something else), write it in `bot.fight` / `bot.tick`.

## Done means

1. `--check` is clean: no page errors, `floaters` is `[]`.
2. `--map` shows the layout you meant: connected, fires and keepsakes where planned, no foe standing in a wall.
3. You have looked at a tour of at least ten views, the arena and the boss among them, and fixed what was ugly,
   too dark to read, floating, clipping or empty. Frame cost at every stop is 8 ms or less (level 3 runs about 6)
   when the machine is otherwise idle. While other builds share the GPU every reading is inflated: compare with
   level 3 measured at the same moment, and stay within about 1.4 times it.
4. `--bot average` finishes the whole level: `stuck` empty, `nan` 0, `oob` 0, 0 to 3 deaths, 4 to 9 minutes.
5. The boss alone, several runs each: `average` wins within three tries in 60 to 160 s; `good` wins first or second
   try; `novice` can win within about six. It plays like its row in STORY.md says.
6. Every edge is lined. Kannada only in the title and ending card, each beside English. The intro and ending cards carry the story on.

## What went wrong in levels 1 to 3

- A far backdrop (ridge silhouettes, big blobs) placed too close swallowed the arena. Keep such things 175 m out.
- A big prop's flare (a root, a buttress) crossed the path. Clamp anything large to the room before walkable ground.
- A prop stood in front of the title camera. Keep the view from `orbit` toward the start clear.
- A foe that can see the player across ground nobody can walk drew the bot into a wall. Check sight lines into
  side rooms, and keep the surroundings of the last fire empty.
- A fire stood on sloping ground and its parts floated. Level the ground under every fire, shrine and set-piece.
- A level that only the bot's happy path was tried on had a trap off the path. Walk the edges in the tour.
- A boss the bot could not make use its signature move (it stood too close) looked balanced and was not. Read
  `hitsBy` and check every attack actually lands on somebody.

## Your report

When you stop, write `shots/l<N>/REPORT.md` and return the same text: what you built (the level in three lines, the
boss's moves, any new kinds), the bot numbers from "Done means", the intro and ending card text, what is unfinished
or unverified, and any engine change you wanted and could not make. Keep it under 60 lines. Keep working notes in
`shots/l<N>/notes.md` as you go, so a long session loses nothing.
