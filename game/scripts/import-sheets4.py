"""Copy the art from characters/ into public/art: four-direction sheets (heroes, enemies,
evolved weapons and Tullo's robot), hero portraits and figures, and the card, icon,
pickup and effect packs.

Some attack frames were drawn at another scale than the walk frames of the same facing,
so a hero would shrink or grow on every shot. Each attack row is measured against that
facing's walk row and resized about the feet. Bright effect pixels (muzzle flash, glow)
are left out of the measurement, and only the lower 70% of the body counts for area, so
a raised weapon does not skew it.
"""
import json
import shutil
import statistics
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "characters" / "sheets4"
PUBLIC = ROOT / "public" / "art"
DST = PUBLIC / "sheets4"
HEROES = ("pella", "sivra", "brontel", "ombru", "kestil", "dorrum", "veskir", "nacreth", "tullo", "torven")
FIGURE_HEIGHT = 560  # of the hero select figures, in pixels
ROBOT_FRAME = 96  # world units a 64 px robot frame is drawn at
ALSO_USED = ("gold_coin",)  # the manifest marks it unused, but crates still drop gold
PAPER_EDGE = 22  # how far from the paper colour still counts as its soft edge
PAPER_SAME = 12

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


def walk_sizes(sheet, spec):
    walks = {}
    for d in DIRS:
        cells = measure_row(sheet, spec["frameWidth"], spec["rows"][f"walk_{d}"])
        walks[d] = {k: middle(cells, k) for k in ("height", "area", "bottom", "top")}
    return walks


def normalise(name_of_sheet, sheet, spec, walks):
    """Resizes attack rows in place to the walk measurements. Returns what changed."""
    size = spec["frameWidth"]
    rows = spec["rows"]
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
    return changed


def save(sheet, spec, out_dir, stem):
    out_dir.mkdir(parents=True, exist_ok=True)
    sheet.save(out_dir / f"{stem}.png", optimize=True)
    (out_dir / f"{stem}.json").write_text(json.dumps(spec, indent=2) + "\n")


def load(src_json):
    return json.loads(src_json.read_text()), Image.open(src_json.with_suffix(".png")).convert("RGBA")


def convert(src_json, height_for, out_dir):
    spec, sheet = load(src_json)
    walks = walk_sizes(sheet, spec)
    changed = normalise(src_json.stem, sheet, spec, walks)
    height, origin = height_for(walks, spec["frameWidth"])
    out = {**spec, "height": round(height), "originY": round(origin, 3)}
    save(sheet, out, out_dir, src_json.stem)
    print(f"{src_json.stem:12} height {out['height']:4} originY {out['originY']}  {', '.join(changed) or 'unchanged'}")


def convert_evolved(src_json):
    """An evolved weapon strip is drawn and anchored exactly like its hero's own sheet."""
    base_spec, base = load(SRC / src_json.name)
    walks = walk_sizes(base, base_spec)
    spec, sheet = load(src_json)
    changed = normalise(f"evolved {src_json.stem}", sheet, spec, walks)
    height, origin = hero_frame(walks, spec["frameWidth"])
    save(sheet, {**spec, "height": round(height), "originY": round(origin, 3)}, DST / "evolved", src_json.stem)
    print(f"{src_json.stem:12} evolved  {', '.join(changed) or 'unchanged'}")


def convert_robot():
    """Tullo's robot: one row of walk frames per facing, drawn about 60 units wide."""
    spec, sheet = load(SRC / "tullo_robot.json")
    save(sheet, {**spec, "height": ROBOT_FRAME, "originY": 0.5}, DST, "tullo_robot")
    print("tullo_robot  copied")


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


def cut_out(image):
    """Turns the flat cream paper behind a concept drawing transparent.

    Cream reached from the edge is background. So is any enclosed patch of that same cream
    big enough to be a gap between an arm and the body rather than a highlight.
    """
    rgb = image.convert("RGB")
    w, h = rgb.size
    px = list(rgb.getdata())
    paper = px[2 * w + 2]
    near = [max(abs(p[c] - paper[c]) for c in range(3)) for p in px]
    alpha = [255] * (w * h)
    seen = bytearray(w * h)
    for start in range(w * h):
        if seen[start] or near[start] > PAPER_EDGE:
            continue
        seen[start] = 1
        patch, stack, edge, exact = [], [start], False, 0
        while stack:
            i = stack.pop()
            patch.append(i)
            exact += near[i] <= PAPER_SAME
            x, y = i % w, i // w
            edge = edge or x in (0, w - 1) or y in (0, h - 1)
            for j in (i - 1 if x else -1, i + 1 if x < w - 1 else -1, i - w if y else -1, i + w if y < h - 1 else -1):
                if j >= 0 and not seen[j] and near[j] <= PAPER_EDGE:
                    seen[j] = 1
                    stack.append(j)
        if edge or (len(patch) > 150 and exact > 0.7 * len(patch)):
            for i in patch:
                alpha[i] = 0
    out = rgb.convert("RGBA")
    mask = Image.new("L", (w, h))
    mask.putdata(alpha)
    # Pull the edge in by a pixel so no cream fringe shows on a dark screen.
    out.putalpha(mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6)))
    return out


def convert_art():
    """Portraits for the tiles and the HUD, and full figures for the hero select."""
    art = ROOT.parent / "characters" / "art"
    PUBLIC.mkdir(parents=True, exist_ok=True)
    (PUBLIC / "full").mkdir(exist_ok=True)
    for hero in HEROES:
        full = Image.open(art / f"{hero}.png").convert("RGB")
        full.thumbnail((900, FIGURE_HEIGHT), Image.LANCZOS)
        figure = cut_out(full)
        figure.crop(figure.getbbox()).save(PUBLIC / "full" / f"{hero}.png", optimize=True)
        portrait_src = art / f"{hero}_portrait.png"
        # Torven keeps the portrait he has.
        if portrait_src.exists():
            portrait = Image.open(portrait_src).convert("RGBA")
            portrait.thumbnail((256, 256), Image.LANCZOS)
            portrait.save(PUBLIC / f"{hero}_portrait.png", optimize=True)
        print(f"{hero:12} art")


def copy_pack(name):
    """Copies a C1 art folder and keeps its manifest to the files that are copied."""
    src = ROOT.parent / "characters" / name
    out = PUBLIC / name
    out.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((src / "manifest.json").read_text())
    kept = {
        k: v
        for k, v in manifest["assets"].items()
        if v["kind"] != "preview" and (not v.get("unused") or k in ALSO_USED)
    }
    for asset in kept.values():
        shutil.copyfile(src / asset["file"], out / asset["file"])
    (out / "manifest.json").write_text(json.dumps({"assets": kept}, indent=2) + "\n")
    print(f"{name:12} {len(kept)} files")


def main():
    for src in sorted(SRC.glob("*.json")):
        if src.stem != "tullo_robot":
            convert(src, hero_frame, DST)
    for src in sorted((SRC / "enemies").glob("*.json")):
        convert(src, enemy_frame(src.stem), DST / "enemies")
    for src in sorted((SRC / "evolved").glob("*.json")):
        convert_evolved(src)
    convert_robot()
    convert_art()
    copy_pack("ui")
    copy_pack("fx")


if __name__ == "__main__":
    main()
