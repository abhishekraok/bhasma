# Owner playtest fit

**On held-out L5, the owner bot cleared about three minutes early and usually died in a different place.** It predicted the owner's preference for light attacks (0/229 human swings were heavy, versus 2.2% for the fitted bot and 24.5% for average). Novice came closest on clear time. Average matched the owner's death count.

| L5, full route | Clears | Active seconds to clear | Deaths | Boss attempts | Most frequent death zone |
|---|---:|---:|---:|---:|---|
| Owner on controller | 1/1 | 572 | 1 | 2 | Ash Bowl (1/1) |
| **Owner bot** | 20/20 | **385 [312–513]** | **2 [0–4]** | **1 [1–2]** | Clefts (20/42) |
| Novice | 16/20 | 583 [372–959] | 5 [1–13] | 3.5 [1–9] | Ash Bowl (69/122) |
| Average | 20/20 | 373 [284–495] | 1 [0–3] | 1 [1–2] | Clefts (12/25) |
| Good | 20/20 | 346 [283–387] | 0 [0–1] | 1 [1–1] | Clefts (5/9) |

Medians [10th–90th percentiles], paired seeds 11–30. Times use `activeSeconds` from clears only (16 for novice), excluding pauses and respawn waits. Counts include trials capped at 1,500 s and unfinished attempts. Zone fractions count deaths on each run’s map. Five of the fitted bot’s Clefts deaths fall inside the older Black Stream boundary. In total, 35/42 fell before the arena. The bot reached the boss in a median 212 s versus the owner's 296 s. Only seed 16 reproduced his single death to the stamp followed by a second-try clear.

## Fit on L3 and L4

| Pooled training measure | Controller | Owner bot |
|---|---:|---:|
| Field rolls per 100 enemy attack starts | 16.7 | 11.1 |
| Field shield contacts per 100 starts, including guard breaks | 28.6 | 29.3 |
| Boss rolls per 100 starts | 142.2 | 95.0 |
| Heavy swings | 7/340 (2.1%) | 17/910 (1.9%) |
| Swings per active minute | 22.1 | 19.0 |
| Heal starts per active minute | 1.56 | 1.53 |
| Median HP at heal start | 46% | 41% |

The November 21–22 logs gave a median three-swing chain and a 50% HP threshold (upper quartile of 19 boss heal starts). In 27 matched successful dodges the median roll began 1.03 s after windup. Across 29 successful dodges the roll preceded contact by 0.13 s (middle half 0.07–0.20 s), selecting the 0.13 s timing-noise preset. Button latency is unobserved. Attack delay and opening choice retain the average settings.

Among eight defense settings on seeds 1–4, the first three rows gave a mean relative error of 23% (runner-up 30%). The winner survived dropping each seed in turn. It chooses rolls on 15% of field threats and 90% of boss threats, with up to 65% allocated to eligible blocks. The fit was frozen in `535e297` before opening L5. Four 3–19 s recordings were excluded.

**Training outcomes.** L3 bot median 269 s to clear. The owner was still on his first attempt at 384 s with zero deaths and 2.7% boss HP left when recording stopped. L4 bot median 455 s, zero deaths, one attempt. Owner 540 s, two deaths on the Crown, three attempts.

**Limits.** L5 field/boss rolls per 100 starts were 43/142 for the owner and 10/101 for the bot. The fitted boss dodge hit the grid ceiling. The bot reacts once per threat, while a player can roll repeatedly for spacing. The bot knows the route and the L5 boss dodge in advance. The owner went from player level 9 to 13 on L5. The standalone bot starts without carried currency and ended seed 11 at level 10. One held-out run and the single verdict that difficulty felt right give no estimate of how much harder a change can be before it feels wrong. The logs also predate parry and the change to enemy placement near fires.

## Reproduce

```sh
r=~/repos/bhasma/feedback/runs
node tools/fit-owner.mjs --parallel 5 "$r/run-20261121-160221-L3.jsonl" "$r/run-20261122-163952-L4.jsonl"
node tools/fit-owner.mjs --measure "$r/run-20261122-165143-L5.jsonl"
node tools/owner-sim.mjs --levels 5 --profiles owner,novice,average,good --seeds "$(seq -s, 11 30)" --parallel 5 --output /tmp/owner-l5.json
```

For a game change, `npm run bot-report -- --skill owner --parallel 5` compares all 13 levels with the [20-trial-per-level owner baseline](../checks/bot-report-full-owner.json). That command uses unseeded trials and elapsed clear time including respawns.

Codex session owner-bot, November 26, 2026. Based on the [gameplay recorder and playtest bot](../DEVELOPMENT.md#gameplay-log).
