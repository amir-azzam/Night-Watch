"""Build a throwaway sprite sheet from a hero still, to check the frame animation path.

Usage: make-test-sheet.py [--directional] <out path without extension> <row name>...
Each row gets two tinted, tilted frames. With --directional a row name ends in its facing
(walk_down, walk_up, ...) and the frames carry a large arrow that way, so a screenshot shows
which row is playing. Never point this at public/: real sheets live there.
"""
import colorsys
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

args = sys.argv[1:]
directional = args[0] == "--directional"
if directional:
    args = args[1:]
out, rows = Path(args[0]), args[1:]
still = Image.open(Path(__file__).resolve().parent.parent / "public" / "art" / "pella.png").convert("RGBA")
SIZE = 128
COLORS = {"down": (60, 140, 255), "up": (255, 210, 60), "right": (90, 220, 120), "left": (230, 90, 220)}
ARROWS = {
    "down": [(64, 122), (34, 76), (52, 76), (52, 24), (76, 24), (76, 76), (94, 76)],
    "up": [(64, 10), (34, 56), (52, 56), (52, 108), (76, 108), (76, 56), (94, 56)],
    "right": [(122, 66), (76, 36), (76, 54), (20, 54), (20, 78), (76, 78), (76, 96)],
    "left": [(6, 66), (52, 36), (52, 54), (108, 54), (108, 78), (52, 78), (52, 96)],
}

sheet = Image.new("RGBA", (SIZE * 2, SIZE * len(rows)))
for r, name in enumerate(rows):
    facing = name.rsplit("_", 1)[-1]
    color = tuple(int(c * 255) for c in colorsys.hsv_to_rgb(r / len(rows), 0.8, 1)) + (255,)
    for k in range(2):
        if directional and facing in ARROWS:
            cell = Image.new("RGBA", (SIZE, SIZE))
            draw = ImageDraw.Draw(cell)
            shift = 4 if k else -4
            draw.polygon([(x, y + shift // 2) for x, y in ARROWS[facing]], fill=COLORS[facing] + (255,), outline=(0, 0, 0, 255), width=4)
            sheet.alpha_composite(cell, (k * SIZE, r * SIZE))
            continue
        img = still.rotate(8 if k else -8, expand=True)
        solid = Image.new("RGBA", img.size, color)
        solid.putalpha(img.getchannel("A"))
        img = Image.blend(img, solid, 0.5)
        sheet.alpha_composite(img, (k * SIZE + (SIZE - img.width) // 2, r * SIZE + max(0, SIZE - img.height)))
out.parent.mkdir(parents=True, exist_ok=True)
sheet.save(f"{out}.png")
data = {
    "frameWidth": SIZE, "frameHeight": SIZE, "height": 200,
    "rows": {name: {"row": r, "frames": 2, "fps": 6} for r, name in enumerate(rows)},
}
if directional:
    data["directional"] = True
Path(f"{out}.json").write_text(json.dumps(data))
