# Design v4

This file holds the design of the v4 round: new cards, two maps, the look of every circle, the 3D art direction, the music and the fixed numbers. It builds on [design-v3.md](design-v3.md), which stays valid where this file says nothing. The reasons for the round are in [plan-v4.md](plan-v4.md) and the story is in [world.md](world.md).

Every JSON block below is one table or more, keyed by name. No name is used twice, here or in `design-v3.md`, so the blocks can be merged into one `design-v4.json` the way `design.json` is built today. Every `effect`, `goal` and reward `text` is final player text.

| Block | Holds | For |
| --- | --- | --- |
| `propTypes`, `newMaps`, `newMapQuests` | the hospital and the rail yard | server, client, map art |
| `circleTypes`, `circleDraw` | the look of the 14 circle types | client |
| `circleMap`, `circleWire` | which effect uses which type, and what the server has to send | server, client |
| `art3d` | camera, scale, light, palettes, budget | client, map art |
| `heroModels`, `zombieModels`, `bossModel`, `clips` | how each figure is built and moves | client |

## New maps

Two maps, both 4800 by 4800 like the first three, with x to the right and y down. The hospital is where the outbreak started. The rail yard is the depot side of the collapsed tunnel. Together they show both ends of the story in [world.md](world.md).

| Map | Feel | Solid props | Ground they cover | Smallest gap |
| --- | --- | ---: | ---: | ---: |
| Varrow General (`hospital`) | Open bays and courts between a few large buildings. | 62 | 11.1% | 150 |
| Line Nine rail yard (`railyard`) | Long lanes between rows of wagons, with one wide open lane in the middle. | 58 | 11.7% | 150 |

| Hospital | Rail yard |
| --- | --- |
| ![Layout of the hospital grounds](design-v4/hospital.png) | ![Layout of the rail yard](design-v4/railyard.png) |

In the pictures, cream circles are the map quest (Q1 first, then Q2), blue is a capture zone, purple a flag or its base, gold a crate and pink the boss arena.

**Why 150.** The kickoff asks for gaps of at least 2.5 hero bodies. A hero body is 60 wide, so every gap between two props, or between a prop and the map edge, is either 0 or at least 150. Nothing needs `closeGaps`, and a hero can walk through every gap you can see.

**How to load a map.** `propTypes` holds each prop's footprint once, and a map lists where they stand. `r: 90` swaps width and depth. The numbers become the existing `MapDef` like this:

```ts
const [w, d] = p.r === 90 ? [type.d, type.w] : [type.w, type.d];
const prop = { image: `props/${p.t}.png`, x: p.x, y: p.y, rot: p.r ?? 0, scale: 1, layer: 'below',
  collide: type.solid ? [p.x - w / 2, p.y - d / 2, w, d] : null };
```

- `seats` are the four start positions next to `spawn`. Zombies keep coming from the ring just outside the view, so a map has no fixed zombie spawn points.
- `flat` is drawn on the ground and never blocks: decals with a `size` in units, plus the rails and the turntable.
- `lamp_post`, `jersey_barrier_h`, `sandbags` and `generator` are the ids the current maps already use, so their models can be shared.
- `h` is the height for the 3D model. It has no effect on the server.
- Prices, unlocks and the map vote need nothing new. Both maps are open from the start.

