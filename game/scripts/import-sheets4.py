"""Copy the four-direction sheets from characters/sheets4 into public/art/sheets4.

Some attack frames were drawn at another scale than the walk frames of the same facing,
so a hero would shrink or grow on every shot. Each attack row is measured against that
facing's walk row and resized about the feet. Bright effect pixels (muzzle flash, glow)
are left out of the measurement, and only the lower 70% of the body counts for area, so
a raised weapon does not skew it.
"""
import json
import statistics
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "characters" / "sheets4"
DST = ROOT / "public" / "art" / "sheets4"

HERO_HEIGHT = 175  # visible body in world units, client/anim/heroAnim.ts
# radius from shared/data/enemies.ts
ENEMY_RADIUS = {"shambler": 30, "runner": 25, "spitter": 30, "bloater": 46, "brute": 62, "hive_mother": 150}
ENEMY_SCALE = 1.5  # the art reads small next to the heroes at hitbox size
DIRS = ("down", "up", "right", "left")
# Frames drawn too big that height cannot show, because the pose is a wide lunge: torven's
# side shots, whose helmet is 11% wider than in the walk frames. (hero, row, frame): scale.
BY_EYE = {("torven", f"attack_{d}", k): 0.9 for d in ("left", "right") for k in (1, 2)}


def body_of(cell):
    """Bounding box and lower-body pixel count, ignoring glow. None for an empty cell."""
    w, h = cell.size
    px = cell.load()
    solid = []
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 96 and not (r > 210 and g > 170 and b < 140):
                solid.append((x, y))
    if not solid:
        return None
    xs = [p[0] for p in solid]
    ys = [p[1] for p in solid]
    top, bottom = min(ys), max(ys) + 1
    cut = top + 0.3 * (bottom - top)
    lower = [p for p in solid if p[1] >= cut]
    return {
        "top": top,
        "bottom": bottom,
        "height": bottom - top,
        "area": len(lower),
        "cx": statistics.median(p[0] for p in lower),
    }


def measure_row(sheet, size, spec):
    cells = []
    for k in range(spec["frames"]):
        box = (k * size, spec["row"] * size, (k + 1) * size, (spec["row"] + 1) * size)
        cell = sheet.crop(box)
        cells.append((box, cell, body_of(cell)))
    return cells


def middle(cells, key):
    values = [m[key] for _, _, m in cells if m]
    return statistics.median(values) if values else 0


def scales(walk, row, side_view):
    """(sx, sy) that bring a row's body to the size of the walk row."""
    tall = walk["height"] / row["height"]
    wide = (walk["area"] / row["area"]) ** 0.5
    if side_view:
        # A lunge crouches, so only resize one that is clearly drawn small.
        if tall <= 1.04:
            return 1.0, 1.0
        s = min(1.12, max(1.0, wide))
        return s, s
    sy = min(1.08, max(1.0, tall))
    sx = min(1.2, max(1.0, wide * wide / sy))
    return sx, sy


def resize_about_feet(sheet, size, box, cell, m, sx, sy, feet):
    """Scale one cell's content and put its feet on the walk baseline, inside the cell."""
    bbox = cell.getbbox()
    if not bbox:
        return
    content = cell.crop(bbox)
    sx = min(sx, size / content.width)
    sy = min(sy, size / content.height)
    out = content.resize((max(1, round(content.width * sx)), max(1, round(content.height * sy))), Image.LANCZOS)
    x = round(m["cx"] - (m["cx"] - bbox[0]) * sx)
    y = round(feet - (m["bottom"] - bbox[1]) * sy)
    x = min(max(0, x), size - out.width)
    y = min(max(0, y), size - out.height)
    fresh = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    fresh.paste(out, (x, y))
    sheet.paste(fresh, box)


def normalise(name_of_sheet, sheet, spec):
    """Resizes attack rows in place. Returns the walk measurements and what changed."""
    size = spec["frameWidth"]
    rows = spec["rows"]
    walks = {}
    for d in DIRS:
        cells = measure_row(sheet, size, rows[f"walk_{d}"])
        walks[d] = {k: middle(cells, k) for k in ("height", "area", "bottom", "top")}
    changed = []
    targets = [(f"attack_{d}", d) for d in DIRS if f"attack_{d}" in rows] + ([("hurt", "down")] if "hurt" in rows else [])
    for name, d in targets:
        cells = measure_row(sheet, size, rows[name])
        row = {k: middle(cells, k) for k in ("height", "area")}
        if not row["height"]:
            continue
        # A hurt pose flinches, so it is only fixed when it is drawn as small as the worst attack.
        if name == "hurt" and walks[d]["area"] / row["area"] < 1.1:
            continue
        sx, sy = scales(walks[d], row, d in ("left", "right"))
        if sx < 1.02 and sy < 1.02:
            continue
        for box, cell, m in cells:
            if m:
                resize_about_feet(sheet, size, box, cell, m, sx, sy, walks[d]["bottom"])
        changed.append(f"{name} {sx:.2f}x{sy:.2f}")
    for (who, name, k), s in BY_EYE.items():
        if who != name_of_sheet:
            continue
        box, cell, m = measure_row(sheet, size, rows[name])[k]
        resize_about_feet(sheet, size, box, cell, m, s, s, walks[name.split("_")[1]]["bottom"])
        changed.append(f"{name}[{k}] {s:.2f}")
    return walks, changed


def convert(src_json, height_for, out_dir):
    spec = json.loads(src_json.read_text())
    sheet = Image.open(src_json.with_suffix(".png")).convert("RGBA")
    walks, changed = normalise(src_json.stem, sheet, spec)
    size = spec["frameWidth"]
    height, origin = height_for(walks, size)
    out = {**spec, "height": round(height), "originY": round(origin, 3)}
    out_dir.mkdir(parents=True, exist_ok=True)
    sheet.save(out_dir / f"{src_json.stem}.png", optimize=True)
    (out_dir / f"{src_json.stem}.json").write_text(json.dumps(out, indent=2) + "\n")
    print(f"{src_json.stem:12} height {out['height']:4} originY {out['originY']}  {', '.join(changed) or 'unchanged'}")


def hero_frame(walks, size):
    body = statistics.median(w["height"] for w in walks.values())
    feet = statistics.median(w["bottom"] for w in walks.values())
    return HERO_HEIGHT * size / body, feet / size


def enemy_frame(name):
    def frame(walks, size):
        body = walks["down"]["height"]
        centre = (walks["down"]["top"] + walks["down"]["bottom"]) / 2
        return ENEMY_RADIUS[name] * 2.8 * ENEMY_SCALE * size / body, centre / size

    return frame


def main():
    for src in sorted(SRC.glob("*.json")):
        convert(src, hero_frame, DST)
    for src in sorted((SRC / "enemies").glob("*.json")):
        convert(src, enemy_frame(src.stem), DST / "enemies")


if __name__ == "__main__":
    main()
