# Varrow environment review

Each pair shows the original painting on the left and a frame from the production Three.js renderer on the right. The gallery uses the same lens and a fixed scout position chosen for the landmark. Gameplay sheets use the live tracking camera and DOM HUD. The paintings put several landmarks closer together than the collision data allows. In particular the trailers and tank cradle are 17 metres apart, the tractor is in another field, and the rail pit is a walkable boss arena. The bridge and steel grating carry players at ground level.

These are subjective scores out of ten. The first four columns evaluate each environment. Readability and motion score the environment's contribution, including occlusion, framing, light and movement. The player and enemy art is the existing build on this branch and is under separate review. The crowd and boss frames are stress cases for the same camera.

## Round 1

| Map | Materials | Silhouette | Light | Match | Readability | Motion |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Downtown | 7 | 7 | 6 | 6 | 7 | 7 |
| Gate Six | 7 | 6 | 6 | 5 | 8 | 7 |
| Farm | 7 | 8 | 6 | 6 | 8 | 7 |
| Hospital | 7 | 7 | 6 | 6 | 7 | 7 |
| Rail yard | 7 | 7 | 7 | 6 | 8 | 7 |

The bus and the checkpoint arch need more room in the frame. The yard's reflective spots read as bright paint and the bay windows are blown out. The rural terrain has rectangular seams, repeated tufts and a dark cast. The rail bridge needs clearer structural depth. The boss fits under the HUD, but the sweep crowd sits too near the ability bar. The original character hit tint and outlines remain visible in the [live run](round-1/gameplay.jpg).

## Round 2

| Map | Materials | Silhouette | Light | Match | Readability | Motion |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Downtown | 8 | 8 | 7 | 7 | 8 | 8 |
| Gate Six | 7 | 7 | 7 | 7 | 8 | 8 |
| Farm | 8 | 8 | 7 | 7 | 8 | 8 |
| Hospital | 8 | 8 | 7 | 7 | 8 | 8 |
| Rail yard | 8 | 8 | 7 | 7 | 8 | 8 |

The geometry now reflects in the road. The sky highlights and lamp streaks still compete with the glass. Ground layers feather at their edges, but the two country maps need continuous wheel ruts, and the checkpoint needs a fence behind the wire. The tunnel mouth is too rectangular and the red light is too even. The grating is clearer than the pit wall. Drifting dust is subtle. [The camera frames the sweep](round-2/gameplay.jpg) with more space above the bottom row of skills.

## Round 3

| Map | Materials | Silhouette | Light | Match | Readability | Motion |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Downtown | 9 | 8 | 8 | 8 | 8 | 8 |
| Gate Six | 8 | 8 | 8 | 8 | 8 | 8 |
| Farm | 8 | 8 | 8 | 8 | 8 | 8 |
| Hospital | 8 | 8 | 8 | 8 | 6 | 8 |
| Rail yard | 8 | 8 | 8 | 8 | 8 | 8 |

The new glass, blinds and tar catch enough light to read. Street corners and continuous wheel ruts bring the layouts closer to the art. The camp grass casts heavy plank-like shadows. The [trailer aisle](round-3/gameplay.jpg) revealed a detached roof panel two metres south of its own solid, occluding the party even after the trailer fades. The portal needs stonework around its outer corners and a dark interior behind the gel. The pit floor is now visible under the grating.

## Round 4

Another worker picked the job up here. The scenes were rebuilt, so this round is a new start more than a polish pass. Ground and walls now use CC0 scans with normal maps, plants use real cut-outs, the frame is drawn in HDR with bloom and a colour grade for each map, and the shade and the mirror image in wet ground are baked per map. Each map has its own scene file with what stands past its edge and what lies on its ground. The players and zombies are the finished ones from the main branch.

| Map | Materials | Silhouette | Light | Match | Readability | Motion |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Downtown | 8 | 9 | 9 | 8 | 8 | 7 |
| Gate Six | 8 | 9 | 8 | 8 | 8 | 7 |
| Farm | 8 | 9 | 9 | 8 | 9 | 8 |
| Hospital | 8 | 8 | 9 | 8 | 9 | 7 |
| Rail yard | 8 | 9 | 8 | 8 | 8 | 7 |

What was wrong before is gone: low plants cast no shadow, so there are no plank shapes on the grass, the trailers are single bodies that fade as a whole, and the tunnel has a stone arch with a dark mouth behind the fall. The [aisle](round-4/gameplay.jpg) shows the party over the faded trailer.