```json
{
  "propTypes": [
    {"id": "main_block", "w": 900, "d": 440, "h": 300, "solid": true, "note": "entrance hall of Varrow General, flat roof, glass canopy on the south face"},
    {"id": "ward_wing", "w": 620, "d": 420, "h": 260, "solid": true, "note": "ward block, 3 rows of windows, fire stairs on the side"},
    {"id": "clinic", "w": 560, "d": 380, "h": 200, "solid": true, "note": "outpatient building, shuttered"},
    {"id": "laundry", "w": 480, "d": 360, "h": 200, "solid": true, "note": "laundry and kitchen, 2 steam pipes on the roof, chute on the south face"},
    {"id": "ambulance", "w": 270, "d": 120, "h": 130, "solid": true},
    {"id": "triage_tent", "w": 300, "d": 220, "h": 170, "solid": true, "note": "white frame tent with a green plus"},
    {"id": "morgue_trailer", "w": 360, "d": 130, "h": 150, "solid": true, "note": "white refrigerated trailer, frost on the doors"},
    {"id": "car", "w": 232, "d": 90, "h": 95, "solid": true},
    {"id": "bus_nine", "w": 470, "d": 120, "h": 145, "solid": true, "note": "Line Nine bus, teal and cream, steel mesh on the windows"},
    {"id": "oxygen_tank", "w": 170, "d": 170, "h": 240, "solid": true, "note": "upright white tank in a low cage"},
    {"id": "generator", "w": 150, "d": 100, "h": 100, "solid": true},
    {"id": "planter", "w": 130, "d": 130, "h": 60, "solid": true, "note": "concrete box with a bare tree up to 240"},
    {"id": "lamp_post", "w": 30, "d": 30, "h": 270, "solid": true},
    {"id": "jersey_barrier_h", "w": 170, "d": 50, "h": 55, "solid": true},
    {"id": "sandbags", "w": 165, "d": 52, "h": 60, "solid": true},
    {"id": "waste_cradle", "w": 260, "d": 200, "h": 60, "solid": true, "note": "empty steel cradle of the ward 3 waste tank, cut bolts and torn pipes"},
    {"id": "boxcar", "w": 420, "d": 130, "h": 170, "solid": true, "note": "freight wagon, 4 color versions, closed doors"},
    {"id": "tank_car", "w": 420, "d": 130, "h": 160, "solid": true, "note": "round tank wagon"},
    {"id": "locomotive", "w": 520, "d": 140, "h": 180, "solid": true, "note": "diesel shunter with a cab at one end"},
    {"id": "signal_tower", "w": 170, "d": 170, "h": 340, "solid": true, "note": "brick base, glass cabin, stairs outside"},
    {"id": "goods_shed", "w": 700, "d": 260, "h": 180, "solid": true, "note": "open-front loading shed"},
    {"id": "container_stack", "w": 310, "d": 160, "h": 240, "solid": true, "note": "2 containers high"},
    {"id": "engine_shed", "w": 760, "d": 460, "h": 260, "solid": true, "note": "2 arched doors, sawtooth roof, Shutters shop sign"},
    {"id": "tunnel_portal", "w": 320, "d": 700, "h": 300, "solid": true, "note": "stone arch in a cut hillside, rubble inside, gel glow from the dark"},
    {"id": "cable_reel", "w": 110, "d": 110, "h": 110, "solid": true},
    {"id": "sleeper_stack", "w": 240, "d": 110, "h": 70, "solid": true},
    {"id": "light_mast", "w": 40, "d": 40, "h": 300, "solid": true},
    {"id": "water_tower", "w": 170, "d": 170, "h": 340, "solid": true, "note": "wooden tank on 4 legs, the whole footprint is solid"},
    {"id": "fuel_tank", "w": 200, "d": 200, "h": 180, "solid": true},
    {"id": "crane_leg", "w": 70, "d": 70, "h": 400, "solid": true, "note": "4 legs carry a yellow beam 400 up that blocks nothing and casts a shadow"}
  ],
  "newMaps": [
    {
      "id": "hospital",
      "name": "Varrow General",
      "size": 4800,
      "spawn": {"x": 2400, "y": 2350},
      "seats": [[-90, -90], [90, -90], [-90, 90], [90, 90]],
      "bossArena": {"x": 3620, "y": 2650, "r": 700},
      "ground": [
        {"texture": "ground/wet_asphalt.png", "rect": [0, 0, 4800, 4800]},
        {"texture": "ground/dead_lawn.png", "rect": [0, 0, 4800, 340]},
        {"texture": "ground/dead_lawn.png", "rect": [200, 2560, 1500, 160]},
        {"texture": "ground/pale_paving.png", "rect": [1500, 860, 1800, 640]},
        {"texture": "ground/dead_lawn.png", "rect": [300, 1000, 1080, 860]},
        {"texture": "ground/stained_concrete.png", "rect": [2850, 1900, 1550, 1520]},
        {"texture": "ground/stained_concrete.png", "rect": [2620, 3640, 1900, 900]}
      ],
      "zones": [
        {"kind": "domination", "x": 1330, "y": 1960, "r": 180},
        {"kind": "domination", "x": 3020, "y": 2080, "r": 180},
        {"kind": "domination", "x": 2350, "y": 3400, "r": 180},
        {"kind": "flag", "x": 300, "y": 2000, "r": 145},
        {"kind": "flag_base", "x": 4480, "y": 3600, "r": 160},
        {"kind": "flag", "x": 2400, "y": 220, "r": 145},
        {"kind": "flag_base", "x": 2350, "y": 4480, "r": 160},
        {"kind": "crate", "x": 1700, "y": 840, "r": 120},
        {"kind": "crate", "x": 4400, "y": 520, "r": 120},
        {"kind": "crate", "x": 1760, "y": 2900, "r": 120},
        {"kind": "crate", "x": 3400, "y": 3560, "r": 120}
      ],
      "props": [
        {"t": "main_block", "x": 2400, "y": 620},
        {"t": "ward_wing", "x": 1180, "y": 620},
        {"t": "ward_wing", "x": 3700, "y": 620},
        {"t": "clinic", "x": 700, "y": 2300},
        {"t": "laundry", "x": 2950, "y": 3950},
        {"t": "ambulance", "x": 1820, "y": 1130, "r": 90},
        {"t": "ambulance", "x": 2980, "y": 1130, "r": 90},
        {"t": "ambulance", "x": 2700, "y": 1760},
        {"t": "triage_tent", "x": 700, "y": 1240},
        {"t": "triage_tent", "x": 1180, "y": 1240},
        {"t": "triage_tent", "x": 700, "y": 1640},
        {"t": "triage_tent", "x": 1180, "y": 1640},
        {"t": "oxygen_tank", "x": 4050, "y": 1200},
        {"t": "oxygen_tank", "x": 4380, "y": 1200},
        {"t": "oxygen_tank", "x": 4380, "y": 1530},
        {"t": "planter", "x": 1560, "y": 1500},
        {"t": "planter", "x": 1900, "y": 1500},
        {"t": "planter", "x": 2860, "y": 1480},
        {"t": "planter", "x": 3240, "y": 1500},
        {"t": "generator", "x": 3420, "y": 1240},
        {"t": "generator", "x": 4350, "y": 2150},
        {"t": "generator", "x": 2790, "y": 2350},
        {"t": "waste_cradle", "x": 3620, "y": 2060},
        {"t": "sandbags", "x": 1500, "y": 2250},
        {"t": "sandbags", "x": 1500, "y": 2600},
        {"t": "sandbags", "x": 1960, "y": 2640},
        {"t": "sandbags", "x": 2840, "y": 2720},
        {"t": "jersey_barrier_h", "x": 3060, "y": 3330},
        {"t": "jersey_barrier_h", "x": 4180, "y": 3330},
        {"t": "jersey_barrier_h", "x": 2050, "y": 4620},
        {"t": "jersey_barrier_h", "x": 2750, "y": 4620},
        {"t": "jersey_barrier_h", "x": 2080, "y": 3060},
        {"t": "jersey_barrier_h", "x": 2700, "y": 3060},
        {"t": "car", "x": 450, "y": 2950, "r": 90},
        {"t": "car", "x": 780, "y": 2950, "r": 90},
        {"t": "car", "x": 1440, "y": 2950, "r": 90},
        {"t": "car", "x": 450, "y": 3500, "r": 90},
        {"t": "car", "x": 1110, "y": 3500, "r": 90},
        {"t": "car", "x": 1440, "y": 3500, "r": 90},
        {"t": "car", "x": 780, "y": 4050, "r": 90},
        {"t": "car", "x": 1110, "y": 4050, "r": 90},
        {"t": "car", "x": 1440, "y": 4050, "r": 90},
        {"t": "car", "x": 1950, "y": 3500},
        {"t": "bus_nine", "x": 1950, "y": 4250},
        {"t": "morgue_trailer", "x": 3620, "y": 3800},
        {"t": "morgue_trailer", "x": 4170, "y": 3800},
        {"t": "morgue_trailer", "x": 3620, "y": 4090},
        {"t": "morgue_trailer", "x": 4170, "y": 4090},
        {"t": "morgue_trailer", "x": 3620, "y": 4380},
        {"t": "morgue_trailer", "x": 4170, "y": 4380},
        {"t": "lamp_post", "x": 1210, "y": 2180},
        {"t": "lamp_post", "x": 2050, "y": 2180},
        {"t": "lamp_post", "x": 3250, "y": 1900},
        {"t": "lamp_post", "x": 4500, "y": 2650},
        {"t": "lamp_post", "x": 2050, "y": 3780},
        {"t": "lamp_post", "x": 2650, "y": 3420},
        {"t": "lamp_post", "x": 615, "y": 3225},
        {"t": "lamp_post", "x": 1270, "y": 3780},
        {"t": "lamp_post", "x": 620, "y": 4400},
        {"t": "lamp_post", "x": 2560, "y": 4320},
        {"t": "lamp_post", "x": 420, "y": 900},
        {"t": "lamp_post", "x": 4560, "y": 820}
      ],
      "flat": [
        {"image": "ground/bay_lines.png", "x": 2400, "y": 1230, "rot": 0, "size": [900, 420]},
        {"image": "ground/parking_lines.png", "x": 945, "y": 2950, "rot": 0, "size": [1230, 260]},
        {"image": "ground/parking_lines.png", "x": 945, "y": 3500, "rot": 0, "size": [1230, 260]},
        {"image": "ground/parking_lines.png", "x": 945, "y": 4050, "rot": 0, "size": [1230, 260]},
        {"image": "ground/green_plus.png", "x": 940, "y": 1440, "rot": 0, "size": [220, 220]},
        {"image": "ground/puddle.png", "x": 2120, "y": 1900, "rot": 0, "size": [340, 240]},
        {"image": "ground/puddle.png", "x": 2600, "y": 2560, "rot": 0, "size": [340, 240]},
        {"image": "ground/puddle.png", "x": 1690, "y": 3180, "rot": 40, "size": [340, 240]},
        {"image": "ground/puddle.png", "x": 3330, "y": 3560, "rot": 0, "size": [340, 240]},
        {"image": "ground/puddle.png", "x": 1020, "y": 2740, "rot": 90, "size": [340, 240]},
        {"image": "ground/puddle.png", "x": 4420, "y": 2900, "rot": 120, "size": [340, 240]},
        {"image": "ground/gel_drag.png", "x": 3620, "y": 2420, "rot": 0, "size": [260, 620]},
        {"image": "ground/gel_drag.png", "x": 3480, "y": 2960, "rot": 20, "size": [260, 620]},
        {"image": "ground/tire_marks.png", "x": 2360, "y": 3050, "rot": 0, "size": [220, 560]},
        {"image": "ground/tire_marks.png", "x": 2480, "y": 4100, "rot": 10, "size": [220, 560]},
        {"image": "ground/wet_papers.png", "x": 1480, "y": 1000, "rot": 0, "size": [260, 200]},
        {"image": "ground/wet_papers.png", "x": 2700, "y": 3560, "rot": 50, "size": [260, 200]},
        {"image": "ground/wet_papers.png", "x": 3420, "y": 900, "rot": 0, "size": [260, 200]}
      ]
    },
    {
      "id": "railyard",
      "name": "Line Nine rail yard",
      "size": 4800,
      "spawn": {"x": 2400, "y": 2150},
      "seats": [[-90, -90], [90, -90], [-90, 90], [90, 90]],
      "bossArena": {"x": 1350, "y": 3500, "r": 700},
      "ground": [
        {"texture": "ground/track_ballast.png", "rect": [0, 0, 4800, 4800]},
        {"texture": "ground/cinder_dirt.png", "rect": [0, 1640, 4800, 560]},
        {"texture": "ground/oil_concrete.png", "rect": [500, 2700, 1700, 1650]},
        {"texture": "ground/oil_concrete.png", "rect": [2260, 3080, 2300, 1500]},
        {"texture": "ground/cinder_dirt.png", "rect": [0, 0, 4800, 560]}
      ],
      "zones": [
        {"kind": "domination", "x": 880, "y": 2060, "r": 180},
        {"kind": "domination", "x": 3120, "y": 2130, "r": 180},
        {"kind": "domination", "x": 2300, "y": 3950, "r": 180},
        {"kind": "flag", "x": 300, "y": 1300, "r": 145},
        {"kind": "flag_base", "x": 4400, "y": 1800, "r": 160},
        {"kind": "flag", "x": 4550, "y": 4300, "r": 145},
        {"kind": "flag_base", "x": 2050, "y": 3150, "r": 160},
        {"kind": "crate", "x": 1750, "y": 420, "r": 120},
        {"kind": "crate", "x": 4400, "y": 850, "r": 120},
        {"kind": "crate", "x": 2430, "y": 4560, "r": 120},
        {"kind": "crate", "x": 3950, "y": 2860, "r": 120}
      ],
      "props": [
        {"t": "goods_shed", "x": 900, "y": 340},
        {"t": "signal_tower", "x": 2400, "y": 380},
        {"t": "container_stack", "x": 3400, "y": 330},
        {"t": "container_stack", "x": 3880, "y": 330},
        {"t": "container_stack", "x": 2700, "y": 4000},
        {"t": "container_stack", "x": 3190, "y": 4000},
        {"t": "container_stack", "x": 2700, "y": 4330},
        {"t": "container_stack", "x": 3190, "y": 4330},
        {"t": "container_stack", "x": 1350, "y": 4560},
        {"t": "boxcar", "x": 710, "y": 800},
        {"t": "boxcar", "x": 1130, "y": 800},
        {"t": "boxcar", "x": 1810, "y": 800},
        {"t": "boxcar", "x": 2230, "y": 800},
        {"t": "boxcar", "x": 3330, "y": 800},
        {"t": "boxcar", "x": 3750, "y": 800},
        {"t": "boxcar", "x": 1010, "y": 1180},
        {"t": "boxcar", "x": 1430, "y": 1180},
        {"t": "boxcar", "x": 3510, "y": 1180},
        {"t": "boxcar", "x": 3930, "y": 1180},
        {"t": "boxcar", "x": 1460, "y": 1560},
        {"t": "boxcar", "x": 1880, "y": 1560},
        {"t": "boxcar", "x": 3770, "y": 1560},
        {"t": "tank_car", "x": 2650, "y": 800},
        {"t": "tank_car", "x": 2110, "y": 1180},
        {"t": "tank_car", "x": 2530, "y": 1180},
        {"t": "tank_car", "x": 660, "y": 1560},
        {"t": "tank_car", "x": 2610, "y": 1560},
        {"t": "tank_car", "x": 3030, "y": 1560},
        {"t": "tunnel_portal", "x": 4640, "y": 2400},
        {"t": "locomotive", "x": 2580, "y": 2980},
        {"t": "engine_shed", "x": 3550, "y": 3380},
        {"t": "bus_nine", "x": 2480, "y": 3480, "r": 90},
        {"t": "bus_nine", "x": 2790, "y": 3480, "r": 90},
        {"t": "fuel_tank", "x": 4300, "y": 3150},
        {"t": "fuel_tank", "x": 4300, "y": 3520},
        {"t": "crane_leg", "x": 3700, "y": 3950},
        {"t": "crane_leg", "x": 4250, "y": 3950},
        {"t": "crane_leg", "x": 3700, "y": 4450},
        {"t": "crane_leg", "x": 4250, "y": 4450},
        {"t": "water_tower", "x": 470, "y": 4500},
        {"t": "cable_reel", "x": 1500, "y": 2000},
        {"t": "cable_reel", "x": 1760, "y": 2010},
        {"t": "cable_reel", "x": 3350, "y": 2830},
        {"t": "cable_reel", "x": 4350, "y": 1300},
        {"t": "cable_reel", "x": 330, "y": 2900},
        {"t": "sleeper_stack", "x": 2120, "y": 1880},
        {"t": "sleeper_stack", "x": 3700, "y": 2020},
        {"t": "sleeper_stack", "x": 2930, "y": 1880},
        {"t": "sleeper_stack", "x": 420, "y": 1960},
        {"t": "sleeper_stack", "x": 2050, "y": 4500},
        {"t": "light_mast", "x": 1250, "y": 1900},
        {"t": "light_mast", "x": 3300, "y": 1950},
        {"t": "light_mast", "x": 2150, "y": 2750},
        {"t": "light_mast", "x": 560, "y": 3020},
        {"t": "light_mast", "x": 2170, "y": 4060},
        {"t": "light_mast", "x": 4560, "y": 2930},
        {"t": "light_mast", "x": 4560, "y": 560},
        {"t": "light_mast", "x": 250, "y": 560}
      ],
      "flat": [
        {"tracks": [[0, 800, 4480, 800], [0, 1180, 4480, 1180], [0, 1560, 4480, 1560], [0, 2400, 4480, 2400], [2050, 2980, 3120, 2980]], "gauge": 68, "image": "ground/track.png", "note": "track.png tiles along the line, 256 long, 140 wide"},
        {"turntable": {"x": 1350, "y": 3500, "r": 330}, "image": "ground/turntable.png", "size": [660, 660]},
        {"image": "ground/board_crossing.png", "x": 1100, "y": 2400, "rot": 0, "size": [220, 170]},
        {"image": "ground/board_crossing.png", "x": 2400, "y": 2400, "rot": 0, "size": [220, 170]},
        {"image": "ground/board_crossing.png", "x": 3500, "y": 2400, "rot": 0, "size": [220, 170]},
        {"image": "ground/oil_stain.png", "x": 980, "y": 3060, "rot": 0, "size": [300, 220]},
        {"image": "ground/oil_stain.png", "x": 2500, "y": 3760, "rot": 40, "size": [300, 220]},
        {"image": "ground/oil_stain.png", "x": 3950, "y": 4200, "rot": 0, "size": [300, 220]},
        {"image": "ground/oil_stain.png", "x": 3150, "y": 2980, "rot": 0, "size": [300, 220]},
        {"image": "ground/cinder_heap.png", "x": 1620, "y": 1820, "rot": 0, "size": [280, 200]},
        {"image": "ground/cinder_heap.png", "x": 3420, "y": 1840, "rot": 30, "size": [280, 200]},
        {"image": "ground/cinder_heap.png", "x": 560, "y": 2700, "rot": 0, "size": [280, 200]},
        {"image": "ground/hard_hats.png", "x": 4260, "y": 2830, "rot": 0, "size": [320, 130]},
        {"image": "ground/gel_veins.png", "x": 4340, "y": 2400, "rot": 0, "size": [420, 300]},
        {"image": "ground/gel_veins.png", "x": 3960, "y": 2560, "rot": 30, "size": [420, 300]}
      ]
    }
  ]
}
```

