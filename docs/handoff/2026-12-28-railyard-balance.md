# Railyard and full-run balance, 20 seeds per map (2026-12-28, base `8bdd8a2`)

**Decision: keep `BOSS.enrageCap = 100`.** No sim or balance code changed.

## 100 vs 110, full runs (100 runs each, same seeds)

| Map | Wins 100 | Wins 110 | Boss losses 100 | Boss losses 110 | Pre-boss wipes (both) |
|---|---:|---:|---:|---:|---:|
| City | 16/20 | 16/20 | 1 | 1 | 3 |
| Camp | 16/20 | 18/20 | 2 | 0 | 2 |
| Farm | 17/20 | 17/20 | 1 | 1 | 2 |
| Hospital | 11/20 | 13/20 | 3 | 1 | 6 |
| Railyard | 11/20 | 12/20 | 2 | 1 | 7 |
| **Total** | **71/100** | **76/100** | **9** | **4** | **20** |

Boss kill time, min/median/max: 67/92/128 s at 100, 67/92/139 s at 110. No kill under 60 s.

The target is 60–70 wins. 100 is one win above it, 110 is six above it and removes more than half of the boss losses. 110 turns five enrage losses into wins (Camp 8 and 10, Hospital 15 and 16, Railyard 10) and changes no other outcome.

Five-minute runs (10 seeds per map): identical at both caps, 32/50 wins. A test run scales `enrageAfter` to 100 s, so neither cap applies.

## Railyard seeds 1 and 4

Both wipe before the boss, at 680 s and 712 s. The enrage cap cannot affect them.

**No map, spawn or sim bug found. These are attrition wipes late in the wave schedule.**

- Seed 1: team level 17, several heroes near 2–30% health after minute 10, three go down between 660 s and 663 s with no pack within 250 units.
- Seed 4: heroes go down between 702 s and 712 s while kiting on the west side, with shamblers, runners, spitters and brutes around them.
- Switch 2 at (2250, 1575) is not involved. The closest hero down in either wipe window is about 1,500 units away.
- Stuck check (share of advancing ticks where a bot pushes but does not move): 0.5–4% on Railyard seeds 1–5, up to 11% on other maps. Longest stop of 2 s or more: 3.9 s on Railyard, 8.6 s on Camp, 17.6 s on City.
- Downs within 40 units of a solid: 11/49 on Railyard seeds 1–5, 22/89 on seeds 1 and 4 of the other four maps.

## Sample size

- Seeds 1–10 give 33/50 at cap 100, the same as the v6 re-judge. Seeds 11–20 give 38/50.
- Railyard is 4/10 on seeds 1–10 and 7/10 on seeds 11–20. The 4/10 was mostly a small sample. Over 20 seeds it ties Hospital as the hardest map.
- Teams repeat every 10 seeds, so 20 seeds are 10 teams played twice per map. The team matters a lot: across all maps, the seed 5 team wins 3/10 and the seed 1 team 4/10, while three other teams win 9/10.

## Not checked

- These are bot runs. They do not show how hard the game feels to people.
- Caps other than 100 and 110 were not run.
- The 17.6 s stop on City seed 1 near (784, 1709), around 108 s, was seen and not investigated.

## Reproduce

From `game/`: `npm run bots -- --fast --length full --map railyard --from 1 --seeds 20`.
For cap 110, set `BOSS.enrageCap` in `shared/data/boss.ts` for the run. The sweep here set it in memory from a wrapper outside the repo.

## Comment cleanup

`no-comments` pass on `geometry.ts`, `predict.ts`, `inputFocus.ts`, `markers.ts`, `circles.ts` and `overlay.ts`: comment markers went from 154 to 93. The code with comments stripped is unchanged. No `useEffect` anywhere in the code.

Kept comments are contracts, units and reasons the code does not show. Some cover surprises a rename would remove better: the numbered `type == 0…12` branches in the circle shader, `EDGE`/`GAP` in `markers.ts`, and the `-1` boss key in `overlay.ts`.
