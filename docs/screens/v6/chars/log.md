# V6 characters

Every picture comes from the running game on `PORT=3531`, except the two `heads-uncovered` sheets, which use the same models under plain studio light.

| Picture | What it shows |
| --- | --- |
| `rescue-city`, `rescue-city-close` | Pella kneels by a downed teammate in the City, in profile, as in the complaint |
| `crew-1`, `crew-2` | All ten heroes at 0, 45, 90, 180, -90 and -45 degrees. `-heads` is close up, `-grey` has no paint, `-evolved` has the evolved gear |
| `infected-1`, `infected-2` | All eight bodies of the infected at the same angles |
| `heads-uncovered` | The five covered heads without helmet, hood or mask |
| `base-behind-evolved-in-front` | Base and evolved gear at the camera of the game, 1280x720 |
| `runner-rush` | Both Runner bodies before, twice during and after the rush. Top row close detail, bottom row far detail |
| `motion` | Run, slash, smash, shoot, bow, cast, roll, hit, down, revive, death and win, four moments each |
| `boss-*` | The Hive Mother calm, split open and in the middle of a sweep |
| `crowd` | The crowd used for the numbers below |

| Check | Result | Limit |
| --- | --- | --- |
| Triangles per hero with gear, base and evolved | up to 8,978 | 9,000 |
| Crowd of 177: draw calls | 91 to 99 | 180 |
| Crowd of 177: peak triangles | 576,065 | 600,000 |
| Largest jump of a planted boot, 30 live stops | 3.7 cm | 6 cm |
| Deepest point of a roll, all vertices, 49 samples per form | under 1 cm | 1 cm |
| Broken pixels, crew and horde and boss, 40 frames | 0 | 0 |
| Two rebuilds of all eleven textures | identical | identical |

Make the sheets again from `game/` after a build with `PORT=3531 node ../tools/blender/characters/check.mjs /tmp/crew angles,motion,boss,horde,crowd`.