### Choke points and open ground

| Map | Place | Width | What it's for |
| --- | --- | ---: | --- |
| Hospital | Aisles between the triage tents | 180 | The tightest cross on the map. Good for lines and walls. |
| Hospital | Aisles between the morgue trailers | 160 to 190 | Three rows, open at both ends, so nobody is trapped. |
| Hospital | Either side of the main block | 460 and 540 | The two middle ways to the north lawn and its flag. |
| Hospital | Car park columns and rows | 240 and 318 | Slows a crowd down without hiding it. |
| Hospital | Ambulance bay | 1040 | The quest hold. Open to the south, with two ambulances as cover. |
| Hospital | Waste yard | 1400 | The boss arena. 96% of it is open. |
| Rail yard | Gaps in each wagon row | 260 to 560 | Two or three to a row. Only the pair near x 3000 lines up, so the rest make you turn. |
| Rail yard | Lanes between wagon rows | 250 | Long sight lines for piercing shots. |
| Rail yard | Container yard | 170 to 180 | Four stacks with open aisles in a cross. |
| Rail yard | Between the two parked buses | 190 | A short cut from the main lane to the container yard. |
| Rail yard | Main lane, y 2200 to 2700 | 500 | The powder car's route. No prop stands on it. |
| Rail yard | Turntable | 1400 | The boss arena. 100% of it is open. |

### Map quests

They follow the rules of the v3 map quests: open from 0:10, no time limit, over when the boss arrives, no XP from the zombies they call, 40 gold and a team reward for the rest of the run.

| Map | Quest | Goal | Reward |
| --- | --- | --- | --- |
| Hospital | Clear ward 3 | Destroy 3 gel mats, then hold the ambulance bay for 25 seconds. | Whole team: +120 maximum HP, and get up by yourself once with 50% HP. |
| Rail yard | Seal the tunnel | Throw 3 track switches, then push the powder car to the tunnel. | Whole team: +10% damage and +10% attack size. |

- **Radii are base values.** The engine multiplies `radius` of a `search`, `hold` or `escort` step by 1.5, as it does for the first three maps. So the bay is 390 wide, a switch 285 and the powder car 300.
- **`escort` is a new step.** It is a hold circle that moves. Progress fills at the normal rate, and the circle's center is the point at `progress / need` along `path`. With 1 player inside the car needs 60 seconds and rolls at 58 units a second. With 4 inside it needs 24 seconds and rolls at 144. It stops when nobody is inside and never rolls back. It passes through zombies.
- **Gel mats** use the `destroy` step of the farm's root clusters, with more health and fewer of them. They grow on warm floors, so they sit under the ward windows and at the laundry chute.
- `selfRevives: 1` adds one to the same counter the Second chance upgrade uses.
- At least 87% of the ground inside every quest circle is open.

```json
{
  "newMapQuests": [
    {
      "id": "clear_ward_3",
      "map": "hospital",
      "name": "Clear ward 3",
      "goal": "Destroy 3 gel mats, then hold the ambulance bay for 25 seconds.",
      "goalTemplate": "Destroy {count} gel mats, then hold the ambulance bay for {seconds} seconds.",
      "availableFrom": 10,
      "timeLimit": null,
      "steps": [
        {"kind": "destroy", "points": [{"x": 3700, "y": 970}, {"x": 1180, "y": 980}, {"x": 2950, "y": 4270}], "radius": 65, "hpPerPlayer": 1600, "usesHpGrowth": true, "healPerSecond": 0.05, "healsAfter": 6, "every": 6, "withinOfPlayer": 700, "spawn": "shambler", "perPlayer": 3, "autoAimCanTarget": true},
        {"kind": "hold", "points": [{"x": 2400, "y": 1200}], "radius": 260, "seconds": 25, "every": 5, "spawn": "shambler", "perPlayer": 4}
      ],
      "reward": {"text": "Whole team: +120 maximum HP, and get up by yourself once with 50% HP.", "stats": [{"stat": "maxHp", "op": "add", "value": 120}], "rule": {"selfRevives": 1}, "lasts": "rest of the run"},
      "testRun": {"points": 2, "timeScale": 0.5}
    },
    {
      "id": "seal_the_tunnel",
      "map": "railyard",
      "name": "Seal the tunnel",
      "goal": "Throw 3 track switches, then push the powder car to the tunnel.",
      "goalTemplate": "Throw {count} track switches, then push the powder car to the tunnel.",
      "availableFrom": 10,
      "timeLimit": null,
      "steps": [
        {"kind": "search", "points": [{"x": 700, "y": 1890}, {"x": 2400, "y": 1880}, {"x": 4050, "y": 1860}], "radius": 190, "seconds": 6, "onDone": {"spawn": "runner", "perPlayer": 4}},
        {"kind": "escort", "path": [{"x": 700, "y": 2400}, {"x": 4150, "y": 2400}], "radius": 200, "seconds": 60, "every": 6, "spawn": "shambler", "perPlayer": 4, "model": "powder_car"}
      ],
      "reward": {"text": "Whole team: +10% damage and +10% attack size.", "stats": [{"stat": "damage", "op": "mul", "value": 1.1}, {"stat": "area", "op": "mul", "value": 1.1}], "lasts": "rest of the run"},
      "testRun": {"points": 2, "timeScale": 0.5}
    }
  ]
}
```

### Art brief: Varrow General

The city hospital, 94 days after ward 3 stood up. It is night and it has just stopped raining. The backup generators still run a few lights. Somebody set up a triage camp on the lawn and somebody else parked the dead in white trailers, and both ran out of time.

- **Mood.** Quiet, cold and very clean in the places where it isn't. Wet ground that picks up window light.
- **Palette.** Ground `#343B3E`, walls `#D9DDDA`, window light `#BFE6DA`, hospital green `#2F8F6B`. The only warm colors are the orange barriers, the teal and cream bus and the gel.
- **Ground textures**, tileable, 1024 by 1024, no baked shadows and no single feature that shows the repeat: `wet_asphalt` (dark, fine grain, thin cracks), `dead_lawn` (flattened yellow-green grass and mud), `pale_paving` (60-unit slabs, dirty joints), `stained_concrete` (drain stains, faint tire marks). Average luminance under 5%, so circles stay readable.
- **Decals**, transparent PNG: `bay_lines`, `parking_lines`, `green_plus`, `puddle`, `gel_drag`, `tire_marks`, `wet_papers`.
- **Must be in the concept.** The main block with its glass canopy over the ambulance bay. Four white triage tents. Six white trailers with frost on the doors. The laundry with its chute, which is how Sivra got eleven people out. The empty steel cradle in the waste yard with cut bolts, torn pipes and a drag trail of gel leading away. The Hive Mother's tank stood there.
- **Leave out.** Red crosses (use a green plus), a helipad (the camp has one), bodies in view, readable brand names, blood as decoration.
- **Camera for concept art.** The game's own: looking down at 55 degrees from the south, 30 degree lens, north at the top. One wide view of the bay and one of the waste yard. Heroes are 180 high next to an ambulance of 130.

### Art brief: Line Nine rail yard

The freight yard under the plateau, where the Line Nine crew hides two of its buses. The tunnel at the east end is the one that fell on 61 workers. Something in there is still warm.

- **Mood.** The last hour of sun, long shadows to the northeast, thin smoke. Dust and rust, but a place where people work: tools laid out, a kettle, chalk marks.
- **Palette.** Ground `#3A332D`, boxcar rust `#9A4B2F`, signal steel `#4F6472`, lamp glass `#E9D9B0`. The buses are teal and cream. The gel glow in the tunnel mouth is the only red light.
- **Ground textures**, same rules: `track_ballast` (gray-brown stones 4 to 8 units wide), `cinder_dirt` (dark packed ash with weeds), `oil_concrete` (large slabs, dark stains). Average luminance under 5%.
- **Decals**, transparent PNG: `track` (two rails on wooden sleepers, tiles along its length), `turntable` (a round pit with one bridge of track), `board_crossing`, `oil_stain`, `cinder_heap`, `hard_hats`, `gel_veins`.
- **Must be in the concept.** Three rows of boxcars and tank wagons with gaps to walk through. The stone tunnel arch in a cut hillside, rubble inside, gel glowing behind it. 61 hard hats in rows beside the arch, one for each worker of ward 3. The yellow shunter, the two buses behind it, the round turntable. The powder car: a flat rail trolley with 6 gray drums, a hand lamp and a red pennant.
- **Leave out.** Moving trains, flags or insignia of real railways, readable real place names.
- **Camera for concept art.** As for the hospital. One wide view of the main lane toward the tunnel and one of the turntable.

### The first three maps in 3D

Layouts and sizes stay as they are. Two changes: the camp's infirmary gets a green plus in place of its red cross, and all ground textures stay under 5% average luminance. Light and colors per map are in `art3d.palettes`.

## Circles

Every circle in the game has one of 14 types, and each type has its own edge, its own movement and its own icon. Color comes last. A player who sees no color at all can still tell them apart.

![The 14 circle types](design-v4/circles.png)

| Type | What it tells you | Color | Edge | Inside | Movement | Icon |
| --- | --- | --- | --- | --- | --- | --- |
| Heal | Stand here to recover HP. | `#3DDC84` | two thin lines | plus signs | signs rise, slow breathing | plus |
| Damage | Your team hurts enemies here. | `#FFC531` | teeth pointing out | embers | turns clockwise, flashes on each hit | burst |
| Enemy ground | Leave this ground, it hurts you. | `#FF4B4B` | wavy blob, never a clean circle | dark fill, bubbles | boils | drop |
| Slow | Enemies here are slowed, frozen or stunned. | `#8FE3FF` | thick dashes | cracks | stands still. Ice spikes when it stuns or freezes | snowflake |
| Shield | Your team takes less damage here. | `#5C93FF` | one thick line | hexagons | light sweeps up a low dome | shield |
| Pull | Enemies are dragged to the center. | `#B388FF` | one hairline | five spiral arms, dark core | spirals inward | arrows in |
| Enemy warning | An enemy hits here when the fill reaches the edge. | `#FF812E` | one thin line | diagonal stripes | fills from the center out | exclamation mark |
| Boss warning | The Hive Mother hits here when the outer ring closes. | `#FF2D6F` | two lines with triangles pointing in | nearly black | a ring closes from outside | tank |
| Quest circle | Stand here to fill the quest. | `#FFF4D6` | dashes and corner brackets | almost empty | fills like a clock, 1 to 4 arrows for the players inside | what to do |
| Chest ring | Stand here to open it. | `#E0B04A` | thick flat ring | empty | fills like a clock | chest |
| Pickup range | Orbs inside fly to you. | `#C9D1D9` at 25% | dots | empty | dots run inward with an orb | none |
| Revive | Stand here to get your teammate up. | `#FFFFFF` and `#3DDC84` | 12 segments | faint | segments light up one by one, heartbeat | person with an arrow |
| Aura | Your team is stronger or faster here. | `#C8F04B` | running arrow heads | almost empty | arrow heads run clockwise | double arrow up |
| Boss arena | You can't leave while she stands. | `#FF2D6F` | posts | empty | none | none |

