# Handoff: playtest-2 round finished, next is the online playtest

## Goal
The user and up to 3 friends play this co-op zombie survivors browser game online together. It's inspired by League of Legends' Swarm mode, with all-original heroes and art. The user's PC hosts it, and a free Cloudflare quick tunnel shares it.

## Where things are
| What | Where |
|---|---|
| Game code | `game/`: Node + ws server, Phaser client. The server is authoritative, and the sim in `server/sim` is pure (no ws). |
| Research | `docs/swarm-mechanics.md` |
| Plans | `docs/plan-v1.md`, `docs/plan-v2.md` (the user's 17 feedback items and shared formats), `docs/design-v2.md` (the numbers) |
| Heroes | `characters/heroes.json` (10 heroes, 4 abilities each on Q, E, F and R) and `characters/art/` (concept art) |
| Sprite sheets | v1 side view in `characters/sheets/`. The 4-direction set in `characters/sheets4/` is imported into `game/public/art/sheets4/` by `game/scripts/import-sheets4.py`. |
| Maps | city from `characters/maps/gemini/overrun_city`, camp and farm from `characters/maps/astra/`. All three are imported into `game/public/maps/`. |
| Audio | `game/public/audio/` (CC0, with `LICENSES.md`) |
| Screenshots | `docs/screens/v2b/` |

## State at handoff (2026-12-26)
- All playtest-2 items are built:
  - main menu
  - 2-card level-ups with anti-repeat and broken cards
  - 3-2-1 countdown
  - new HUD with a 4-slot ability bar
  - readable hazard colors
  - ping display
  - 5-minute test mode
  - 4-direction art for all 10 heroes and 6 enemies
  - 3 maps with a map pick
  - 4 quests from crates: domination, capture the flag, defend and hunt
  - sound and music
  - harder balance
- **Verified by the orchestrator:**
  - `npm test` passes 162 of 162.
  - `npx tsc --noEmit` is clean.
  - Torven's strip shows a constant size in all 4 directions.
  - The domination quest screenshot looks right.
- No server or tunnel is running. There is no git repo, and the user commits only on request.

## Next steps
1. **Start the game for the user:**
   ```
   cd game && npm run build && npm run share
   ```
   Run it in the background. Get the trycloudflare URL from the log. If the log doesn't show it, read it from cloudflared's metrics endpoint `/quicktunnel` on its 127.0.0.1 metrics port. Check that the URL returns 200, then give it to the user.
   - Tell the user to send friends the **Copy invite link** URL from the lobby, which includes `?room=`.
   - Friends must join before the host starts the run.
   - The link changes every restart.
2. **Wait for the user's playtest feedback,** then plan the next round the same way:
   - write a plan doc
   - delegate the art to gpt-6.3-astra (codex provider) and the code to Claude Sonnet 5.6 at high effort via `delegate_task`
   - have one code owner in `game/` at a time
3. **Known weak spots** to raise if the user hits them:
   - balance not played by a human (the 5-minute boss may be too hard)
   - only Kestil's ability visuals checked by eye
   - audio never listened to
   - Brontel's down-attack faces sideways
   - Tullo has painted crabs as well as the crabs the game draws
   - zombies can hide behind tall props
   - black past the map edge
   - the screenshot script lost its old menu, countdown and HUD-overlap checks
   - no rejoin after a refresh

## User rules that matter
- **Models:** Opus orchestrates and Sonnet 5.6 high implements.
- **Delegation:** use T3 `delegate_task`, which the user prefers ("use delegate"). Use gpt-6.3-astra (Astra 6.3) for image and art work, and the Gemini maps entry when the user wants to compare.
- **Writing:** follow pstack `unslop` (`~/.claude/plugins/cache/cursor-plugins/pstack/0.15.51/skills/unslop/SKILL.md`) in replies and player-facing text. Follow `~/.claude/skills/unslop/SKILL.md` for UI visuals.
- **Originality:** no copies of existing game characters. Torven is inspired by Chris Redfield but original: masked, wolf patch, desert multicam carbine.
- **Proof:** prove work by running it, and say plainly what was not checked.
- **Context:** when context runs long, finish the task, then hand off to a new thread with the `context-rollover` skill.
