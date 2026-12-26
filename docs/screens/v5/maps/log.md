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