**Rules for all of them**

- **Red and orange always mean danger to you.** Your team's own damage is yellow with teeth. Green is only healing. The one place green and lime meet, the Aura, has open arrow heads where Heal has closed lines.
- **The two warnings move in opposite directions.** Enemy warnings fill outward. Boss warnings close inward. The hit lands when the movement ends, so the timing can be read without a number.
- **Size is honest.** The outer edge is the real radius from the server. Glow, teeth and spikes don't count, so teeth start at the edge and point out.
- **An effect that does two things** uses the look of its main type and shows the second type as a small icon at the lower right (`also` in `circleMap`). Sivra's Healing garden is Heal with a small burst.
- **Yours and theirs.** Circles from teammates are drawn at 45% strength with 4 short ticks in the owner's seat color. Warnings, enemy ground, quests, chests and revives are always at full strength.
- **Strips** (lines, dashes and beams) use the same edge, fill and icon, laid along the strip.
- **Marks.** When your own ability is still on its way (`telegraph` from a hero), show only the edge and a clock hand. Never use the warning looks for it.
- **Drawing order.** Danger is drawn last, over everything else (`circleDraw.order`, first wins). At most 12 ally pulses are drawn in any 0.25 seconds.
- **Flash.** Nothing blinks faster than 3 times a second. With the reduced motion setting, movement stops except for the fills that show time.

**How colors were checked.** Each edge color was measured against the 5 ground colors. The lowest contrast is 3.0 to 1 (boss warning on the farm), hazard is 3.3 or more, shield 3.7 or more, and the rest 4.1 or more. In simulated color blindness some pairs do get close: shield and pull for people who don't see red, damage and aura for people who don't see green, enemy ground and boss warning for people who don't see blue. Those pairs differ in edge shape and movement, and in a gray version of the sheet all 14 could be told apart. That was judged on a still picture, not in play.

```json
{
  "circleTypes": [
    {"id": "heal", "name": "Heal", "means": "Stand here to recover HP.", "color": "#3DDC84", "color2": "#D8FFE8", "edge": {"shape": "doubleLine", "width": 6, "gap": 14}, "fill": {"pattern": "plusSigns", "alpha": 0.12}, "motion": {"kind": "rise", "seconds": 1.2, "distance": 90, "breathe": 0.03, "breatheSeconds": 2}, "icon": "plus", "raised": null, "pulse": {"seconds": 0.7, "look": "ring grows from 20% to 100% in 0.35 s, then 8 plus signs rise"}},
    {"id": "damage", "name": "Damage", "means": "Your team hurts enemies here.", "color": "#FFC531", "color2": "#FFF3C4", "edge": {"shape": "teethOut", "width": 5, "tooth": [26, 18]}, "fill": {"pattern": "embers", "alpha": 0.14}, "motion": {"kind": "spinCw", "degPerSecond": 20, "flashOnTick": 0.1}, "icon": "burst", "raised": null, "pulse": {"seconds": 0.3, "look": "16-point star burst that reaches the full radius in 0.12 s, then fades"}, "mark": {"alpha": 0.5, "look": "teeth only, no fill, with a clock hand that turns once until the strike lands"}},
    {"id": "hazard", "name": "Enemy ground", "means": "Leave this ground, it hurts you.", "color": "#FF4B4B", "color2": "#5A0F14", "edge": {"shape": "blob", "width": 8, "lobes": 9, "wave": 12}, "fill": {"pattern": "bubbles", "alpha": 0.4}, "motion": {"kind": "boil", "seconds": 0.9}, "icon": "drop", "raised": null, "pulse": {"seconds": 0.3, "look": "splash of 10 drops thrown outward past the edge"}},
    {"id": "slow", "name": "Slow", "means": "Enemies here are slowed, frozen or stunned.", "color": "#8FE3FF", "color2": "#FFFFFF", "edge": {"shape": "dashes", "width": 8, "count": 24}, "fill": {"pattern": "cracks", "alpha": 0.14}, "motion": {"kind": "still", "degPerSecond": -4, "flakes": true}, "icon": "snowflake", "raised": {"shape": "spikes", "count": 12, "height": 40, "when": "it stuns or freezes"}, "pulse": {"seconds": 0.5, "look": "cracks run from the center to the edge in 0.1 s and stay for 0.4 s"}},
    {"id": "shield", "name": "Shield", "means": "Your team takes less damage here.", "color": "#5C93FF", "color2": "#CFE0FF", "edge": {"shape": "solid", "width": 12}, "fill": {"pattern": "hexes", "alpha": 0.1}, "motion": {"kind": "sweepUp", "seconds": 2, "flashOnBlock": 0.12}, "icon": "shield", "raised": {"shape": "dome", "height": 0.35}, "pulse": {"seconds": 0.45, "look": "the dome snaps up in 0.12 s and fades from the bottom"}},
    {"id": "pull", "name": "Pull", "means": "Enemies are dragged to the center.", "color": "#B388FF", "color2": "#1A0F33", "edge": {"shape": "thinLine", "width": 3}, "fill": {"pattern": "spiral", "alpha": 0.22, "arms": 5, "core": 20}, "motion": {"kind": "spiralIn", "degPerSecond": 90, "seconds": 0.8}, "icon": "arrowsIn", "raised": null, "pulse": {"seconds": 0.4, "look": "ring closes from 100% to 20%"}},
    {"id": "warnEnemy", "name": "Enemy warning", "means": "An enemy hits here when the fill reaches the edge.", "color": "#FF812E", "color2": "#FF4B4B", "edge": {"shape": "solid", "width": 4}, "fill": {"pattern": "stripes", "alpha": 0.3, "stripe": 24, "angle": 45}, "motion": {"kind": "fillOut", "follows": "telegraph progress", "flashLast": 0.15}, "icon": "exclamation", "iconFromRadius": 150, "raised": null, "pulse": {"seconds": 0.3, "look": "filled disc in color2 that breaks into 12 chunks"}},
    {"id": "warnBoss", "name": "Boss warning", "means": "The Hive Mother hits here when the outer ring closes.", "color": "#FF2D6F", "color2": "#2A0612", "edge": {"shape": "doubleTrianglesIn", "width": 14, "count": 12}, "fill": {"pattern": "dark", "alpha": 0.45}, "motion": {"kind": "ringCloses", "from": 1.6, "follows": "telegraph progress", "flashLast": 0.2}, "icon": "hive", "iconFromRadius": 100, "raised": {"shape": "wall", "height": 60, "alpha": 0.25}, "pulse": {"seconds": 0.45, "look": "the ground cracks out to the edge and 6 gel columns shoot up 200 units"}},
    {"id": "quest", "name": "Quest circle", "means": "Stand here to fill the quest.", "color": "#FFF4D6", "color2": "#8A7F63", "edge": {"shape": "brackets", "width": 8, "dashes": 32}, "fill": {"pattern": "none", "alpha": 0.05}, "motion": {"kind": "clock", "width": 18, "chevrons": "1 to 4, one per player inside", "pausedBlink": 1}, "icon": "step", "raised": {"shape": "wall", "height": 60, "alpha": 0.15}, "pulse": {"seconds": 0.6, "look": "ring closes and a tick is drawn in the middle"}},
    {"id": "chest", "name": "Chest ring", "means": "Stand here to open it.", "color": "#FFF4D6", "color2": "#E0B04A", "edge": {"shape": "solid", "width": 16, "alpha": 0.35}, "fill": {"pattern": "none", "alpha": 0}, "motion": {"kind": "clock", "width": 16}, "icon": "lid", "raised": {"shape": "column", "height": 380, "alpha": 0.14}, "pulse": {"seconds": 0.5, "look": "the ring jumps to 130% and the lid flies open"}},
    {"id": "pickup", "name": "Pickup range", "means": "Orbs inside fly to you.", "color": "#C9D1D9", "color2": "#C9D1D9", "edge": {"shape": "dots", "width": 5, "count": 36}, "fill": {"pattern": "none", "alpha": 0}, "motion": {"kind": "dotsIn", "when": "an orb is flying to you"}, "icon": null, "alpha": 0.25, "onlyYours": true, "raised": null, "pulse": null},
    {"id": "revive", "name": "Revive", "means": "Stand here to get your teammate up.", "color": "#FFFFFF", "color2": "#3DDC84", "edge": {"shape": "segments", "width": 12, "widthEmpty": 4, "count": 12}, "fill": {"pattern": "none", "alpha": 0.08}, "motion": {"kind": "heartbeat", "seconds": 1, "segmentsFollow": "revive progress"}, "icon": "personUp", "raised": {"shape": "column", "height": 240, "alpha": 0.12}, "pulse": {"seconds": 0.6, "look": "all 12 segments fly up and the teammate stands"}},
    {"id": "buff", "name": "Aura", "means": "Your team is stronger or faster here.", "color": "#C8F04B", "color2": "#F4FFD0", "edge": {"shape": "chevrons", "width": 7, "count": 16}, "fill": {"pattern": "none", "alpha": 0.04}, "motion": {"kind": "runCw", "degPerSecond": 60}, "icon": "doubleUp", "raised": null, "pulse": {"seconds": 0.5, "look": "chevrons run outward once"}},
    {"id": "arena", "name": "Boss arena", "means": "You can't leave while she stands.", "color": "#FF2D6F", "color2": "#2A0612", "edge": {"shape": "posts", "width": 4, "count": 48}, "fill": {"pattern": "none", "alpha": 0}, "motion": {"kind": "none"}, "icon": null, "alpha": 0.7, "raised": {"shape": "posts", "height": 50}, "pulse": null}
  ],
  "circleDraw": {
    "order": ["warnBoss", "warnEnemy", "hazard", "revive", "quest", "chest", "heal", "shield", "pull", "slow", "damage", "buff", "pickup", "arena"],
    "alphaScale": {"yours": 1, "ally": 0.45, "enemy": 1},
    "ownerMark": "4 short ticks in the seat color at the top, right, bottom and left of the edge",
    "maxAllyPulses": 12,
    "perSeconds": 0.25,
    "heightAboveGround": 2,
    "edgeMinPixels": 3,
    "iconSize": 64,
    "secondIconSize": 36
  }
}
```

### Which effect gets which circle

`from` is the ability, weapon, card, set or enemy. `wire` is how it reaches the client today. `radius` is the base value before attack size, for reading only. The snapshot has the real one.

Most effects arrive as `boom`, `ring`, `cone`, `beam`, `cast` or `telegraph` with a position, a radius and an owner. That isn't enough to know what they do, so the server has to send the type. `circleWire` has the change: one small number `y`, the index in `circleTypes`. Zones need nothing new, because their kind already says it.

Six auras are not sent at all today, so players can't see where a set bonus works. `PlayerSnap.au` is a bit mask for them. `SelfSnap.pick` gives the client your pickup range.

