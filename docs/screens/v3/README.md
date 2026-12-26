# v3 client screens

Captured at 1280x720 (one at 720x620) in headless Chrome against a local server on port 3120,
built from `fix/v3-f2-client` with `fix/v3-f1-balance-server` merged in. Nothing on screen is
mocked: every card, goal, item, profile and payout came from the server.

To reach a scene quickly, the capture script changed the running world. "Set up" says how.
Zombie waves were off except where zombies are placed by hand, and the hero could not be hurt
until the defeat.

| File | Screen | Data | Set up |
| --- | --- | --- | --- |
| `menu.png` | Main menu | real | none |
| `how-to-play.png` | How to play, scrollable | real | none |
| `hero-select.png` | Hero select, test run | real | none |
| `hero-build.png` | Build tab with the test run goal | real | none |
| `hero-locked.png` | A locked hero | real, new profile | none |
| `offscreen-markers.png` | Markers for items, chest and quest; goal text | real | drops and chest placed far away |
| `hud-goals.png` | Item line with a complete set, goals, markers | real | zombies and chest placed |
| `tab-board.png` | Board with items and set bonuses | real | none |
| `pick-3-cards.png` | Level up | real | pick queued |
| `pick-build-item.png` | Build item pick | real | pick queued |
| `card-evolution.png` | Evolution card, four in all | real | task counter filled |
| `pick-4-narrow.png` | The same pick at 720x620 | real | window resized |
| `evolved-torven.png` | Evolved carbine firing | real, placeholder art | one brute placed |
| `pick-2-endgame.png` | Endgame pick | real | run clock moved on |
| `boss.png` | Boss fight HUD and camera | real | run clock moved to the boss, hero placed below her |
| `end-payout.png` | Gold payout | real | hero knocked down |
| `shop.png` | Shop, opened from the lobby, after buying one rank | real | gold earned by the run above |
