# 3D models and textures

## Characters

Everything on screen is original work made for this game. No outside model or texture is used.

| File | What it is | Made by |
| --- | --- | --- |
| `pella.webp` and the nine other hero files | The front, back and weapon drawings from the hero sheets in `characters/maps/heroes`, cut out and cleaned | `tools/blender/characters/atlas.mjs` |
| `infected.webp` | Painted clothes, skin and faces for eight infected | `tools/blender/characters/infected.mjs` |

The bodies, the gear and the waste tank are built in code, in `client/three/characters`, `client/three/gear.ts`
and `client/three/boss.ts`.

## Maps

The maps are built in code, in `client/three/world`. Their textures in `public/art/maps` are packed by
`tools/blender/maps/pack_textures.py` from three sources.

- Paintings made for this game: `tools/blender/maps/source`, `details.webp` and the ground tiles in `public/maps/v4`.
- Shapes and noise that the script draws itself, such as `masks.webp`.
- Scans from Poly Haven (https://polyhaven.com), listed below. All are CC0 1.0, see https://polyhaven.com/license.
  No attribution is required. The script downloads the 1k JPG of each colour and normal map from `dl.polyhaven.org`.

| Scan | Used for | Page |
| --- | --- | --- |
| `red_brick_03` | walls and props | https://polyhaven.com/a/red_brick_03 |
| `rock_face_03` | walls and props | https://polyhaven.com/a/rock_face_03 |
| `pine_bark` | walls and props | https://polyhaven.com/a/pine_bark |
| `rusty_metal_05` | walls and props | https://polyhaven.com/a/rusty_metal_05 |
| `rusty_metal_sheet` | walls and props | https://polyhaven.com/a/rusty_metal_sheet |
| `mossy_rock` | walls and props | https://polyhaven.com/a/mossy_rock |
| `rock_wall_10` | walls and props | https://polyhaven.com/a/rock_wall_10 |
| `blue_painted_planks` | walls and props | https://polyhaven.com/a/blue_painted_planks |
| `concrete_pavement` | ground | https://polyhaven.com/a/concrete_pavement |
| `concrete_pavement_02` | ground | https://polyhaven.com/a/concrete_pavement_02 |
| `forest_ground_04` | ground | https://polyhaven.com/a/forest_ground_04 |
| `grass_ground` | ground | https://polyhaven.com/a/grass_ground |
| `dry_ground_rocks` | ground | https://polyhaven.com/a/dry_ground_rocks |
| `brown_mud_03` | ground | https://polyhaven.com/a/brown_mud_03 |
| `farm_soil` | ground | https://polyhaven.com/a/farm_soil |
| `grass_path_3` | ground | https://polyhaven.com/a/grass_path_3 |
| `river_small_rocks` | ground | https://polyhaven.com/a/river_small_rocks |
| `cracked_concrete_02` | ground | https://polyhaven.com/a/cracked_concrete_02 |
| `brown_mud_rocks_01` | ground | https://polyhaven.com/a/brown_mud_rocks_01 |