```json
{
  "circleMap": [
    {"from": "pella Q", "wire": "boom", "radius": 130, "type": "damage"},
    {"from": "pella E", "wire": "zone mine + boom", "radius": 105, "type": "damage", "note": "the mine itself is a model, the ring shows only when it goes off"},
    {"from": "pella F", "wire": "boom", "radius": 70, "type": "damage"},
    {"from": "pella R", "wire": "telegraph + 3 boom", "radius": 330, "type": "damage", "note": "mark for the telegraph"},
    {"from": "sivra Q", "wire": "cast ally + heal", "radius": 80, "type": "heal"},
    {"from": "sivra E", "wire": "zone garden", "radius": 230, "type": "heal", "also": ["damage"]},
    {"from": "sivra F", "wire": "cast cone", "radius": 460, "type": "slow"},
    {"from": "sivra R", "wire": "boom", "radius": 550, "type": "heal", "also": ["buff", "damage"]},
    {"from": "brontel Q", "wire": "ring", "radius": 130, "type": "shield"},
    {"from": "brontel E", "wire": "boom", "radius": 320, "type": "shield", "also": ["damage"]},
    {"from": "brontel F", "wire": "cast dash", "radius": 220, "type": "damage", "note": "strip, radius is the width"},
    {"from": "brontel R", "wire": "boom + zone lock", "radius": 390, "type": "shield", "also": ["pull"]},
    {"from": "ombru Q", "wire": "boom", "radius": 200, "type": "damage"},
    {"from": "ombru E", "wire": "cast dash", "radius": 290, "type": "damage", "note": "strip"},
    {"from": "ombru F", "wire": "zone coal", "radius": 170, "type": "damage"},
    {"from": "ombru R", "wire": "6 ring", "radius": 320, "type": "damage", "also": ["pull"]},
    {"from": "kestil Q", "wire": "cone", "radius": 240, "type": "damage"},
    {"from": "kestil E", "wire": "zone seam", "radius": 85, "type": "buff", "note": "strip, half width"},
    {"from": "kestil F", "wire": "beam", "radius": 90, "type": "damage", "note": "strip"},
    {"from": "kestil R", "wire": "5 ring", "radius": 290, "type": "damage"},
    {"from": "dorrum Q", "wire": "cone + boom", "radius": 90, "type": "damage", "also": ["slow"]},
    {"from": "dorrum E", "wire": "boom", "radius": 300, "type": "damage", "also": ["slow"]},
    {"from": "dorrum F", "wire": "chain", "radius": 85, "type": "pull", "note": "cable model, no circle"},
    {"from": "dorrum R", "wire": "boom", "radius": 370, "type": "damage", "also": ["slow"]},
    {"from": "veskir Q", "wire": "telegraph + beam", "radius": 65, "type": "damage", "note": "mark strip, then a strip"},
    {"from": "veskir E", "wire": "beam", "radius": 110, "type": "damage"},
    {"from": "veskir F", "wire": "zone beacon", "radius": 90, "type": "buff", "note": "around the second bow model"},
    {"from": "veskir R", "wire": "telegraph + beam", "radius": 220, "type": "damage", "note": "mark strip, then a strip"},
    {"from": "nacreth Q", "wire": "3 beam", "radius": 90, "type": "slow", "also": ["damage"]},
    {"from": "nacreth E", "wire": "zone basin", "radius": 240, "type": "pull", "also": ["damage"]},
    {"from": "nacreth F", "wire": "chain", "radius": 0, "type": "buff", "note": "cable model, no circle"},
    {"from": "nacreth R", "wire": "telegraph + boom", "radius": 440, "type": "slow", "also": ["damage"], "note": "frozen look for 3 s, then 60-unit damage bursts on each enemy"},
    {"from": "tullo Q", "wire": "cone", "radius": 420, "type": "damage", "also": ["pull"]},
    {"from": "tullo E", "wire": "zone lure + boom", "radius": 120, "type": "pull", "also": ["damage"], "note": "lures from 340 units, show that as a second thin line"},
    {"from": "tullo F", "wire": "beam", "radius": 130, "type": "damage", "note": "strip"},
    {"from": "tullo R", "wire": "zone cog + ring", "radius": 210, "type": "damage", "note": "moves with the loader"},
    {"from": "torven Q", "wire": "cone", "radius": 520, "type": "slow", "also": ["damage"]},
    {"from": "torven E", "wire": "telegraph + boom", "radius": 210, "type": "slow", "also": ["damage"], "note": "damage mark while it flies"},
    {"from": "torven F", "wire": "beam", "radius": 160, "type": "damage", "note": "strip"},
    {"from": "torven R", "wire": "zone rally", "radius": 380, "type": "shield", "also": ["slow"]},
    {"from": "weapon sig_pella, sig_sivra", "wire": "boom", "radius": 115, "type": "damage", "note": "radius is the row's area times attack size, as for every weapon here"},
    {"from": "weapon sig_sivra evolved", "wire": "heal", "radius": 60, "type": "heal"},
    {"from": "weapon sig_nacreth", "wire": "boom", "radius": 120, "type": "slow", "also": ["damage"]},
    {"from": "weapon sig_nacreth evolved", "wire": "zone pool", "radius": 140, "type": "slow", "also": ["damage"]},
    {"from": "weapon sig_brontel, sig_kestil, sig_dorrum", "wire": "cone", "radius": 300, "type": "damage"},
    {"from": "weapon sig_ombru", "wire": "ring", "radius": 260, "type": "damage"},
    {"from": "weapon sig_ombru evolved, damage_aura evolved", "wire": "boom", "radius": 100, "type": "damage"},
    {"from": "weapon sig_tullo", "wire": "boom", "radius": 65, "type": "damage"},
    {"from": "weapon salt_spray", "wire": "cone", "radius": 300, "type": "slow", "also": ["damage"]},
    {"from": "weapon fire_arrows", "wire": "zone fire", "radius": 130, "type": "damage"},
    {"from": "weapon damage_aura", "wire": "PlayerSnap.aura", "radius": 230, "type": "damage", "note": "always on, so draw the teeth at half alpha and no fill"},
    {"from": "weapon mines", "wire": "zone mine + boom", "radius": 150, "type": "damage"},
    {"from": "weapon tripwire", "wire": "zone wire", "radius": 12, "type": "damage", "note": "strip"},
    {"from": "weapon harbor_bell", "wire": "ring", "radius": 340, "type": "damage"},
    {"from": "weapon rail_spike", "wire": "beam", "radius": 80, "type": "damage", "note": "strip"},
    {"from": "card rescue_flare", "wire": "boom", "radius": 220, "type": "damage"},
    {"from": "card cold_snap", "wire": "ring", "radius": 300, "type": "slow", "note": "frozen look"},
    {"from": "card chain_reaction", "wire": "boom", "radius": 250, "type": "damage"},
    {"from": "card blast_dodge", "wire": "boom", "radius": 260, "type": "damage"},
    {"from": "card borrowed_time", "wire": "ring", "radius": 200, "type": "shield"},
    {"from": "set spikes", "wire": "ring", "radius": 220, "type": "damage"},
    {"from": "set guardian", "wire": "ring", "radius": 200, "type": "shield"},
    {"from": "set firestorm, shatter, explosive_crew", "wire": "boom", "radius": 150, "type": "damage"},
    {"from": "set wall", "wire": "not sent today", "radius": 300, "type": "shield", "note": "aura, see wire.auras"},
    {"from": "set bodyguard", "wire": "not sent today", "radius": 320, "type": "shield", "note": "aura"},
    {"from": "set field_command", "wire": "not sent today", "radius": 350, "type": "buff", "note": "aura"},
    {"from": "item field_radio", "wire": "not sent today", "radius": 350, "type": "buff", "note": "aura"},
    {"from": "card team_fire", "wire": "not sent today", "radius": 300, "type": "buff", "note": "draw a line to the ally instead of a ring"},
    {"from": "enemy spitter", "wire": "telegraph", "radius": 90, "type": "warnEnemy"},
    {"from": "enemy spitter puddle", "wire": "zone acid", "radius": 90, "type": "hazard"},
    {"from": "enemy bloater", "wire": "telegraph + boom", "radius": 180, "type": "warnEnemy"},
    {"from": "enemy brute slam", "wire": "telegraph + boom", "radius": 230, "type": "warnEnemy"},
    {"from": "enemy runner sprint", "wire": "telegraph", "radius": 25, "type": "warnEnemy", "note": "strip"},
    {"from": "boss charge", "wire": "telegraph", "radius": 120, "type": "warnBoss", "note": "strip, half width"},
    {"from": "boss barrage", "wire": "telegraph + boom", "radius": 120, "type": "warnBoss"},
    {"from": "boss claw sweep", "wire": "telegraph + cone", "radius": 580, "type": "warnBoss", "note": "cone of 120 degrees"},
    {"from": "boss spore wall", "wire": "telegraph + zone wall", "radius": 45, "type": "warnBoss", "note": "strip, half width. The safe gap gets two heal-green posts and no fill"},
    {"from": "boss wipe", "wire": "nova", "radius": 0, "type": "warnBoss", "note": "whole screen"},
    {"from": "boss arena", "wire": "BossSnap.arena", "radius": 850, "type": "arena"},
    {"from": "map quest search, hold, deliver, escort", "wire": "MapQuestSnap.points", "radius": 0, "type": "quest", "note": "radius comes with the snapshot"},
    {"from": "map quest root cluster or gel mat", "wire": "MapQuestSnap.points", "radius": 65, "type": "quest", "note": "brackets only, and a health bar"},
    {"from": "map quest can on the ground", "wire": "MapQuestSnap.cans", "radius": 56, "type": "quest", "note": "brackets only"},
    {"from": "map quest done", "wire": "ring", "radius": 400, "type": "buff"},
    {"from": "camp reward mortar", "wire": "telegraph + boom", "radius": 280, "type": "damage", "note": "mark for the telegraph"},
    {"from": "crate, marked and waiting", "wire": "QuestSnap.x,y", "radius": 100, "type": "chest", "note": "fills in 1 s, the item chest in 0.5 s"},
    {"from": "crate quest capture zone", "wire": "QuestSnap.zones", "radius": 270, "type": "quest"},
    {"from": "crate quest flag and base", "wire": "QuestSnap.flag, base", "radius": 120, "type": "quest"},
    {"from": "crate quest won", "wire": "ring", "radius": 260, "type": "buff"},
    {"from": "item chest", "wire": "ChestSnap", "radius": 100, "type": "chest"},
    {"from": "downed teammate", "wire": "PlayerSnap.ls = 1", "radius": 160, "type": "revive"},
    {"from": "pickup range", "wire": "SelfSnap, new field pick", "radius": 100, "type": "pickup", "note": "base value, grows with the pickup stat"}
  ],
  "circleWire": {
    "field": "y",
    "value": "index in circleTypes",
    "on": ["boom", "cone", "ring", "beam", "cast", "telegraph"],
    "zones": "no new field, look the zone kind up in circleMap",
    "second": "`also` stays on the client, looked up by source where the kind is enough",
    "auras": {"field": "PlayerSnap.au", "bits": ["wall", "bodyguard", "field_command", "field_radio", "side_by_side", "shared_healing"], "radii": [300, 320, 350, 350, 250, 300]},
    "pickup": {"field": "SelfSnap.pick", "value": "stats.pickup"}
  }
}
```

## 3D art direction

