# Boss reach fix

Enemy blows used to count only when the blade crossed the player, so a player hugging a boss stood inside the swing, and
giants swung above the 1.78 m hurt-box. Now the striking arm, a weapon's shaft, shields and tusks count too, and giants
aim down into the hurt-box. Bosses were then retuned (damage, recovery, tracking, follow-ups) to keep the average bot
inside the committed baseline (`npm run bot-report -- --boss`).

**Close-range misses fell from 684/978 to 0/978 for bosses and from 90/216 to 0/216 for ordinary enemies**
(`node tools/melee-check.mjs`, at 20 to 120 Hz). All 271 out-of-range controls still miss. Neither the boss-only nor
the full-level bot report flagged a shift.

| Boss | Close misses before → after | Median deaths | Median clear time, s | Median attempts |
|---|---:|---:|---:|---:|
| L1 Dhūmrākṣa | 54/54 → 0/54 | 0 → 0 | 97 → 82 | 1 → 1 |
| L2 Triśiras | 54/60 → 0/60 | 0 → 0 | 92 → 101 | 1 → 1 |
| L3 Bhūdāra | 0/54 → 0/54 | 0 → 0 | 104 → 145 | 1 → 1 |
| L4 Kamhāsura | 69/72 → 0/72 | 1 → 1 | 228 → 246 | 2 → 2 |
| L5 Bhasmāsura | 36/60 → 0/60 | 0 → 0 | 145 → 150 | 1 → 1 |
| L6 Cikṣura / Cāmara | 0/66 → 0/66 | 0 → 0 | 147 → 142 | 1 → 1 |
| L7 Mahiṣāsura | 42/84 → 0/84 | 0 → 0 | 189 → 153 | 1 → 1 |
| L8 Caṇḍa / Muṇḍa | 66/108 → 0/108 | 0 → 0 | 136 → 136 | 1 → 1 |
| L9 Durgama | 48/48 → 0/48 | 1 → 1 | 152 → 197 | 2 → 2 |
| L10 Raktabīja | 54/54 → 0/54 | 0 → 0 | 163 → 150 | 1 → 1 |
| L11 Aruṇa | 72/90 → 0/90 | 0 → 1 | 162 → 218 | 1 → 2 |
| L12 Niśumbha | 51/78 → 0/78 | 1 → 1.5 | 280 → 348 | 2 → 2.5 |
| L13 Śumbha | 138/150 → 0/150 | 1 → 1 | 341 → 312 | 2 → 2 |

Boss-only average bot, 20 trials each; deaths, time and attempts are medians.

**Limits.** Aruṇa and Niśumbha got harder without being flagged; the tuning was iterated four times against the same
baseline, and 20 trials only catch large shifts. The melee check places a standing target on flat ground, so slopes
and human dodge timing are untested. The committed `checks/bot-report-*.json` baselines, the owner one included, were
recorded before this fix.

Codex job boss-reach, merged in d269776 (2026-11-26).
