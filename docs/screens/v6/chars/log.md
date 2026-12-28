# V6 characters

Every picture comes from the running game on `PORT=3539` to `3541`, except the two `heads-uncovered` sheets, which use the same models under plain studio light.

| Picture | What it shows |
| --- | --- |
| `rescue-city`, `rescue-city-close` | Pella kneels by a downed teammate in the City, in profile |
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
| Triangles per hero with gear, base and evolved | 6,606 to 8,986 | 9,000 |
| Triangles per infected close by, Brute apart | 3,386 to 3,828, Brute 5,158 | 3,900, Brute 5,200 |
| Crowd of 178 to 184, 3 runs: draw calls | 91 to 92 | 180 |
| Crowd of 178 to 184, 3 runs: peak triangles | 559,919 to 570,977 | 575,000 |
| Deepest point of a roll, all vertices, 49 samples per form (`pose.test.ts`) | under 1 cm | 1 cm |
| Browser errors, all captures | 0 | 0 |
| Two rebuilds of all eleven textures | identical | identical |

These come from the round before. They were not measured again. The rig, the poses and the renderer have not changed since.

| Check | Result | Limit |
| --- | --- | --- |
| Largest jump of a planted boot, 30 live stops | 3.7 cm | 6 cm |
| Broken pixels, crew and horde and boss, 40 frames | 0 | 0 |

Make the sheets again from `game/` after a build. Run `angles` on its own, because effects left over from the crowd bleach the first sheet.

```
PORT=3539 node ../tools/blender/characters/check.mjs /tmp/crew angles
PORT=3539 node ../tools/blender/characters/check.mjs /tmp/crew motion,boss,horde,crowd
```

`rescue-city`, `heads-uncovered`, `base-behind-evolved-in-front` and `runner-rush` come from a one-off script that is not in the repository.