Low-poly and flat-shaded: chunky shapes, few colors, no outlines and no texture on people. What a hero is must be clear from the shape alone at 120 pixels high.

### Scale and camera

These numbers match the camera of the wave 1 client, so nothing has to move.

| Setting | Value |
| --- | --- |
| Units | 100 sim units are 1 three.js unit. x stays x, sim y becomes z, up is y. |
| Hero height | 158 (Tullo) to 206 (Dorrum). The body that collides stays a circle of 60. |
| Zombie height | 162 for a shambler, 316 for a brute, 400 for the Hive Mother. |
| Camera | Looks down at 55 degrees from the south, 30 degree lens, 1758 units from the hero. It never turns and never zooms. |
| Ground in view at 16:9 | 708 units north of the hero, 484 south, 837 to each side at the hero, 1031 at the top edge. |
| Hero on a 1080p screen | About 120 pixels high. |

- **The server has to change one number.** The camera sees 708 units north. Zombies appear 80 units outside `VIEW_HALF_H`, which is 600, so at 680 they would pop up on screen. `VIEW_HALF_H` has to be 640. `VIEW_HALF_W` can stay at 1100.
- **Tall props hide ground.** A prop hides 0.7 of its height on its north side, so a building of 300 hides 210 units. Any prop over 110 high fades to 28% while it stands between the camera and a living hero of your team.
- **Heights are low on purpose.** People are about 1.5 times life size next to the props. A car is 95 high and a two-storey building is 300.
- **The camera leans** at most 120 units toward the Hive Mother when she is within 1200. Aiming always uses the real cursor position on the ground.

### Light and color

One sun with shadows, one sky light, and at most 6 small lights near lamps, fires and beacons. Ground stays under 5% average luminance and everything a player must react to is brighter than that. Accent colors belong to heroes, circles and pickups. Props use dull versions.

| Map | Light | Ground | Accents |
| --- | --- | --- | --- |
| City | Overcast evening, street lamps on | `#2B2E33` | lamp light, brick, bus teal |
| Camp | Late sun through dust, floodlights on | `#3A3A2C` | floodlight, tarp green, rust red |
| Farm | Cold morning, low mist | `#3B3F2A` | hay, barn red, mist |
| Hospital | Night after rain, backup lights | `#343B3E` | cold window light, wall white, hospital green |
| Rail yard | Last hour of sun, long shadows | `#3A332D` | boxcar rust, signal steel, lamp glass |

```json
{
  "art3d": {
    "camera": {
      "projection": "perspective",
      "fovVertical": 30,
      "pitchDegrees": 55,
      "yaw": 0,
      "distance": 1758,
      "lookAt": "the hero, on the ground",
      "view": {"north": 708, "south": 484, "halfWidthNorth": 1031, "halfWidthHero": 837, "halfWidthSouth": 705},
      "viewAt": "16:9. Any other window shape zooms in, so nobody sees farther",
      "needsConstants": {"VIEW_HALF_W": 1100, "VIEW_HALF_H": 640},
      "playerCanTurnIt": false,
      "playerCanZoomIt": false,
      "bossLean": {"when": "she is alive and within 1200", "shift": 0.15, "maxUnits": 120, "easeSeconds": 0.6}
    },
    "scale": {
      "axes": "three.x = sim x / 100, three.z = sim y / 100, three.y is up",
      "heroHeight": [158, 206],
      "heroBodyRadius": 30,
      "zombieHeight": 162,
      "propHeight": "people are drawn about 1.5 times life size next to the props, so a car is 95 high and a two-storey building 300",
      "fade": {"when": "a prop over 110 high stands between the camera and any living hero on your team", "opacity": 0.28, "seconds": 0.2},
      "hiddenPerHeight": 0.7
    },
    "light": {
      "sun": {"type": "directional", "shadowMap": 2048, "covers": [2600, 1700], "followsCamera": "snapped to whole shadow texels", "softness": "PCF soft, radius 3"},
      "sky": "hemisphere light, no texture",
      "points": {"max": 6, "shadows": false, "range": 420, "where": "the nearest lamps, fires and beacons"},
      "tone": "ACES filmic, exposure 1.0, sRGB output",
      "fog": {"from": 2060, "to": 4360},
      "groundLuminanceMax": 0.05
    },
    "palettes": [
      {"map": "city", "mood": "Overcast evening, street lamps on.", "sun": ["#AFC0D6", 1.6, "from the northwest, 45 degrees up"], "skyTop": "#5B6B80", "skyBottom": "#2A2622", "fog": "#1B2027", "ground": "#2B2E33", "accents": ["#E0A24A lamp light", "#8C3B32 brick", "#3F6F78 bus teal"]},
      {"map": "camp", "mood": "Late afternoon through dust, floodlights on.", "sun": ["#E8C79A", 1.7, "from the west, 35 degrees up"], "skyTop": "#6E6A5A", "skyBottom": "#2E2B20", "fog": "#26241C", "ground": "#3A3A2C", "accents": ["#F0D9A0 floodlight", "#5E6B3E tarp green", "#A8452E rust red"]},
      {"map": "farm", "mood": "Cold morning, low mist.", "sun": ["#C9D6C6", 1.5, "from the east, 30 degrees up"], "skyTop": "#74807A", "skyBottom": "#2B2C1F", "fog": "#23291F", "ground": "#3B3F2A", "accents": ["#B0894B hay", "#7D2F2A barn red", "#8FA39A mist"]},
      {"map": "hospital", "mood": "Night after rain, backup lights only.", "sun": ["#9FB8D9", 1.3, "moon from the northeast, 55 degrees up"], "skyTop": "#3E4C61", "skyBottom": "#1D2226", "fog": "#12181D", "ground": "#343B3E", "accents": ["#BFE6DA cold window light", "#D9DDDA wall white", "#2F8F6B hospital green"]},
      {"map": "railyard", "mood": "Last hour of sun, long shadows, smoke.", "sun": ["#F0A868", 1.8, "from the southwest, 28 degrees up"], "skyTop": "#6B5A55", "skyBottom": "#2A211B", "fog": "#261C17", "ground": "#3A332D", "accents": ["#9A4B2F boxcar rust", "#4F6472 signal steel", "#E9D9B0 lamp glass"]}
    ],
    "budget": {
      "fps": 60,
      "drawCalls": 180,
      "zombiesInView": 150,
      "zombiesTotal": 400,
      "heroTris": 9000,
      "trisInView": 600000,
      "zombieDrawing": "instanced, one mesh per type, animation baked to a texture (8 clips, 24 frames each)",
      "textures": "1024 for ground, 512 for props, no texture on hero gear",
      "particles": 600,
      "shadowCasters": "heroes, elites, boss, props. Zombies get a round blob shadow"
    }
  }
}
```

### Heroes

Each hero is one of the packed CC0 bodies (Quaternius, listed by file name in `base`), recolored, with gear built in code and pinned to bones. `size` is width, height and depth in sim units. Bone names are the ones in the files, such as `Wrist.R`.

| Hero | Base | Height | Width | Reads as |
| --- | --- | ---: | ---: | --- |
| Pella | `punkw` | 184 | 0.96 | a long diagonal pole with a pink light |
| Sivra | `womanB` | 178 | 1.06 | a dark figure under a green square with a white plus |
| Brontel | `swat` | 198 | 1.42 | a black and blue slab in front of the widest body |
| Ombru | `astronaut` | 194 | 1.22 | a silver bell with a ring of flame |
| Kestil | `hooded` | 182 | 0.90 | a small red hood with a long bright blade behind it |
| Dorrum | `worker` | 206 | 1.24 | a wide yellow vest with two gray stripes and an I-shaped block |
| Veskir | `advw` | 196 | 0.92 | a dark triangle crossed by a wide bow |
| Nacreth | `womanA` | 176 | 0.96 | a white figure under a steel circle ringed in cyan |
| Tullo | `womanB` | 158 | 1.00 | a round lime helmet between two antennas |
| Torven | `swat` | 192 | 1.08 | a broad figure with a long tan rifle |

- **Three shapes per hero.** One on the head or back, one in the hand, one at the waist or chest. If a part can't be seen from the game camera, leave it out.
- **The accent color** is on one large part and nowhere else on the body. The seat color goes on the ring under the feet, never on the hero.
- **Shared bases must not look shared.** Brontel and Torven are both `swat`, so Brontel is wider, taller and behind a shield. Sivra and Tullo are both `womanB`, so Sivra has the pack and Tullo has the helmet and is the shortest.
- **An evolved weapon** changes the shape in the hand, not only its color.
- **Hit reaction** is a red rim for 0.1 s. A hero's body never turns white, because white is the revive circle.

