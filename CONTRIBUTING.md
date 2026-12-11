# Contributing to Bhasma

A contribution is welcome when it is easy to verify: one change, the checks passing, and proof that you played it.
Nothing is merged on trust.

## Welcome

- **Bug fixes** that come with a way to see the bug: a bot command with a seed, a script for `tools/play.mjs`, or a
  recorded play and the moment in it to look at.
- **Performance fixes**, with the frame cost before and after (`node tools/play.mjs --level N --check` prints `frameMs`).
- **Balance changes** to one foe or one boss, with what the bot did before and after.
- **New levels** that can be played and checked without you: see [A new level](#a-new-level).
- **Typos and corrections** to the documentation.

## Not welcome

- Downloaded assets or new dependencies. Everything in the game is made by code: geometry, textures, animation, sound.
- Changes to the story, or to the words of the existing levels.
- Refactors, reformatting, renames, and moves to another framework or to TypeScript.
- A pull request that does several things. Send them one at a time.
- Anything that cannot be checked: "it feels better" with no run that shows it.

## What to send with a pull request

1. **`npm test` passes.** It takes about a minute and needs Microsoft Edge ([DEVELOPMENT.md](DEVELOPMENT.md#working-on-the-code)).
   GitHub runs the checks that need no browser. We run the full suite again before merging.
2. **A bot run anyone can repeat**, when the change affects play. Give the command, its seed and the summary it
   printed, for example `node tools/play.mjs --level 4 --bot average --from boss --seed 7`. The same seed on the same
   code plays the same run, so we run it again and compare.
3. **A recorded play**, when the change affects play: you, playing each level the change touches.
   - Commit your change, then `npm run build` and `npm start`, and play. Every session is saved as
     `feedback/runs/run-<date>-<time>-L<level>.jsonl`: game state ten times a second and every combat event. No video,
     no sound, no key presses.
   - Zip the file and attach it to the pull request. Its first line names the commit it was played on, and says so if
     there were uncommitted changes. `npm run runs -- <file>` prints the summary we will read.
4. **A Before → After video**, when the change affects what players see, hear, or do. Attach a short clip per
   distinct scene, or link a review page with the clips. Start from the same point in both builds and use a
   scripted replay or repeat the moves by hand. Record the original gameplay first, then the proposed gameplay.
   Label both halves, show the relevant controls, and point out what to watch or listen for. Include game audio
   when sound changes. For a new level, show the approach or comparable base state before showing the new level.
   Include the build revisions and any setup differences, and check that reviewers can open and seek through the
   clip. Keep the video out of the Git diff.

A pull request without these is closed with a link to this page.

## A new level

A level is a pack of its own, `src/l<N>/`, plus its row in `PLAN` in `src/levels.js`. It is built to
[BUILDING-LEVELS.md](BUILDING-LEVELS.md) and follows the rules in [STORY.md](STORY.md). Before you build, open an
issue saying where it is set, who its boss is and the one rule of that fight.

With the pull request, in addition to the applicable items above:

- `npm test` finds the new pack by itself and checks that it loads with nothing floating.
- The route for the playtest bot is part of the level. Paste the output of `node tools/review.mjs --level N`: the
  check, a sheet of nine views (attach `shots/l<N>/sheet.jpg`) and a table of bot runs.
- The bot's numbers meet "Done means" in BUILDING-LEVELS.md: an average bot finishes the level, and beats the boss
  within three tries.
- The recorded play is of the whole level, from waking to the boss's fall.

## How a pull request is judged

- By the applicable checks and playtest evidence above.
- A balance change or a new level also by the bot report (`npm run bot-report`, about 20 minutes on a desktop with a
  good graphics card), which compares every level with the committed baselines. You may run it and paste its table.
- By whether the game is better for it. A change can pass every check and still be turned down.
