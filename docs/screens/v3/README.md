# v3 client screens

Captured at 1280x720 in headless Chrome against a local server, with the server from
`feat/v3-d1-server` at its protocol commit (`9bad86d`). That server does not send build items,
map quests, item chests, profiles or payouts yet, so those screens were fed hand-written data
that matches the protocol types.

| File | Screen | Data |
| --- | --- | --- |
| `menu.png` | Main menu with the shop button | gold mocked |
| `hero-select.png` | Hero select | real |
| `hero-locked.png` | A locked hero and its unlock | profile mocked |
| `pick-3-cards.png` | Level up, three cards | real |
| `pick-2-endgame.png` | Endgame window, two cards | pick real, the two endgame cards mocked |
| `card-evolution.png` | Evolution card beside normal cards | evolution card mocked |
| `pick-build-item.png` | Build item pick with set progress | mocked |
| `shop.png` | Shop | profile mocked |
| `hud-goals.png` | Item line, evolution task, map quest, item chest | trackers mocked |
| `boss.png` | The Hive Mother | real |
| `end-payout.png` | Gold payout on the result screen | payout mocked |
