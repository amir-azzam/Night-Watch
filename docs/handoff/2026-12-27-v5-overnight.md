# Handoff: v5 overnight (written 2026-12-26 23:35, updated as work lands)

## State
- main at d32f782. v4 features, server and client merged (PRs #37 to #44). Typecheck, 427 tests and build pass.
- The user rejected the Sonnet-built 3D look. All 3D visual work now goes to gpt-6.3-astra (falls back to Claude Opus 5.6 when Astra hits a limit).
- Council v4 report: docs/council-v4.md.

## Running overnight
- Astra characters worker: branch `art/v5-characters`, heroes, zombies, boss, animation. Self-scores against characters/art and characters/maps/heroes until every score is 9 or more. Log in docs/screens/v5/chars/log.md.
- Astra maps worker: branch `art/v5-maps`, all 5 maps, props, lighting, camera, lobby thumbnails. Log in docs/screens/v5/maps/log.md.
- Brief: /tmp scratchpad astra3d-common.md (copied below in Next if lost).

## Paused (cancelled, nothing merged)
- F1 server fixes from council v4: diagonal corner traps on city, camp, farm (6.8%, 2.6%, 2.5% dead stops; repros in docs/council-v4.md), full auto dash landing in warnings, movement bonus using held input, full-run boss easier than minutes 8 to 11, rail yard spawn inside switch 2's circle, quest step label field, delete client/anim/sheets.ts and test/v2.test.ts sheet parts.
- F2 and F4 (render and props) are superseded by the Astra work.

## Next
1. Review and merge the two Astra PRs (check tsc, tests, build, perf: 60 fps, p99 under 25 ms, about 180 draw calls, 600k triangles at minute 12).
2. Council of judges (Opus 5.6, gpt-6.2-sol, gemini-4-neon) on the new 3D against characters/maps concept art; send low scores back to Astra.
3. Redo F1 server fixes with Sonnet 5.6 high.
4. Final test, share link, playtest 4 with the user.

## Rules
- Safety shutdown is scheduled for 2026-12-27 08:00 (`shutdown -c` cancels).
- Never broad pkill cloudflared.
