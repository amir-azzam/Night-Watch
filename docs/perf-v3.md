# Lag: what it was, and the numbers

Measured on one machine (16 threads, AMD Radeon 860M, Chrome 1280x720) over localhost. Nothing was measured over the Cloudflare tunnel or on a second computer.

## Verdict

Part of the lag was ours and showed up on localhost. Part of it depends on the network, and we now handle it better.

- **Ours, visible with no network at all.** Snapshots were stamped with the wall clock at the moment the server got round to the tick. Ticks run late or in pairs, so zombies and teammates sped up and slowed down. In a replay of the measured timing, 27% of drawn frames moved more than 25% off the true speed.
- **Ours, bites on a slow link.** Every player was sent 100 to 155 KB/s, mostly the same resting XP gems again and again.
- **Ours, bites on an uneven link.** The client drew a fixed 100 ms in the past. When a snapshot was later than that, everything froze.
- **Not ours.** The ping itself. Your own hero already reacted at once before this change.
- **Not the cause.** Server tick time and client frame time are both far inside budget, before and after.

## Method

`npm run perf` starts a 4 player run, jumps to minute 12 with grown builds, warms up for 20 s and measures for 30 s. `npm run perf -- --browser` makes one of the four a real Chrome tab. "Before" is the same probe run on a copy of the tree taken before any change. Runs were alternated. Bot play is not repeatable, so the number of zombies on screen differs from run to run (22 to 81).

## Server tick (budget 33 ms at 30 Hz)

| | before | after |
|---|---|---|
| mean, 4 players at minute 12 (3 browser runs) | 1.0 to 1.3 ms | 1.1 to 1.9 ms |
| max | 4.3 to 5.6 ms | 4.8 to 6.3 ms |

Headless runs made while other work loaded the machine (load average up to 6) read 1.3 to 4.9 ms mean in both trees, with single ticks up to 99 ms. No tick work was changed for speed.

## Snapshot bytes per second, per client

| | before | after |
|---|---|---|
| payload, before compression | 99 to 156 KB/s | 29 to 66 KB/s |
| on the wire with permessage-deflate | 12 to 21 KB/s | 6.5 to 15 KB/s |
| on the wire if compression is stripped | 97 to 158 KB/s | 29 to 66 KB/s |

The same "after" frames written the old way (all JSON) come to 103 to 202 KB/s, so for equal content the payload is about a third.

Whether the Cloudflare quick tunnel keeps compression is not known, because the tunnel was not started. The last row is the worst case: before, four players needed about 4 to 5 Mbit/s of upload from the host, after about 1 to 2 Mbit/s.

## Snapshot timing

| | before | after |
|---|---|---|
| stamp error against sim time, mean | 3 to 7 ms | under 1 ms |
| stamp error, p99 | 15 to 21 ms | under 1 ms |

The "after" runs show a single 33 ms maximum in two runs. It is the probe skipping a level-up pause within one tick.

## Client frame time

| | before | after |
|---|---|---|
| frame interval, mean and p99 | 16.67, 17.4 ms | 16.67, 17.4 ms |
| CPU per frame, mean | 2.1 to 3.9 ms | 2.1 to 4.5 ms |
| scene update, mean | 0.54 to 0.69 ms | 0.61 to 0.82 ms |

The game held 60 fps throughout. CPU per frame follows the number of things on screen. A slower computer was not tested.

## Replayed network conditions

The old and new client code were fed the same simulated link. "Uneven" is the share of frames where a walking zombie moved more than 25% off its true speed.

| link | frozen before / after | uneven before / after | drawn behind server before / after |
|---|---|---|---|
| localhost | 0% / 0% | 27% / 0% | 100 / 91 ms |
| ping 80, jitter 30 | 0% / 0% | 28% / 0% | 143 / 150 ms |
| ping 150, jitter 60, 150 ms stalls | 3.2% / 0.1% | 33% / 0.2% | 184 / 229 ms |
| ping 300 | 3.9% / 0.1% | 33% / 0.2% | 259 / 304 ms |

The trade is deliberate: on a bad link others are drawn about 45 ms later, and in exchange they move evenly.

Your own hero showed little difference. Both versions stop without sliding back and cover the same ground. Reversing direction reads 83 ms before and 100 to 117 ms after (the time to get 30 units back).

## What changed

- `server/app.ts` stamps snapshots with sim time.
- `shared/wire.ts` packs zombies, projectiles and pickups into bytes, sends only pickups that appeared, moved or left, and leaves out fields that did not change.
- `server/room.ts` skips building a frame for a backed-up link, at 64 KB queued.
- `client/interp.ts` sets its delay from measured jitter (100 to 350 ms), never jumps the playback clock, and carries movement on for up to 100 ms when a snapshot is late.
- `client/predict.ts` compares the server position with where you were when you sent the input it includes. It also predicts the dodge.
