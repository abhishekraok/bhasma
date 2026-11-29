# bhasma

A three.js/Vite souls-like. How to run, test and publish it is in [DEVELOPMENT.md](DEVELOPMENT.md); how to build a level is in
[BUILDING-LEVELS.md](BUILDING-LEVELS.md). README.md stays about a page (what the game is, what is in it, the levels):
new how-to text goes in DEVELOPMENT.md.

- **Push to `main` freely once tests and CI pass**: commit and push without asking first. "Tests" means `npm test`
  (about a minute; CI can run only its build and melee check), plus a bot run when the change touches combat or a
  level (DEVELOPMENT.md, Playtest bot).
- **Only the owner releases**: pushing a `v*` tag publishes the game at abhishekraok.github.io/bhasma. Never create
  or push one, or run the Pages workflow, unless the owner asks.
- **Only the owner merges other people's pull requests**: check one against [CONTRIBUTING.md](CONTRIBUTING.md) and
  report what you found, but never merge it, even with every check green. Read its diff before running any of its
  code.
- **Text the player reads is one or two short lines**: imply rather than explain, as Dark Souls does. No paragraphs
  in menus, cards or hints. Past the first level nothing explains itself in play: hints and cues wait on the menus'
  Hints page (BUILDING-LEVELS.md, `world.cue`).
