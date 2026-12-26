"""Copy the sprite sheets from characters/sheets into public/art/sheets and write the
frame maps in the format client/anim/sheets.ts reads.

The characters in each 128 px hero cell fill about 82% of the cell height with the
feet near 92% down, so the drawn frame is scaled up to keep the visible body at the
old sprite height, and the frame is anchored at the feet.
"""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "characters" / "sheets"
DST = ROOT / "public" / "art" / "sheets"

HERO_HEIGHT = 175  # client/anim/heroAnim.ts
BODY_FILL = 0.82
FEET = 0.92

# radius from shared/data/enemies.ts
ENEMY_RADIUS = {"shambler": 30, "runner": 25, "spitter": 30, "bloater": 46, "brute": 62, "hive_mother": 150}
ENEMY_ORIGIN_Y = 0.62  # body centre sits on the hitbox centre
ENEMY_SCALE = 1.5  # side-view art reads small next to the heroes at hitbox size


def convert(src_json: Path, height: float, origin_y: float) -> dict:
    raw = json.loads(src_json.read_text())
    rows = {
        name: {"row": spec["row"], "frames": spec["frames"], "fps": spec["fps"]}
        for name, spec in raw["animations"].items()
    }
    return {
        "frameWidth": raw["frameWidth"],
        "frameHeight": raw["frameHeight"],
        "height": round(height),
        "originY": origin_y,
        "facing": "flip",
        "rows": rows,
    }


def main() -> None:
    (DST / "enemies").mkdir(parents=True, exist_ok=True)
    for src in sorted(SRC.glob("*.json")):
        out = convert(src, HERO_HEIGHT / BODY_FILL, FEET)
        shutil.copyfile(src.with_suffix(".png"), DST / f"{src.stem}.png")
        (DST / f"{src.stem}.json").write_text(json.dumps(out, indent=2))
        print("hero ", src.stem, out["height"])
    for src in sorted((SRC / "enemies").glob("*.json")):
        height = ENEMY_RADIUS[src.stem] * 2.8 * ENEMY_SCALE / BODY_FILL
        out = convert(src, height, ENEMY_ORIGIN_Y)
        shutil.copyfile(src.with_suffix(".png"), DST / "enemies" / f"{src.stem}.png")
        (DST / "enemies" / f"{src.stem}.json").write_text(json.dumps(out, indent=2))
        print("enemy", src.stem, out["height"])


if __name__ == "__main__":
    main()
