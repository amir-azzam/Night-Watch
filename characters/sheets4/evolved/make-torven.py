"""Placeholder art for Torven's evolved weapon, Hard target: his own attack rows with a longer
suppressor and a round drum magazine painted on. Replace it with drawn frames when there are some.

Run from anywhere: python3 characters/sheets4/evolved/make-torven.py
It starts from the size-matched sheet the game uses, and writes both this folder and the game's.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
BASE = ROOT / "game" / "public" / "art" / "sheets4" / "torven"
OUT = (ROOT / "characters" / "sheets4" / "evolved", ROOT / "game" / "public" / "art" / "sheets4" / "evolved")
SIZE, UP = 128, 4  # cell size, and the supersample used for smooth edges
DIRS = ("down", "up", "right", "left")  # rows 8 to 11 of the base sheet

EDGE, TUBE, BAND, DRUM = (20, 18, 16, 255), (196, 170, 126, 255), (84, 74, 58, 255), (70, 74, 72, 255)


def layer():
    image = Image.new("RGBA", (SIZE * UP, SIZE * UP), (0, 0, 0, 0))
    return image, ImageDraw.Draw(image)


def box(x0, y0, x1, y1):
    return [x0 * UP, y0 * UP, x1 * UP, y1 * UP]


def settle(image):
    return image.resize((SIZE, SIZE), Image.LANCZOS)


def drum(draw, x, y, r):
    draw.ellipse(box(x - r, y - r, x + r, y + r), fill=DRUM, outline=EDGE, width=int(1.4 * UP))
    draw.ellipse(box(x - r + 2, y - r + 2, x + r - 2, y + r - 2), outline=TUBE, width=UP)
    draw.ellipse(box(x - 1.5, y - 1.5, x + 1.5, y + 1.5), fill=TUBE)


def tube(draw, x0, y0, x1, y1, upright=False):
    draw.rounded_rectangle(box(x0, y0, x1, y1), radius=2 * UP, fill=TUBE, outline=EDGE, width=int(1.3 * UP))
    for k in (0.35, 0.65):
        if upright:
            y = y0 + (y1 - y0) * k
            draw.line(box(x0 + 1, y, x1 - 1, y), fill=BAND, width=UP)
        else:
            x = x0 + (x1 - x0) * k
            draw.line(box(x, y0 + 1, x, y1 - 1), fill=BAND, width=UP)


def take(cell, area):
    """Lifts a region, the muzzle flash, out of a cell."""
    piece = cell.crop(area)
    cell.paste((0, 0, 0, 0), area)
    return piece


def side(cell, k, way):
    """way is 1 facing right and -1 facing left."""
    firing = k in (1, 2)
    # Where the old barrel ends, and its height, in a right facing cell.
    tip, y = ((97, 49.5) if firing else (92, 51.5)) if way > 0 else ((30, 49.5) if firing else (36, 52))
    reach = 13
    flash = None
    if firing:
        area = (tip, 38, SIZE, 62) if way > 0 else (0, 38, tip, 62)
        flash, at = take(cell, area), (area[0] + way * reach, area[1])
    image, draw = layer()
    near, far = tip - way * 9, tip + way * reach
    tube(draw, min(near, far), y - 4, max(near, far), y + 3.5)
    drum_x = (70 if firing else 69) if way > 0 else (54 if firing else 59)
    drum(draw, drum_x, 60, 7.5)
    cell.alpha_composite(settle(image))
    if flash:
        cell.alpha_composite(flash, at)


def front(cell, k):
    """Aiming at the viewer: the can is seen end on, the drum hangs under the hands."""
    firing = k in (1, 2)
    flash = take(cell, (55, 37, 73, 52)) if firing else None
    image, draw = layer()
    y = 47 if firing else 43
    drum(draw, 64, y + 14, 8)
    draw.ellipse(box(58, y - 6, 70, y + 6), fill=TUBE, outline=EDGE, width=int(1.3 * UP))
    draw.ellipse(box(61.5, y - 2.5, 66.5, y + 2.5), fill=EDGE)
    cell.alpha_composite(settle(image))
    if flash:
        cell.alpha_composite(flash, (55, 37))


def back(cell, k):
    """Aiming away: only the longer can shows, over the helmet."""
    firing = k in (1, 2)
    flash = None
    if firing:
        flash = take(cell, (55, 0, 73, 14))
    image, draw = layer()
    foot, top = (16, 5) if firing else (20, 7)
    tube(draw, 60.5, top, 68, foot, upright=True)
    cell.alpha_composite(settle(image))
    if flash:
        cell.alpha_composite(flash, (55, 0))


def main():
    base = Image.open(BASE.with_suffix(".png")).convert("RGBA")
    spec = json.loads(BASE.with_suffix(".json").read_text())
    sheet = Image.new("RGBA", (6 * SIZE, 4 * SIZE), (0, 0, 0, 0))
    rows = {}
    for row, name in enumerate(DIRS):
        source = spec["rows"][f"attack_{name}"]
        for k in range(source["frames"]):
            cell = base.crop((k * SIZE, source["row"] * SIZE, (k + 1) * SIZE, (source["row"] + 1) * SIZE))
            if name == "down":
                front(cell, k)
            elif name == "up":
                back(cell, k)
            else:
                side(cell, k, 1 if name == "right" else -1)
            sheet.paste(cell, (k * SIZE, row * SIZE))
        rows[f"attack_{name}"] = {**source, "row": row}
    out = {"frameWidth": SIZE, "frameHeight": SIZE, "directional": True, "rows": rows,
           "height": spec["height"], "originY": spec["originY"]}
    for folder in OUT:
        sheet.save(folder / "torven.png", optimize=True)
        (folder / "torven.json").write_text(json.dumps(out, indent=2) + "\n")
    print("wrote torven evolved strip")


if __name__ == "__main__":
    main()
