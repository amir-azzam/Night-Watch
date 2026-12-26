"""Copy the three map packages into public/maps/<id>/ and write one normalized
shared/data/maps.json that both the sim and the client read.

Normalized form (world units, map 4800 square):
  ground  {texture, rect:[x,y,w,h]}        rect is top left
  decals  {image, x, y, rot, scale}        x,y is the centre, rot in radians clockwise
  props   {image, x, y, rot, scale, collide:[x,y,w,h]|null, layer}
"collide" is top left. Both source packages already use these conventions, so the
importer checks them and fails loudly if a package breaks them.

--check also composes each map from the normalized data and prints how far it is
from the package's preview.png (mean absolute difference, 0..255).
"""
import json
import math
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parent.parent
MAPS = ROOT.parent / "characters" / "maps"
SOURCES = {
    "city": MAPS / "gemini" / "overrun_city",
    "camp": MAPS / "astra" / "camp",
    "farm": MAPS / "astra" / "farm",
}
SIZE = 4800


def normalize(map_id: str, src: Path) -> dict:
    raw = json.loads((src / "map.json").read_text())
    assert raw["size"] == SIZE, f"{map_id}: size {raw['size']}"

    def image(name: str) -> str:
        assert (src / name).is_file(), f"{map_id}: missing {name}"
        return name

    def placed(item: dict) -> dict:
        rot = float(item.get("rot", 0))
        assert abs(rot) <= 2 * math.pi + 0.01, f"{map_id}: rot {rot} is not radians"
        return {"image": image(item["image"]), "x": item["x"], "y": item["y"],
                "rot": rot, "scale": item.get("scale", 1)}

    props = []
    for p in raw["props"]:
        c = p.get("collide")
        if c:
            assert c[2] > 0 and c[3] > 0 and -50 <= c[0] <= SIZE and -50 <= c[1] <= SIZE, f"{map_id}: collide {c}"
        props.append({**placed(p), "collide": c, "layer": p.get("layer", "below")})

    return {
        "id": map_id,
        "name": raw["name"].capitalize(),
        "ground": [{"texture": image(g["texture"]), "rect": g["rect"]} for g in raw["ground"]],
        "decals": [placed(d) for d in raw.get("decals", [])],
        "props": props,
        "spawn": raw["spawn"],
        "zones": [{"kind": z["kind"], "x": z["x"], "y": z["y"], "r": z["r"]} for z in raw["eventZones"]],
        "bossArena": raw["bossArena"],
    }


def copy(map_id: str, src: Path, data: dict) -> None:
    dst = ROOT / "public" / "maps" / map_id
    if dst.exists():
        shutil.rmtree(dst)
    for folder in ("ground", "props"):
        (dst / folder).mkdir(parents=True)
        for png in sorted((src / folder).glob("*.png")):
            shutil.copyfile(png, dst / folder / png.name)
    shutil.copyfile(src / "preview.png", dst / "preview.png")
    Image.open(src / "preview.png").convert("RGB").resize((320, 320), Image.LANCZOS).save(dst / "thumb.png")
    (dst / "map.json").write_text(json.dumps(data, indent=1))


def compose(src: Path, data: dict, out: int = 1600) -> Image.Image:
    k = out / SIZE
    canvas = Image.new("RGBA", (out, out), (0, 0, 0, 255))
    cache: dict[str, Image.Image] = {}

    def load(name: str) -> Image.Image:
        if name not in cache:
            cache[name] = Image.open(src / name).convert("RGBA")
        return cache[name]

    for g in data["ground"]:
        x, y, w, h = g["rect"]
        tile = load(g["texture"])
        box = (round(x * k), round(y * k), round((x + w) * k), round((y + h) * k))
        small = tile.resize((max(1, round(tile.width * k)), max(1, round(tile.height * k))), Image.BILINEAR)
        layer = Image.new("RGBA", (box[2] - box[0], box[3] - box[1]))
        # Tiles are anchored at the world origin, so neighbouring rects line up.
        ox, oy = -(box[0] % small.width), -(box[1] % small.height)
        for tx in range(ox, layer.width, small.width):
            for ty in range(oy, layer.height, small.height):
                layer.paste(small, (tx, ty))
        canvas.alpha_composite(layer, (box[0], box[1]))

    for item in data["decals"] + data["props"]:
        img = load(item["image"])
        s = item["scale"] * k
        img = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.BILINEAR)
        if item["rot"]:
            img = img.rotate(-math.degrees(item["rot"]), expand=True, resample=Image.BILINEAR)
        x, y = round(item["x"] * k - img.width / 2), round(item["y"] * k - img.height / 2)
        canvas.alpha_composite(img, (max(0, x), max(0, y)), (max(0, -x), max(0, -y)))
    return canvas


def main() -> None:
    maps = {}
    for map_id, src in SOURCES.items():
        data = normalize(map_id, src)
        copy(map_id, src, data)
        maps[map_id] = data
        solid = sum(1 for p in data["props"] if p["collide"])
        print(f"{map_id}: {len(data['props'])} props ({solid} solid), {len(data['decals'])} decals, {len(data['zones'])} zones")
        if "--check" in sys.argv:
            ours = compose(src, data).convert("RGB")
            theirs = Image.open(src / "preview.png").convert("RGB").resize(ours.size)
            diff = ImageStat.Stat(ImageChops.difference(ours, theirs)).mean
            print(f"  difference from preview.png: {sum(diff) / 3:.2f}")
            ours.save(f"/tmp/compose_{map_id}.png")
    (ROOT / "shared" / "data" / "maps.json").write_text(json.dumps(maps, separators=(",", ":")))


if __name__ == "__main__":
    main()
