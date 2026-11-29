# bhasma

A three.js/Vite souls-like. How to run, test and publish it is in [README.md](README.md); how to build a level is in
[BUILDING-LEVELS.md](BUILDING-LEVELS.md).

- **Push to `main` freely once tests and CI pass**: commit and push without asking first. The repo has no CI on
  `main` and no `npm test` yet, so today "tests" means the local checks for what the change touches
  (`node tools/play.mjs --level N --check`, a bot run, `npm run build`: README, Playtest bot).
- **Only the owner releases**: pushing a `v*` tag publishes the game at abhishekraok.github.io/bhasma. Never create
  or push one, or run the Pages workflow, unless the owner asks.