```json
{
  "heroModels": [
    {
      "id": "pella",
      "base": "punkw",
      "height": 184,
      "width": 0.96,
      "swatches": {"skin": "#7A4B32", "hair": "#15110F", "top": "#2B2A2B", "legs": "#2B2A2B", "shoes": "#1A1A1B", "accent": "#FF5FA2"},
      "gear": [
        {"part": "hair puff", "bone": "Head", "shape": "sphere", "color": "#15110F", "place": "on the crown, flat shaded", "size": [54.0, 47.5, 54.0]},
        {"part": "goggles", "bone": "Head", "shape": "2 cylinders", "color": "#BFD4DC", "place": "on the forehead", "size": [19.0, 9.5, 19.0]},
        {"part": "blast apron", "bone": "Torso", "shape": "curved plate", "color": "#343434", "place": "chest to knees, follows the hips by half", "size": [63.5, 98.5, 9.5]},
        {"part": "gauntlets", "bone": "LowerArm.L, LowerArm.R", "shape": "cylinder", "color": "#5B3A24", "place": "over the forearms", "size": [24.0, 41.0, 24.0]},
        {"part": "flare bandolier", "bone": "Chest", "shape": "8 cylinders on a strip", "color": "#FF5FA2 caps", "place": "across the chest", "size": [8.0, 19.0, 8.0]}
      ],
      "weapon": {"name": "Flare staff", "bone": "Wrist.R", "size": [11.0, 238.0, 11.0], "color": "#7C8288", "detail": "3 mortar tubes of 15x40 on top with a pink flame between them, point light range 240"},
      "evolved": "6 tubes in a ring, the flame turns white with a pink edge",
      "readsAs": "a long diagonal pole with a pink light"
    },
    {
      "id": "sivra",
      "base": "womanB",
      "height": 178,
      "width": 1.06,
      "swatches": {"skin": "#5A3A28", "hair": "#C4C8CC", "top": "#1E2A44", "legs": "#1E2A44", "shoes": "#141416", "accent": "#4CC46A"},
      "gear": [
        {"part": "medical pack", "bone": "Chest", "shape": "rounded box", "color": "#4CC46A", "place": "on the back", "size": [78.0, 84.5, 34.5]},
        {"part": "plus sign", "bone": "Chest", "shape": "2 boxes", "color": "#FFFFFF", "place": "on the pack lid", "size": [47.0, 14.0, 3.0]},
        {"part": "reflective bands", "bone": "Torso, UpperArm.L, UpperArm.R", "shape": "torus", "color": "#C9CED3", "place": "chest and upper arms", "size": [53.0, 6.0, 53.0]},
        {"part": "gloves", "bone": "Wrist.L, Wrist.R", "shape": "sphere", "color": "#3E7FC1", "place": "over the hands", "size": [14.0, 14.0, 14.0]}
      ],
      "weapon": {"name": "Vial launcher", "bone": "Wrist.R", "size": [18.5, 22.0, 90.5], "color": "#4A4F55", "detail": "round drum of 40 with 6 glowing green vials"},
      "evolved": "9 vials in the drum and one along the barrel",
      "readsAs": "a dark figure under a green square with a white plus"
    },
    {
      "id": "brontel",
      "base": "swat",
      "height": 198,
      "width": 1.42,
      "swatches": {"skin": "#B7896B", "hair": "covered", "top": "#3B4148", "legs": "#3B4148", "shoes": "#141619", "accent": "#3F7DFF"},
      "gear": [
        {"part": "collar", "bone": "Chest", "shape": "open torus", "color": "#2E3338", "place": "around the neck, flared", "size": [72.5, 25.0, 72.5]},
        {"part": "chest and thigh plates", "bone": "Chest, UpperLeg.L, UpperLeg.R", "shape": "rounded boxes", "color": "#141619", "place": "outside the padding", "size": [63.0, 47.0, 12.5]},
        {"part": "helmet light", "bone": "Head", "shape": "sphere", "color": "#3F7DFF", "place": "left side, emissive", "size": [9.5, 9.5, 9.5]}
      ],
      "weapon": {"name": "Ballistic shield", "bone": "LowerArm.L", "size": [103.5, 151.0, 9.5], "color": "#16181B", "detail": "police blue band across the top third, glass slot 40x10, curved 15 degrees. A steel ram of 14x60 in the right hand"},
      "evolved": "second blue band and 4 blunt ram teeth on the front edge",
      "readsAs": "a black and blue slab in front of the widest body"
    },
    {
      "id": "ombru",
      "base": "astronaut",
      "height": 194,
      "width": 1.22,
      "swatches": {"skin": "covered", "hair": "covered", "top": "#C9CED3", "legs": "#C9CED3", "shoes": "#23262A", "accent": "#FF7A1A"},
      "gear": [
        {"part": "coat skirt", "bone": "Hips", "shape": "open cone", "color": "#C9CED3", "place": "waist to shins, metalness 0.9, roughness 0.35, soot at the hem", "size": [98.5, 92.0, 98.5]},
        {"part": "fuel cylinder", "bone": "Chest", "shape": "capsule", "color": "#4A4F55", "place": "upright on the back", "size": [35.0, 86.0, 35.0]},
        {"part": "burner belt", "bone": "Hips", "shape": "torus with 12 nozzles", "color": "#2B2E33", "place": "each nozzle has a flame of 12, #FF7A1A", "size": [89.0, 12.5, 89.0]}
      ],
      "weapon": {"name": "Burner lance", "bone": "Wrist.R", "size": [14.5, 14.5, 95.5], "color": "#4A4F55", "detail": "flared mouth of 34, orange glow, hose to the cylinder"},
      "evolved": "second row of nozzles, white flames with an orange edge, mouth twice as wide",
      "readsAs": "a silver bell with a ring of flame"
    },
    {
      "id": "kestil",
      "base": "hooded",
      "height": 182,
      "width": 0.9,
      "swatches": {"skin": "#E3B393", "hair": "#A8522B", "top": "#E23B3B", "legs": "#17181B", "shoes": "#17181B", "accent": "#E23B3B"},
      "gear": [{"part": "messenger bag", "bone": "Chest", "shape": "rounded box", "color": "#17181B", "place": "flat across the back", "size": [50.0, 41.0, 15.5]}, {"part": "knee guards", "bone": "LowerLeg.L, LowerLeg.R", "shape": "half sphere", "color": "#6B7075", "place": "front of the knees", "size": [20.5, 20.5, 12.5]}],
      "weapon": {"name": "Leaf spring sword", "bone": "Wrist.R", "size": [4.5, 12.5, 138.0], "color": "#5A6067", "detail": "straight, one edge #E8EEF2 with low roughness, black tape grip of 25, no guard"},
      "evolved": "blade 30 longer with a red glowing edge",
      "readsAs": "a small red hood with a long bright blade behind it"
    },
    {
      "id": "dorrum",
      "base": "worker",
      "height": 206,
      "width": 1.24,
      "swatches": {"skin": "#D9B49A", "hair": "#8F9294 beard", "top": "#F5C518 vest, #B9BEC2 shirt", "legs": "#5B432C", "shoes": "#3A2A1C", "accent": "#F5C518"},
      "gear": [
        {"part": "scalp", "bone": "Head", "shape": "half sphere", "color": "#D9B49A", "place": "closes the head where the hard hat was", "size": [40.0, 22.5, 40.0]},
        {"part": "beard braid", "bone": "Head", "shape": "3 spheres", "color": "#8F9294", "place": "under the chin", "size": [14.5, 35.5, 14.5]},
        {"part": "tool belt", "bone": "Hips", "shape": "torus and 4 boxes", "color": "#4A3522", "place": "at the waist", "size": [67.5, 16.0, 67.5]}
      ],
      "weapon": {"name": "Rail hammer", "bone": "Wrist.R", "size": [13.0, 180.0, 13.0], "color": "#6A6F74", "detail": "head is a rail cut of 40x38x90 with a clear I shape, #7A4A32 with two bright faces"},
      "evolved": "two rail sections side by side with yellow bolts",
      "readsAs": "a wide yellow vest with two gray stripes and an I-shaped block"
    },
    {
      "id": "veskir",
      "base": "advw",
      "height": 196,
      "width": 0.92,
      "swatches": {"skin": "#3B271D", "hair": "#0F0D0C", "top": "#34373B poncho", "legs": "#3A3D40", "shoes": "#4A3522", "accent": "#A77BFF"},
      "gear": [
        {"part": "rain poncho", "bone": "Chest", "shape": "3-sided cone", "color": "#34373B", "place": "shoulders to hips, inner side #A77BFF", "size": [110.5, 82.0, 91.5]},
        {"part": "braids", "bone": "Head", "shape": "4 capsules", "color": "#0F0D0C", "place": "tied at the nape", "size": [6.5, 53.5, 6.5]},
        {"part": "quiver", "bone": "Hips", "shape": "cylinder with 10 arrows", "color": "#2A241E", "place": "right hip, violet vanes", "size": [22.0, 60.0, 22.0]}
      ],
      "weapon": {"name": "Compound bow", "bone": "Wrist.L", "size": [9.5, 164.5, 22.0], "color": "#1A1B1E", "detail": "cam of 18 at each tip, string moves with the draw, violet sight"},
      "evolved": "2 more cams, longer sight, a violet line behind each arrow",
      "readsAs": "a dark triangle crossed by a wide bow"
    },
    {
      "id": "nacreth",
      "base": "womanA",
      "height": 176,
      "width": 0.96,
      "swatches": {"skin": "#C49A74", "hair": "#101012", "top": "#E6E4DC", "legs": "#3A434D", "shoes": "#C9CCC8", "accent": "#6FE0FF"},
      "gear": [
        {"part": "parka skirt", "bone": "Hips", "shape": "open cone", "color": "#E6E4DC", "place": "waist to knees, stitched lines in the normal map", "size": [72.5, 69.0, 72.5]},
        {"part": "fleece collar", "bone": "Chest", "shape": "torus", "color": "#8E9498", "place": "around the neck", "size": [53.5, 19.0, 53.5]},
        {"part": "coolant flask", "bone": "Chest", "shape": "cylinder lying on its side, lid out", "color": "#AEB6BC", "place": "on the back, lower half frosted white, lid ring #6FE0FF emissive", "size": [85.0, 47.0, 85.0]},
        {"part": "cable reel", "bone": "Hips", "shape": "cylinder", "color": "#6A6F74", "place": "left hip", "size": [25.0, 12.5, 25.0]}
      ],
      "weapon": {"name": "Cryo launcher", "bone": "Wrist.R", "size": [31.5, 31.5, 75.5], "color": "#5C636A", "detail": "square mouth of 30, cyan canister loaded, hose to the flask"},
      "evolved": "second square mouth, the whole flask is frosted",
      "readsAs": "a white figure under a steel circle ringed in cyan"
    },
    {
      "id": "tullo",
      "base": "womanB",
      "height": 158,
      "width": 1.0,
      "swatches": {"skin": "#E3B797", "hair": "#A8452E", "top": "#6E757B", "legs": "#6E757B", "shoes": "#1B1C1F", "accent": "#B6E03A"},
      "gear": [
        {"part": "safety helmet", "bone": "Head", "shape": "half sphere with a brim", "color": "#B6E03A", "place": "covers the crown", "size": [53.5, 30.0, 59.5]},
        {"part": "head lamp", "bone": "Head", "shape": "cylinder", "color": "#FFFFFF", "place": "front of the helmet, emissive", "size": [12.0, 7.5, 12.0]},
        {"part": "remote tray", "bone": "Chest", "shape": "box", "color": "#17181B", "place": "in front of the belly, 2 sticks and a lit screen", "size": [50.5, 6.0, 33.0]},
        {"part": "antennas", "bone": "Chest", "shape": "2 thin cylinders", "color": "#17181B", "place": "behind the shoulders, sway 6 degrees when running", "size": [2.0, 95.5, 2.0]}
      ],
      "weapon": {"name": "Grabber pole", "bone": "Wrist.R", "size": [6.0, 125.0, 6.0], "color": "#8A9096", "detail": "two-jaw clamp of 20 at the tip"},
      "evolved": "lime light at the clamp",
      "readsAs": "a round lime helmet between two antennas"
    },
    {
      "id": "torven",
      "base": "swat",
      "height": 192,
      "width": 1.08,
      "swatches": {"skin": "covered", "hair": "covered", "top": "#4B5240", "legs": "#4B5240", "shoes": "#20231F", "accent": "#C9B48A"},
      "gear": [
        {"part": "night vision mount", "bone": "Head", "shape": "box", "color": "#17181B", "place": "front of the helmet", "size": [12.5, 14.0, 15.5]},
        {"part": "headset", "bone": "Head", "shape": "2 cylinders", "color": "#2B2E2A", "place": "over the ears", "size": [14.0, 9.5, 14.0]},
        {"part": "magazine pouches", "bone": "Chest", "shape": "3 boxes", "color": "#6A6248", "place": "front of the plate carrier", "size": [17.5, 25.0, 11.0]},
        {"part": "chest radio", "bone": "Chest", "shape": "box and antenna", "color": "#17181B", "place": "left side", "size": [12.5, 25.0, 9.5]},
        {"part": "wolf patch", "bone": "UpperArm.L", "shape": "flat decal", "color": "#9AA0A3", "place": "left shoulder", "size": [22.0, 22.0, 0.0]}
      ],
      "weapon": {"name": "Vanguard carbine", "bone": "Wrist.R", "size": [11.0, 25.0, 116.5], "color": "#C9B48A", "detail": "M4 shape with a suppressor of 34, second hand on the front rail"},
      "evolved": "longer suppressor and a round drum magazine",
      "readsAs": "a broad figure with a long tan rifle"
    }
  ]
}
```

### Zombies

All of them wear what they wore that week: gowns, rail vests, office shirts. The gel is the same two colors on every one, `#C9736B` with a `#FF5A4A` glow, so it's clear that they belong to one thing. It is never green, because green is healing.

