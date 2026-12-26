# Council of judges, v4 (commit 1bbf7cf)

3 judges on 3 models ran the game with bots and 2 real browser clients, and scored the 14 feedback items from `docs/plan-v4.md`.

## Scores

| # | Item | Opus 5.6 | gpt-6.2-sol | gemini-4-neon |
| --- | --- | --- | --- | --- |
| 1 | 3 C modes | 5 | 4 | 5 |
| 2 | Circle faster with more players | 5 | 5 | 5 |
| 3 | Enemies do not stop circle | 5 | 5 | 5 |
| 4 | Bigger circle | 5 | 5 | 5 |
| 5 | Chests open by standing | 5 | 5 | 5 |
| 6 | New maps | 4 | 3 | 3 |
| 7 | Three.js | 4 | 5 | 3 |
| 8 | 3D animations | 4 | 4 | 3 |
| 9 | Pause vote | 4 | 5 | 4 |
| 10 | Circles look like what they do | 4 | 4 | 5 |
| 11 | Gold-only unlocks | 5 | 5 | 5 |
| 12 | Music | 4 | 4 | 3 |
| 13 | Stuck on obstacles | 3 | 3 | 4 |
| 14 | More cards | 4 | 4 | 4 |

Measured by the judges: 1.5x circle fill with 2 players, no slowdown with 4 to 12 zombies inside, chest open at 0.47 to 0.50 s, 2 of 2 votes freeze the clock, gold-only unlocks.

## Agreed problems (2 or 3 judges)

- Props are flat untextured boxes next to Astra's detailed ground; no light pools; the turntable is flat.
- Hero look: an always-on bright outline around every body part (design-v4 says no outlines, seat color on the ring only), solid neon silhouettes when occluded, and the hero turns solid red in a crowd because every hit restarts a full-body flash.
- Diagonal dead stops in inside corners on city, camp and farm (6.8%, 2.6%, 2.5% of simulated diagonal walks; 0% on the new maps). Corner slip only runs for single-axis input; `closeGaps` leaves inside corners.
- Ranked upgrade cards say "Taken once".
- Quest text wrong on both new maps ("Roots destroyed", "Searched").
- Green zombie splats although green means healing.
- Music has no pause, card-pick or warning changes.
- Boss top cropped by the camera; warnings run under the HUD.
- Pause limit fails silently.
- The 2D renderer still ships (1.2 MB chunk).

## Single-judge problems kept

- Warning circle edges hidden under crowds (Sol).
- Full auto dash can land inside a warning when a prop shortens it (Sol).
- Blocked input counts as moving for movement bonuses (Sol).
- Esc aim selector saves but does not change the live mode; its dropdown is 20 px wide (Sol, Opus).
- Tall props fade out while they block you (Opus).
- Boss warnings pile up, about 10 overlapping circles with 4 players (Opus).
- Full-run boss easier than minutes 8 to 11: every team that reached her won (Opus, Gemini data).
- Noisy stipple dither on zombies in front of the hero (Gemini).
- No dodge roll, no upper-body attack mask, evolved weapons tint the body instead of changing the weapon, T-pose corpses, Kestil's blade sticks out (Gemini).
- Rail yard spawn starts inside switch 2's circle (Gemini).
- Heroes vanish fully on each invulnerable blink; 8 unlabeled goal arrows; black area at the south map edge; lobby thumbnails mixed (Opus).
- AudioContext created before a user gesture (Gemini).

## Difficulty

Bots: test runs won 14 of 30, 8 of 15 and 11 of 25; full runs won 13 of 20, 2 of 5 and 10 of 15. No boss fight under 71 s. All judges call it hard enough. In full runs every loss came before the boss.

## Not checked by any judge

Listening, real human difficulty, internet play, slower GPUs, 3 or more real browsers, a full 15-minute run by hand.
