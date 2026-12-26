# Council of judges, v3 (commit 690c5d2)

3 judges on 3 models each ran the game with bots and a headless browser, and scored the 16 feedback items from `docs/plan-v3.md`.

## Scores

| # | Item | Opus 5.6 | gpt-6.2-sol | gemini-4-neon |
| --- | --- | --- | --- | --- |
| 1 | Stuck on terrain | 4 | 5 | 5 |
| 2 | 3 cards, 2 for endgame | 5 | 5 | 5 |
| 3 | Card look | 4 | 4 | 5 |
| 4 | Card explanations | 4 | 4 | 5 |
| 5 | Builds | 4 | 4 | 4 |
| 6 | Third aim mode | 5 | 5 | 5 |
| 7 | Meta shop | 4 | 4 | 4 |
| 8 | Space dodge | 5 | 5 | 5 |
| 9 | Lag | 4 | 4 | 5 |
| 10 | Modern UI | 3 | 4 | 4 |
| 11 | Animations | 3 | 4 | 4 |
| 12 | Running and boss | 3 | 3 | 4 |
| 13 | Evolution and map quests | 3 | 3 | 3 |
| 14 | Hero redesign | 5 | 5 | 5 |
| 15 | Classes | 5 | 5 | 5 |
| 16 | Backstories | 4 | 5 | 5 |

No item differs by more than 1 point between judges, so no debate round was needed on scores.

## Agreed problems (2 or 3 judges)

- The game is easier than before. In 5-minute runs heroes go down 38% less, and city wins went from 2 of 6 to 6 of 6. Full runs were won 12 of 12, and the boss dies under the 60 s floor in several runs.
- The boss claw sweep converts degrees to radians twice (`game/server/sim/boss.ts:159`), so it covers 2 degrees, not 120. Confirmed by the orchestrator. This explains part of the easy boss.
- Goal text in 5-minute runs shows full-run numbers beside short-run counters.
- Evolution timing is uneven. Sivra and Tullo finish early, Dorrum late or never. Heal and block goals do not scale with player count.
- Off-screen markers: the Access card and chest marker inherits the level-up `.card` style and renders as a large block, and markers overlap the HUD.
- Finished sets can offer their 4th item and show "4 of 3".
- Torven has no evolved weapon strip.

## Single-judge problems kept

- Enemies flash solid white under fire (Opus).
- How to play cut off at 1280x720, and says the quest is under the timer (Opus, Gemini).
- HUD covers the boss (Opus).
- 24 items share 3 icons (Opus).
- Leaving at 0:00 pays 10 gold every time (Gemini).
- A disconnected player stalls card picks for 30 s (Sol).
- Two tabs on one profile can reclaim the wrong seat (Sol).
- Reload resets aim mode (Sol).
- Torven slides while firing (Sol).
- Extra projectile can do nothing for aura and nova weapons (Sol).
- Pella's evolved second burst is fixed at 18 damage (Gemini).
- 4-card offers clip below 900 px wide (Sol).
- Ability names clip descenders (Gemini).
- Set chips do not show the bonus text, and brute item drops get no marker (Gemini).
- A quick first loss pays less than the cheapest upgrade (Sol).

## Disputed

- Brontel's evolution: Opus measured 5:23 and 7:30 (near the 6 to 7 minute target), the others 4:28 to 5:23. Settled by re-measuring after the fixes, across 3 maps and team sizes 1 and 4.

## Not checked by any judge

Play over the internet, slower computers, human difficulty, sound, and 3 or more real browsers at once.