What is still wrong: the floor of the turntable pit has a busy stone pattern and its rails are more brown than yellow. The open part of the rail yard is still thin next to the painting. Nothing moves in the wet maps except the ripples. The local hero needs more help in a big crowd on the two brown maps. Lamp light on the road is paler than the amber in the painting.

## Round 5

| Map | Materials | Silhouette | Light | Match | Readability | Motion |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Downtown | 9 | 9 | 8 | 8 | 8 | 8 |
| Gate Six | 8 | 9 | 8 | 8 | 9 | 8 |
| Farm | 8 | 9 | 9 | 8 | 9 | 9 |
| Hospital | 8 | 9 | 9 | 8 | 9 | 8 |
| Rail yard | 8 | 9 | 8 | 8 | 9 | 8 |

The table has yellow rails, a plain wet floor and a striped lip, and spur tracks and boards cross the slab. A light drizzle falls on the two wet maps, dead leaves blow everywhere, and a soft pool of light follows the local hero. The north farm bridge was 60 cm narrower than the ground people can walk on, so heroes walked on water beside it. A new test looks for things like that on every map, and the bridge now covers the whole gap. The tractor is easier to read from above.

What is still wrong: the city road is too blue, the camp is darker than its painting, and the dirt in the camp and the yard is too stony.

## Round 6

| Map | Materials | Silhouette | Light | Match | Readability | Motion |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Downtown | 9 | 9 | 8 | 9 | 9 | 9 |
| Gate Six | 9 | 9 | 9 | 8 | 9 | 9 |
| Farm | 9 | 9 | 9 | 8 | 9 | 9 |
| Hospital | 8 | 9 | 9 | 8 | 9 | 9 |
| Rail yard | 9 | 9 | 9 | 8 | 9 | 9 |

The road, the dirt and the concrete were matched to colours measured in the paintings. Smoke rises from the sheds, the farmhouses, the tents and the shunter, steam from the street grates, and exhaust from the generators. It is one draw call for each map. Fires gutter, and one lamp in seven has a loose wire.

What is still wrong: the paintings have autumn brush that the yard, the camp and the farm lack. The boxcars are red where the painting has rust orange. The slab in the hospital's waste yard looks dry, and the lamps in the city are too pale.

## Round 7

| Map | Materials | Silhouette | Light | Match | Readability | Motion |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Downtown | 9 | 9 | 9 | 9 | 9 | 9 |
| Gate Six | 9 | 9 | 9 | 9 | 9 | 9 |
| Farm | 9 | 9 | 9 | 9 | 9 | 9 |
| Hospital | 9 | 9 | 9 | 9 | 9 | 9 |
| Rail yard | 9 | 9 | 9 | 9 | 9 | 9 |

Gold brush grows at the corners of things in the yard and the camp, and rust-red shrubs in the meadow. The boxcars are rust orange, the waste yard is wet, and the street lamps throw long amber streaks on the road. [The boss frames](round-7/boss.jpg) show the whole tank on each map.

The person who built the scenes gave these scores, so read them next to the pictures. Match compares colours, materials, light and the look of each thing. It leaves out the layout, which the collision data fixes: the paintings put in one frame what the game spreads over 20 to 40 metres. For that reason the open part of the rail yard and the waste yard hold fewer large things than their paintings.

### Speed at minute 12

Four players with the finished characters and the HUD, in headless Chrome at 1280 by 720 on a Radeon 860M. Each row is the heaviest of the places measured on that map, for 4 seconds each. `tools/blender/maps/play.mjs` repeats the test.

| Map | Median frame | p99 frame | Draw calls | Peak triangles | Zombies alive |
| --- | ---: | ---: | ---: | ---: | ---: |
| Downtown | 16.7 ms | 17.7 ms | 98 | 514k | 127 to 187 |
| Gate Six | 16.7 ms | 17.6 ms | 96 | 479k | 86 to 185 |
| Farm | 16.7 ms | 17.6 ms | 108 | 429k | 165 to 183 |
| Hospital | 16.7 ms | 17.6 ms | 87 | 425k | 112 to 184 |
| Rail yard | 16.7 ms | 17.9 ms | 99 | 506k | 151 to 197 |

The boss fight, with 80 to 90 zombies, takes up to 158 draw calls and 385k triangles.