| Type | Height | Width | What gives it away |
| --- | ---: | ---: | --- |
| Shambler | 162 | 1.00 | slow, upright, uneven |
| Runner | 158 | 0.85 | thin, leaning forward, glowing legs |
| Spitter | 174 | 1.00 | a pale lump under the chin that swells before it spits |
| Bloater | 170 | 1.90 | a ball with small arms |
| Brute | 316 | 2.00 | wide and lopsided, 4 arms, white hospital badges |
| Nest | 80 | 2.20 | a wet red mat with three lumps, no person at all |

```json
{
  "zombieModels": [
    {"type": "shambler", "height": 162, "width": 1.0, "tris": 1500, "outfits": ["hospital gown and bare feet", "rail worker vest", "torn coat and jeans"], "tints": ["#7F8C7A", "#8A8478", "#6F7F86"], "gel": "one shoulder wound", "move": "Walk, head tilted, one foot drags", "reads": "slow, upright, uneven"},
    {"type": "runner", "height": 158, "width": 0.85, "tris": 1500, "outfits": ["running clothes", "gown with torn legs"], "tints": ["#97907F"], "gel": "both legs from hip to ankle, brightest while it sprints", "move": "Run_Arms at 1.3 speed, body leans 25 degrees forward", "reads": "thin and leaning, glowing legs"},
    {"type": "spitter", "height": 174, "width": 1.0, "tris": 1400, "outfits": ["office shirt"], "tints": ["#86906B"], "gel": "swollen throat and belly, #D7E36A inside", "move": "Walk. Before a spit the throat swells for 0.8 s and the head goes back", "reads": "a pale lump under the chin"},
    {"type": "bloater", "height": 170, "width": 1.9, "tris": 1500, "outfits": ["split overalls"], "tints": ["#8E8A72"], "gel": "stretched belly you can see through", "move": "slow waddle. On the 0.6 s fuse it grows to 1.25 and shakes", "reads": "a ball with small arms"},
    {"type": "brute", "height": 316, "width": 2.0, "tris": 3000, "outfits": ["two bodies joined at the ribs, a third head on the back, 5 hospital badges on lanyards"], "tints": ["#7A7468"], "gel": "seams between the bodies", "move": "heavy walk on 4 arms and 2 legs. Slam: both big arms up for 0.9 s, then down", "reads": "wide, tall and lopsided, with white badges that catch the light"},
    {"type": "nest", "height": 80, "width": 2.2, "tris": 900, "outfits": ["gel mat over bed frames and tubes, 3 mounds"], "tints": ["#5B3A38"], "gel": "mounds pulse once each 3 s, just before new runners stand up", "move": "none", "reads": "a wet red patch with three lumps"}
  ]
}
```

### The Hive Mother

She is the waste tank of ward 3, full of gel, dragging herself along on limbs wrapped around bed rails. She has no horns, no teeth, no face with eyes and no clothes. From the game camera players mostly look into the open top of the tank, so that glowing circle is the part to get right.

- **Above half health** the tank is closed except for one tear down the front.
- **Below half** it splits into 3 plates held together by gel, and the core shows as a bright column.
- **Enraged** the gel boils over the rim and pulses twice a second.
- **When a nest dies and she is stunned**, the tear opens wide. That's the moment to hit her, and it has to look like it.
- **Defeated**, the plates fall outward and the gel runs flat and goes dark in 3 seconds. She isn't gone for good, so nothing burns or explodes.

```json
{
  "bossModel": {
    "type": "hive_mother",
    "height": 400,
    "radius": 150,
    "tris": 15000,
    "base": "built in code, no humanoid base",
    "parts": [
      {"part": "tank", "shape": "upright steel drum", "size": [250, 280, 250], "color": "#9BA3A6", "detail": "dented stainless, metalness 0.8, roughness 0.45. Stencil WARD 3 and WASTE, one green hospital band, torn pipe stubs, a pressure gauge"},
      {"part": "lid", "shape": "round hatch pushed open to one side", "size": [200, 20, 200], "color": "#6F777B", "detail": "from above the open mouth is a glowing gel circle. This is what players see most"},
      {"part": "split", "shape": "tear down the front from lid to floor", "size": [80, 260, 40], "color": "#C9736B", "detail": "gel bulges through, with the outlines of hands and faces pressing from the inside. It opens when she is stunned and glows #FF9A8A"},
      {"part": "legs", "shape": "6 thick gel limbs", "size": [56, 190, 56], "color": "#A85A55", "detail": "wound around bed rails and drip stands, 2 joints each, they reach out and drag the tank"},
      {"part": "long arm", "shape": "gel arm ending in a bent bed frame", "size": [60, 460, 60], "color": "#A85A55", "detail": "makes the claw sweep, so its reach matches the 580-unit cone"},
      {"part": "trail", "shape": "flat gel decal", "size": [280, 0, 280], "color": "#5A2B2E", "detail": "left behind her, fades in 6 s"}
    ],
    "forbidden": ["horns", "crown", "teeth", "a face with eyes", "a skirt or clothes", "claws of bone", "red cross signs"],
    "phases": [
      {"when": "above 50% HP", "look": "tank closed except the front tear, gauge in the green"},
      {"when": "below 50% HP", "look": "the drum splits into 3 plates held by gel, the core is visible as a bright column, 2 more limbs, gauge in the red"},
      {"when": "enraged", "look": "gel boils out of the lid, light pulses at 2 Hz, steam from every pipe stub"},
      {"when": "defeated", "look": "the plates fall outward, the gel runs flat over 3 s and goes dark"}
    ],
    "gel": {"base": "#C9736B", "glow": "#FF5A4A", "roughness": 0.15, "note": "every zombie wound uses the same two colors, so all the dead look like parts of her. Not green: green is healing"}
  }
}
```

### Animations

Clip names in `from` are the ones in the packed files. A `mask` means only that part of the body plays the clip, so a hero can run and shoot at the same time.

```json
{
  "clips": {
    "hero": [
      {"name": "idle", "from": "Idle, Idle_Gun or Idle_Sword", "loop": true, "seconds": 2.4, "when": "not moving"},
      {"name": "run", "from": "Run", "loop": true, "seconds": 0.62, "when": "moving, speed scaled by move speed / 450", "mask": "legs"},
      {"name": "runBack, runLeft, runRight", "from": "Run, legs turned up to 60 degrees from the torso, played backward past 120", "loop": true, "when": "moving away from the aim", "mask": "legs"},
      {"name": "attack", "from": "see attackByHero", "loop": false, "seconds": "weapon cooldown, 0.45 at most", "mask": "Abdomen and up", "when": "the weapon fires, also while running"},
      {"name": "cast", "from": "Interact or Punch_Left", "loop": false, "seconds": 0.35, "mask": "Abdomen and up", "when": "Q, E or F"},
      {"name": "ultimate", "from": "Interact held at its peak, both arms up", "loop": false, "seconds": 0.6, "when": "R"},
      {"name": "dodge", "from": "Roll", "loop": false, "seconds": 0.18, "when": "Space, stretched to 0.3 s with the end blended into run"},
      {"name": "dash", "from": "Run frame 4 held, body leaned 30 degrees", "loop": false, "seconds": "dash time", "when": "a dash ability"},
      {"name": "hit", "from": "HitRecieve", "loop": false, "seconds": 0.2, "additive": 0.6, "when": "HP lost, at most every 0.4 s. Rim light in red for 0.1 s, never a white body"},
      {"name": "downed", "from": "Death, stopped at 70%", "loop": false, "seconds": 0.7, "when": "downed, then breathes on the ground"},
      {"name": "revive", "from": "Death played backward", "loop": false, "seconds": 0.6, "when": "standing up"},
      {"name": "help", "from": "Interact", "loop": true, "seconds": 1, "when": "reviving a teammate, turned toward them"},
      {"name": "win", "from": "Idle_Gun_Pointing or Punch_Right upward", "loop": false, "seconds": 1.5, "when": "result screen"}
    ],
    "attackByHero": {
      "pella": "Punch_Right with the staff tip up, 0.4 s",
      "sivra": "Idle_Gun_Shoot, 0.3 s",
      "brontel": "Punch_Left with the shield, 0.4 s",
      "ombru": "arms out from the body, belt flares, 0.3 s",
      "kestil": "Sword_Slash, left and right in turn, 0.22 s a cut",
      "dorrum": "Sword_Slash slowed, hammer passes behind the head, hit at 45% of 0.45 s",
      "veskir": "code clip: draw 60%, hold, release, 0.45 s",
      "nacreth": "Idle_Gun_Shoot with a big kick, 0.35 s",
      "tullo": "Punch_Right pointing with the pole, 0.3 s",
      "torven": "Idle_Gun_Shoot, or Run_Shoot when moving, kick of 3 degrees per round"
    },
    "zombie": [
      {"name": "walk or run", "from": "Walk, Run_Arms", "loop": true, "phases": 8, "when": "moving, speed scaled, each body starts at its own phase"},
      {"name": "attack", "from": "Punch, Run_Attack", "loop": false, "seconds": 0.5, "when": "contact damage"},
      {"name": "windup", "from": "Idle_Attack held", "loop": false, "when": "spitter, bloater, brute and runner warnings, as long as the warning"},
      {"name": "hit", "from": "HitReact", "loop": false, "seconds": 0.15, "when": "flag hit, tint 30% toward white for 0.06 s"},
      {"name": "stunned", "from": "current frame held, tremble of 2 units", "loop": true, "when": "flag stun, ice tint when it is frozen"},
      {"name": "rise", "from": "Death played backward", "loop": false, "seconds": 0.7, "when": "summoned by a nest or a quest"},
      {"name": "death", "from": "Death", "loop": false, "seconds": 0.6, "when": "killed, falls away from the hit, sinks after 1.5 s. 40 bodies at most, the oldest goes first"}
    ],
    "boss": [
      {"name": "drag", "loop": true, "seconds": 1.4, "when": "walking, limbs reach in pairs and the tank tilts 6 degrees"},
      {"name": "chargeMark", "seconds": 1.5, "when": "charge warning, limbs pull back and the tank leans away"},
      {"name": "charge", "when": "charging, tank on its side and rolling"},
      {"name": "barrage", "seconds": 1, "when": "lid opens, gel lobs go up, land with the warning"},
      {"name": "sweep", "seconds": 1.2, "when": "long arm goes back for 0.9 s, then crosses the cone in 0.3 s"},
      {"name": "wall", "seconds": 1.5, "when": "tank slams down and a line of spores rises at the edge"},
      {"name": "stunned", "seconds": 1.5, "when": "nest destroyed, tear opens wide and the core shows"},
      {"name": "split", "seconds": 2, "when": "50% HP"},
      {"name": "enrage", "seconds": 1.2, "when": "enraged"},
      {"name": "death", "seconds": 3, "when": "defeated"}
    ],
    "robot": [{"name": "drive", "loop": true, "when": "moving, wheels turn"}, {"name": "clamp", "seconds": 0.22, "when": "it bites"}],
    "loader": [{"name": "drive", "loop": true, "when": "moving, tracks turn"}, {"name": "slam", "seconds": 0.4, "when": "once a second, forks go up and down"}]
  }
}
```
