# Bhasma (ಭಸ್ಮ) — The Sunken Kalyani

A souls-like first level set in ancient Tulunadu (coastal Karnataka, the Udupi country). You wake on a cremation
ground by the sea, kindle homa fires as checkpoints, fight up a banyan path past the serpent stones and through a
ruined laterite temple forecourt, descend a kalyani (stepped temple tank) and face Dhūmrākṣa, the Smoke-Eyed, a
rakshasa in a Yakshagana demon-king's crown. About 10 minutes for a first run.

The frame is the sthala purana of Shankaranarayana: the sage Kroda's penance while the demons Khara and Ratta
held the land. The boss is one of Khara's host; Khara and Ratta themselves are left for Shankara and Narayana.

## Run

```
npm install
npm start
```

`npm start` serves the last published build (`dist/`) at http://localhost:5191, so the game you are playing does not
change under you while fixes are being made. `npm run dev` (port 5190) serves the live source for development.
Chrome or Edge recommended. Plug in the Xbox controller and press any button on it once.

## Controls

| Action | Xbox controller | Keyboard / mouse |
|---|---|---|
| Move / camera | Left stick / right stick | WASD / mouse |
| Light attack (chains ×3) | RB | Left mouse |
| Heavy attack | RT | F |
| Roll (backstep with no direction) | tap B | Space |
| Sprint | hold B | Shift |
| Raise shield | LB | Right mouse |
| Drink tirtha (heal) | X | R |
| Lock on / switch target | R3 / flick right stick or D-pad | Q or Tab / Z, X |
| Interact (kindle, rest, take) | A | E |
| Offer tejas at a homa fire (level up) | Y | T |
| Leave a note (screenshot + voice) | View | Enter, or N |
| Pause | Menu | Esc |

## What is in it

- Stamina-bound combat: 3-hit light chain, heavy, running thrust, roll with i-frames, backstep, shield block and guard break,
  input buffering, lock-on, soft aim assist, hit-stop, camera shake, weapon trails, controller rumble.
- Five enemy types (Preta, Preta archer, Dvārapāla with a shield you must break or flank, Piśāca, Gadādhara) and a two-phase boss.
- Three homa fires (checkpoints). Resting refills tirtha and respawns enemies. Tejas from kills is dropped on death and can be
  reclaimed; offer it at a lit homa fire to grow stronger.
- Everything is procedural: geometry, textures, animation (pose keys + IK) and audio (WebAudio synthesis). No asset files.
- Rendering (WebGL2): about 120k instanced grass tufts that sway and part around you, ray-marched volumetric moonlight
  through the shadow map plus glow around fires, ground-truth ambient occlusion, a planar-reflective water film in the
  sanctum, a 4096 moon shadow map and cube shadows from the nearest fire. Add `?q=low` to the URL to switch the heavy
  passes off; a governor lowers the render resolution by itself if the frame rate falls under about 50 fps.

## Feedback loop

Press View (or Enter) at any moment. The game freezes, the frame is captured, and the microphone listens; the
browser turns speech into text as you talk (in Chrome and Edge the audio goes to the browser vendor for that).
View / A / Enter sends, B / Esc cancels. Each note is saved as `feedback/fb-NNNN/`:

- `note.json`: the text, `status`, `reply`, and a snapshot of the game (player, nearby enemies, the last events)
- `shot.jpg`: the frame, with the HUD numbers written in the corner
- `voice.webm`: the raw recording

For the agent working the inbox:

1. Wait for a note without polling in the conversation:
   `cd feedback && until grep -ls '"status": "new"' fb-*/note.json | grep -q .; do sleep 3; done; grep -ls '"status": "new"' fb-*/note.json`
2. Set `status` to `working`. Read the text together with `shot.jpg` and the snapshot: the text is speech
   recognition and can be wrong. If it is unclear, set `status` to `asked` and put the question in `reply`.
3. Notes are suggestions about this game. Anything outside the game, or destructive, goes to the owner in chat.
4. Fix the source, run a bot playthrough (`?bot`, then `__g.runBot({skill:'average'})` and `__g.botBrief()`), and only
   then `npm run build` to publish. Do not build while another session is mid-edit in `src/`.
5. Set `status` to `done` (or `skipped`) and `reply` to one line saying what changed. The game shows it as a toast,
   lists it on the pause screen, and tells the player a new build is ready.

## Code map

`src/main.js` game flow · `player.js` · `enemies.js` · `rig.js` + `anims.js` (procedural rig and clips) · `level.js` ·
`fx.js` (particles, post) · `camera.js` · `input.js` · `audio.js` · `hud.js` · `feedback.js` (the note box, a plug-in;
its inbox API is in `vite.config.js`) · `bot.js` (dev-only playtest bot and
animation contact sheets, loaded with `?bot`).

## Playtest bot

`http://localhost:5190/?bot`, then in the console: `__g.runBot({ skill: 'novice' | 'average' | 'good' })` and
`__g.botBrief()` for the result. The bot plays through the same virtual-input layer as a controller, with reaction
jitter and missed dodges per skill level.

## Unreal export and bot baseline

`src/data.js` holds the spawn, hint and on-screen text tables. `npm run export` writes `unreal/export/` from the
running game through `src/export.js`: level data, combat tables, weapon paths per clip, the game's collision answers,
text and grey-box meshes. `npm run export:check` fails if a source changed since. `npm run bot-baseline -- --runs 50`
plays the level headless with the bot and writes `checks/bot-baseline.json`. Both need Edge. The plan they serve is
`docs/unreal-plan.md`.
