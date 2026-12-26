# 3D models

All models are by Quaternius (https://quaternius.com) and are CC0 1.0 (public domain dedication,
https://creativecommons.org/publicdomain/zero/1.0/). No attribution is required. Each file was
downloaded from the Poly Pizza page listed, which shows CC0 1.0, and then trimmed to the animation
clips the game plays with `scripts/pack-models.py`. Checked on 2026-12-26.

| File | Model and pack | Model page | Download |
| --- | --- | --- | --- |
| `swat.glb` | SWAT, Ultimate Modular Men | https://poly.pizza/m/Btfn3G5Xv4 | https://static.poly.pizza/713f6535-f4f3-4367-a4c6-ced126ae0936.glb |
| `worker.glb` | Worker, Ultimate Modular Men | https://poly.pizza/m/Yg2bQZO6Hj | https://static.poly.pizza/3a5f3056-ffe6-42eb-bd52-122afcbd22b2.glb |
| `astronaut.glb` | Astronaut, Ultimate Modular Men | https://poly.pizza/m/3hC2i0CTuO | https://static.poly.pizza/0076345b-bbea-42d5-931c-4a5ad2050b18.glb |
| `punkw.glb` | Punk, Ultimate Modular Women | https://poly.pizza/m/djXoqejw6w | https://static.poly.pizza/1d368679-1d9a-4d5c-9095-877144b02d00.glb |
| `womanA.glb` | Animated Woman, Ultimate Modular Women | https://poly.pizza/m/nIItLV9nxS | https://static.poly.pizza/46d6db5a-3c9f-4238-8cdf-8eb7194498dc.glb |
| `womanB.glb` | Animated Woman, Ultimate Modular Women | https://poly.pizza/m/qJ2gsTUBHL | https://static.poly.pizza/ba7a1955-ea51-4cb9-a561-188bdef0a6c7.glb |
| `hooded.glb` | Hooded Adventurer, Ultimate Modular Women | https://poly.pizza/m/y9KWOVG21R | https://static.poly.pizza/3186b8e9-afd5-4d48-846c-b2b530cd23e2.glb |
| `advw.glb` | Adventurer, Ultimate Modular Women | https://poly.pizza/m/ZwF0K7WBmu | https://static.poly.pizza/69689495-028d-4b81-8678-792338a5693e.glb |

Pack pages by the author, each naming CC0:

- https://quaternius.com/packs/ultimatemodularcharacters.html
- https://quaternius.com/packs/ultimatemodularwomen.html

The game no longer loads these `.glb` files. They are kept until someone decides to remove them.

## Characters

Everything on screen is original work made for this game. No outside model or texture is used.

| File | What it is | Made by |
| --- | --- | --- |
| `pella.webp` and the nine other hero files | The front, back and weapon drawings from the hero sheets in `characters/maps/heroes`, cut out and cleaned | `tools/blender/characters/atlas.mjs` |
| `infected.webp` | Painted clothes, skin and faces for eight infected | `tools/blender/characters/infected.mjs` |

The bodies, the gear and the waste tank are built in code, in `client/three/characters`, `client/three/gear.ts`
and `client/three/boss.ts`.
