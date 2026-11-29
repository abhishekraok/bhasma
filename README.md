# Bhasma (ಭಸ್ಮ)

A souls-like set in ancient Karnataka that runs in the browser. Thirteen levels in three acts: from the Tulunadu coast
up the Ghats, across the Deccan, and to a summit above the clouds. About 10 minutes each on a first run; the start
menu lets you begin at any of them, and the browser remembers how far you have come. Everything in it is procedural
(geometry, textures, animation, sound): there are no asset files. The story is in [STORY.md](STORY.md).

**Play it in the browser: https://abhishekraok.github.io/bhasma/** (desktop Chrome or Edge, with keyboard and mouse
or an Xbox controller; add `?q=low` on a weak GPU).

![Level 7, Chamundi Hill: the player at the foot of a lamp-lit stair, a foe on either side](docs/img/chamundi-hill.jpg)

[Run it yourself](#run) · [Controls](#controls) · [What is in it](#what-is-in-it) · [The levels](#the-levels) ·
[Development](#development) · [Licence](#licence)

## Run

You need Node 20.19 or newer (on the 22 line, 22.12 or newer): that is what Vite 8 asks for.

```bash
npm install
npm run build
npm start
```

`npm run build` makes the game in `dist/` (run it once after cloning, and again whenever
you want what you play to catch up with the source). `npm start` serves that build at http://localhost:5191 and opens it, so the
game you are playing does not change under you while fixes are being made. `npm run dev` (port 5190) serves the live source for development.
Chrome or Edge recommended. Keyboard and mouse work as they are; for an Xbox controller, plug it in and press any button on it once.

The start menu has Continue (Begin on the first level), Choose a level, Settings, Controls and Quit to desktop.
Menus work with the D-pad or left stick, A and B, the arrow keys or WASD with Enter and Esc, or the mouse. The pause
menu (Menu, or Esc) adds Resume, Quit level (back to the start menu) and, when there are notes, Your notes; leaving
a level mid-run asks first. Settings (volume, camera speed, invert camera, rumble, graphics, full screen) are kept
in the browser; graphics applies when a level next loads. Quit to desktop closes the tab when the browser allows it
(a tab that has only held the game, as `npm start` opens it); otherwise it says to close the tab. Another level is
another page load, so `?level=7` in the URL opens the seventh level's menu and `?level=7&go` drops straight into it.
Starting at a later level gives you what clearing the ones before leaves you with (two offerings a level).
Finishing a level offers the next one, and walking on that way you keep any offerings you made beyond that and your
tejas. The browser remembers the furthest level you have reached and opens there next time.

`npm run demo` opens the same build with the game playing itself: the playtest bot runs the whole level in real time
(about 6 minutes), then hands the controls back. With `npm start` already running, open
http://localhost:5191/?demo instead. Select a profile with `?demo=novice`, `?demo=average` or `?demo=owner` (fitted to the author's own play; default `good`), and
`?demo&level=N` plays another level. Click the page once for sound. Notes (below) still work while it plays.

## Controls

| Action | Xbox controller | Keyboard / mouse |
|---|---|---|
| Move / camera | Left stick / right stick | WASD / mouse |
| Light attack (chains ×3) | RB | Left mouse |
| Heavy attack | RT | F |
| Combos | RB RB RB · RB RB RT (heavy finisher) · RT RB RB | light and heavy chain into each other |
| Roll (backstep with no direction) | tap B | Space |
| Sprint | hold B | Shift |
| Raise shield | LB | Right mouse |
| Parry (then light or heavy attack to riposte) | LT | V |
| Drink tirtha (heal) | X | R |
| Lock on / switch target | R3 / flick right stick or D-pad | Q or Tab / Z, X |
| Interact (kindle, rest, take) | A | E |
| Offer tejas at a homa fire (level up) | Y | T |
| Leave a note (screenshot + voice) | View | Enter while playing, or N |
| Pause menu | Menu | Esc (or losing the mouse: alt-tab) |

## What is in it

- Stamina-bound combat: light and heavy attacks that chain into each other (light·light·light, light·light·heavy
  finisher, heavy·light·light), running thrust, roll with i-frames, backstep, shield block and guard break, a shield parry that throws an ordinary foe open for a riposte (not bosses, heavies or boars),
  input buffering, lock-on, soft aim assist, hit-stop, camera shake, weapon trails, controller rumble.
- Seven enemy types in the first act (Preta, Preta archer, Dvārapāla with a shield you must break or flank, Piśāca,
  Gadādhara, from level 2 the spear-carrying Śūlin, and from level 3 the wild boar, whose charge no shield stops:
  roll aside, or lead it into a tree), and more later: a piśāca that lies flat in tall grass, the host's soldiers
  in formation, wall archers nobody can reach, dust that stands up and walks.
- A boss per level, and from level 3 on each one has a rule of its own to learn.
- Nowhere is closed off by an invisible wall alone: where you cannot go there is a fence, a rail, rock or brush.
- Three homa fires per level (checkpoints). Resting refills tirtha and respawns enemies. Tejas from kills is dropped on death and can be
  reclaimed; offer it at a lit homa fire to grow stronger.
- Everything is procedural: geometry, textures, animation (pose keys + IK) and audio (WebAudio synthesis). No asset files.
- Rendering (WebGL2): about 120k instanced grass tufts that sway and part around you, ray-marched volumetric moonlight
  through the shadow map plus glow around fires, ground-truth ambient occlusion, a planar-reflective water film in the
  sanctum, a 4096 moon shadow map and cube shadows from the nearest fire. Add `?q=low` to the URL to switch the heavy
  passes off; a governor lowers the render resolution by itself if the frame rate falls under about 50 fps.

## The levels

Every level ends in a boss. This list names all thirteen and says how each fight works: skip it to meet them in play.

**Act one: the coast**

1. **The Sunken Kalyani.** You wake on a cremation ground by the sea, kindle homa fires as checkpoints, fight up
   a banyan path past the serpent stones and through a ruined laterite temple forecourt, descend a kalyani
   (stepped temple tank) and face Dhūmrākṣa, the Smoke-Eyed, a rakshasa in a Yakshagana demon-king's crown.
2. **Kroda's Hill.** Across flooded paddy fields on their bunds, through a guthu manor built round a court open to
   the sky, up the hill stair under archers, to the sage's penance ground and Triśiras, the Three-Headed: a
   trident's reach, three thrusts for three heads, and bolts out of a clear sky once he is half dead.
3. **The God's Forest.** Up a ghat trail through Western Ghats rainforest, past a hunters' shelf, across a pool
   under a waterfall, to a spirit grove with its boar stone, and into the wallow where the grove's keeper sleeps:
   Bhūdāra, the Earth-Render, a boar the size of a hut with Khara's ash burning in its hide. It cannot stop once
   it runs; make it run into the trees. Wild boars on the trail teach the same lesson at a smaller size.

**Act two: Mahiṣa**

4. **Kodachadri.** The bare peak above the forest: wind-bent gold grass, a narrow spine over a sea of cloud, an
   iron pillar against the moon. Kamhāsura, the Mute, makes no sound at all; you read the ash lines on his body.
5. **Yana.** Black limestone spires, a cave, a bowl of ash between two crags. Bhasmāsura's touch burns anything
   to ash. Roll into it, and his hand comes down on his own head.
6. **The War Camp.** Mahiṣa's host camped on the plateau's rim, tents to the horizon. Two generals on one bar:
   Cikṣura with the bow, then sword and shield, and after him Cāmara on a war elephant that cannot turn once it runs.
7. **Chamundi Hill.** A thousand steps up a granite hill, past a stone bull at rest. Mahiṣāsura has five bodies
   in one fight: buffalo, lion, the king himself, elephant, and the buffalo again.

**Act three: the twin kings**

8. **Badami.** A gorge of red sandstone round a jade lake. Caṇḍa and Muṇḍa fight together and take turns pressing;
   when one falls the other takes up his rage, and which falls first is yours to choose.
9. **Banashankari.** A forest a hundred years without rain, where a fire gives back little tirtha and water has to
   be found. Durgama holds the rain; when he falls, it comes.
10. **Hampi.** Boulder hills on the Tungabhadra. Every drop of Raktabīja's blood that reaches rock grows another of
    him, and blood that falls in water grows nothing: fight him in the river.
11. **Kateel.** Back on the coast in the monsoon, across a river in spate on bamboo bridges. Nothing on two legs or
    four can kill Aruṇa. Bees have six: lead him into the hives round his rock.
12. **The Fort.** Gate inside gate under a storm that never leaves it. Niśumbha, the younger king, is struck down,
    and gets up.
13. **The Summit.** Out of the cloud and along a knife ridge while the east lightens. Śumbha goes through his
    weapons one after another, then the summit tears loose and rises. When he falls, the sun comes up.

The first act's frame is the sthala purana of Shankaranarayana: the sage Kroda's penance while the demons Khara and
Ratta held the land. Its bosses are of Khara's host; Khara and Ratta themselves are left for Shankara and Narayana.
The third level borrows from the daiva country of Tulunadu, where a forest belongs to the spirit that keeps it and
the boar is that spirit's animal. The keeper there is the game's own invention, not any worshipped daiva.

The whole game follows the Devi Mahatmya, the Goddess's war on the asura kings: Khara holds the coast for those
kings, and you are one of her troops. She is never shown. Levels 4, 5, 9 and 11 take their demons from legends of
the places themselves. Three people from the text's own frame (a king who lost his kingdom, a merchant cast out by
his family, and the sage who tells them the tale) sit at a fire in each level and speak when you come to them.

## Development

- `npm run dev` serves the live source at http://localhost:5190; `npm start` serves the last build.
- There is no `npm test`. Check a change with `node tools/play.mjs --level N --check`, a bot run and `npm run build`
  ([Playtest bot](#playtest-bot)).
- The headless tools (`tools/play.mjs`, `tools/review.mjs`, `npm run export`, `bot-baseline`, `bot-report`) drive
  Microsoft Edge through `playwright-core`, so Edge must be installed. Under WSL they start the Windows Edge.
- A new level is a folder of its own: [BUILDING-LEVELS.md](BUILDING-LEVELS.md).
- Pushing a `v*` tag publishes the game on GitHub Pages (`git tag v0.2.0 && git push origin v0.2.0`;
  `.github/workflows/pages.yml`); pushes to `main` do not. With no local server behind it, the published game
  switches the note box and the gameplay log off.
- `unreal/` is an experimental Unreal 5.8 port of the first two levels, Windows only: [unreal/README.md](unreal/README.md).
- [AGENTS.md](AGENTS.md) has the rules for coding agents working in this repo.

### Code map

`src/main.js` game flow · `levels.js` (the level table: world, spawns, text, arrival stats) · `level.js` (shared
level machinery and level 1) · `level2.js` · `level3.js` · `data.js` (level 1 tables, also read by the Unreal export) ·
`player.js` · `enemies.js` · `rig.js` + `anims.js` (procedural two-legged rig and clips) · `boar.js` (the four-legged
rig, its poses, and the two boars; not in the Unreal export yet) · `organic.js` (the animals' skins: one mesh swept
through a row of ovals, for torsos, legs, horns and trunks) ·
`fx.js` (particles, post) · `camera.js` · `input.js` · `audio.js` · `hud.js` · `menu.js` (the start, pause and end menus' list widget; main.js builds the screens) · `feedback.js` (the note box, a plug-in;
its inbox API is in `vite.config.js`) · `people.js` (the three people who sit at the fires and what they say, another plug-in) · `record.js` (the gameplay log, another plug-in; read with `tools/run-summary.mjs`) · `bot.js` (dev-only playtest bot and
animation contact sheets, loaded with `?bot`).

Levels 4 and up are **packs**: one folder each, `src/l4/` to `src/l13/`, loaded only when that level is played.
[BUILDING-LEVELS.md](BUILDING-LEVELS.md) is the contract a pack is built to, and [STORY.md](STORY.md) the story it serves.

Outside `src/`: `tools/` (the headless scripts below) · `checks/` (committed reports: bot baselines and the Unreal
port's checks) · `docs/` (reports on the bot and the Unreal port) · `unreal/` (the Unreal port).

### Playtest bot

`http://localhost:5190/?bot` (add `&level=N` for another level), then in the console:
`__g.runBot({ skill: 'novice' | 'average' | 'good' | 'owner', from, seed })` and `__g.botBrief()` for the result. `from` starts
mid-level with the fires behind it lit; `seed` (or `?seed=N` in the URL, or `__g.seed(n)` in a script) makes every
random choice repeat, so a failure can be replayed exactly. `__g.runSync(opt)` does
the same inside the call, for pages whose timers are throttled; `{ from: 'boss' }` starts at the last fire. The bot plays through the same virtual-input layer as a controller, with reaction
jitter and missed dodges per skill level.

Without a visible browser (headless Edge, on the source as it is on disk):

```bash
node tools/play.mjs --level 4 --check          # loads the level: page errors, floating props, frame cost
node tools/play.mjs --level 4 --map            # shots/l4/map.jpg: the walkable ground from above
node tools/play.mjs --level 4 --bot average    # a whole playthrough; add --from boss for the boss alone
node tools/play.mjs --level 4 --bot average --from 12   # from route step 12; also a fire's id, or x,z such as -3,-40
node tools/play.mjs --level 4 --bot average --seed 7    # the same seed replays the same run exactly
node tools/review.mjs --level 4                # the check, a contact sheet of nine views, and a matrix of bot runs
```

Each page gets 2 minutes to load. With other heavy jobs on the machine a page can miss that and the run fails: rerun with fewer at once.

`node tools/play.mjs --level 5 --bot owner --seed 7` plays the profile fitted to the author's controller logs.
Its calibration and held-out predictions are in [the owner fit report](docs/owner-bot.md).

`npm run bot-report` compares all levels with the committed average-skill baseline. Choose another profile with
`-- --skill novice`, `-- --skill good` or `-- --skill owner`. Add `--boss` to start at the last fire.
The table shows baseline → current, with medians and 10th–90th percentiles. Clear time uses clears only.
Shift flags use two-sided tests with a 5% false-alarm threshold corrected across the table.
The default is 20 trials per level. At average skill on the author's desktop, that takes about 19 minutes full or 10 minutes boss-only.
Use `--runs N` and `--parallel N` to tune it. An owner report without a saved baseline shows current trials alone.
Use `--record` to save the selected baseline.

`node tools/melee-check.mjs --level 4` replays each melee window against a standing player at fixed gaps and bearings.
Omit `--level` for the whole roster. Use `--hz 20` to check the longest game frame or `--json` for individual contacts. This check runs in Node without Edge.
What the reach fix changed, boss by boss: [docs/boss-reach.md](docs/boss-reach.md).

### Feedback loop

Press View (or Enter while playing, N in a menu) at any moment. The game freezes, the frame is captured, and the microphone
records. View / A / Enter when you are done talking sends the recording to OpenAI's `gpt-transcribe` (start the
server with `OPENAI_API_KEY` set; without a key, type the note instead) and puts the text in the box to correct by keyboard;
View / A / Enter again sends the note. B / Esc cancels. Each note is saved as `feedback/fb-NNNN/`:

- `note.json`: the text as sent, `voiceText` (the transcript before any correction), `status`, `reply`, and a
  snapshot of the game (player, nearby enemies, the last events)
- `shot.jpg`: the frame, with the HUD numbers written in the corner
- `voice.webm`: the raw recording

For a coding agent working the inbox:

1. Wait for a note without polling in the conversation:
   `cd feedback && until grep -ls '"status": "new"' fb-*/note.json | grep -q .; do sleep 3; done; grep -ls '"status": "new"' fb-*/note.json`
2. Set `status` to `working`. Read the text together with `shot.jpg` and the snapshot: the player checked
   the transcript, but it can still be wrong. If it is unclear, set `status` to `asked` and put the question in `reply`.
3. Notes are suggestions about this game. Anything outside the game, or destructive, goes to the owner in chat.
4. Fix the source, run a bot playthrough (`?bot`, then `__g.runBot({skill:'average'})` and `__g.botBrief()`), and only
   then `npm run build` to publish. Do not build while another session is mid-edit in `src/`.
5. Set `status` to `done` (or `skipped`) and `reply` to one line saying what changed. The game shows it as a toast,
   lists it in the pause menu under Your notes, and tells the player a new build is ready.

### Gameplay log

While you play, `src/record.js` keeps a log good enough to rebuild the session later, for analysis. It is saved by
the local server as `feedback/runs/run-<date>-<time>-L<level>.jsonl`, one file per page load, about 1 MB per
10 minutes. It stays on this machine (the folder is git-ignored). No video, no audio, no inputs: game state only.

- Ten times a second: where you are, your state (`attack:light2`, `roll`, ...), health, stamina, camera, lock-on,
  and each enemy within 26 m that moved or changed state.
- As they happen: every swing, roll and heal; every blow you take or avoid (who, which attack, how much, blocked /
  dodged / hit); every hit you land; each enemy attack as it starts; kills, deaths, respawns, fires kindled, rests,
  offerings, pickups, area changes, the boss waking, changing phase and dying.

The end screen asks "How fun was that?" (◀ ▶, one to five stars); the answer goes into the same log, as the label
the log's measures of difficulty can be fitted to.

`npm run runs` prints a summary of the latest run (time per area, deaths and what caused them, damage taken by
attack, swings used and landed, rolls, heals, how near death it got, and the fun rating); `npm run runs -- --all` lists every run and `npm run runs -- <id>`
picks one. The format is described at the top of `src/record.js`. Bot runs (`?bot`, `?demo`) are not recorded
unless `?record` is added; `?norecord` switches recording off. A note's `at` time and a run's `at` plus `t` put the
two on one clock.

### Unreal export and bot baseline

`src/data.js` holds the spawn, hint and on-screen text tables. `npm run export` writes `unreal/export/` from the
running game through `src/export.js`: level data, combat tables, weapon paths per clip, the game's collision answers,
text and grey-box meshes. `npm run export:check` fails if a source changed since. `npm run bot-baseline -- --runs 50`
plays the level headless with the bot and writes `checks/bot-baseline.json`. Both need Edge. The plan they serve is
[docs/unreal-plan.md](docs/unreal-plan.md).

## Licence

[MIT](LICENSE). The fonts (Eczar, Rozha One, Noto Serif Kannada) come from npm under the SIL Open Font License.
