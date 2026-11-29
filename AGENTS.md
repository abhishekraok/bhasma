# bhasma

A three.js/Vite souls-like. How to run, test and publish it is in [README.md](README.md); how to build a level is in
[BUILDING-LEVELS.md](BUILDING-LEVELS.md).

- **Push to `main` freely once tests and CI pass**: commit and push without asking first. "Tests" means `npm test`
  (about a minute; CI can run only its build and melee check), plus a bot run when the change touches combat or a
  level (README, Playtest bot).
- **Only the owner releases**: pushing a `v*` tag publishes the game at abhishekraok.github.io/bhasma. Never create
  or push one, or run the Pages workflow, unless the owner asks.
