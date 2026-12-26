"""Cut the cream background off characters/art/*.png and write small sprites and portraits."""
from collections import deque
from pathlib import Path

from PIL import Image, ImageFilter

GAME = Path(__file__).resolve().parent.parent
SRC = GAME.parent / "characters" / "art"
OUT = GAME / "public" / "art"
HEROES = ["pella", "sivra", "brontel", "torven", "kestil", "dorrum", "veskir", "nacreth", "tullo", "ombru"]
WORK_HEIGHT = 768  # cut out at this size, then downscale for clean edges


def close(a, b, tol):
    return abs(a[0] - b[0]) <= tol and abs(a[1] - b[1]) <= tol and abs(a[2] - b[2]) <= tol


def cut_out(img):
    img = img.convert("RGB")
    w, h = img.size
    px = img.load()
    bg = px[2, 2]
    clear = bytearray(w * h)
    seen = bytearray(w * h)

    def region(start, tol):
        queue = deque([start])
        seen[start[1] * w + start[0]] = 1
        found = []
        while queue:
            x, y = queue.popleft()
            found.append((x, y))
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and close(px[nx, ny], bg, tol):
                    seen[ny * w + nx] = 1
                    queue.append((nx, ny))
        return found

    # The background that touches the border.
    border = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    for p in border:
        if not seen[p[1] * w + p[0]] and close(px[p], bg, 22):
            for x, y in region(p, 22):
                clear[y * w + x] = 1
    # Holes closed in by arms and gear. Tighter match, so cream clothing survives.
    for y in range(0, h, 3):
        for x in range(0, w, 3):
            if not seen[y * w + x] and close(px[x, y], bg, 7):
                hole = region((x, y), 7)
                if len(hole) > 150:
                    for hx, hy in hole:
                        clear[hy * w + hx] = 1

    alpha = Image.frombytes("L", (w, h), bytes(0 if c else 255 for c in clear))
    alpha = alpha.filter(ImageFilter.MinFilter(3))  # shave the pale fringe
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out.crop(alpha.getbbox())


def fit_height(img, height):
    width = max(1, round(img.width * height / img.height))
    return img.resize((width, height), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for hero in HEROES:
        src = Image.open(SRC / f"{hero}.png")
        src = src.resize((round(src.width * WORK_HEIGHT / src.height), WORK_HEIGHT), Image.LANCZOS)
        cut = cut_out(src)
        fit_height(cut, 96).save(OUT / f"{hero}.png")
        fit_height(cut, 256).save(OUT / f"{hero}_portrait.png")
        print(hero, cut.size)


if __name__ == "__main__":
    main()
