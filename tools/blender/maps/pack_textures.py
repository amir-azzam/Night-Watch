#!/usr/bin/env python3
"""Pack the map textures the game loads from game/public/art/maps/.

    python3 -I tools/blender/maps/pack_textures.py [surfaces ground masks foliage]

Sources are the painted atlases in source/ and CC0 scans from Poly Haven, which are fetched once
into a cache folder outside the repository. Needs Pillow and numpy.

surfaces.webp     4 x 4 cells, 512 px. Colour with its mean brightness moved to MEAN, so a model's
                  tint is the colour you get on screen.
surfaces-n.webp   the same cells, 256 px: normal x, normal y, roughness.
ground-<map>.webp 2 x 2 cells, 1024 px, final colour. ground-<map>-n.webp as above at 512 px.
masks.webp        one tiling 1024 px square: cracks, broad noise, leaf shade.
foliage.webp      4 x 2 cells, 512 px, with alpha.
"""
import math
import os
import site
import sys
import urllib.request
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

# -I leaves out packages installed for one user, so their folder is named here.
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / 'game/public/art/maps'
V4 = ROOT / 'game/public/maps/v4'
CACHE = Path(os.environ.get('MAP_TEXTURE_CACHE', Path.home() / '.cache/swarm-map-textures'))
MEAN = 0.35
LUMA = np.array([0.2126, 0.7152, 0.0722])


def linear(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def encoded(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def scan(name, kind):
    """One 1k map of a Poly Haven texture."""
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / f'{name}_{kind}.jpg'
    if not path.exists():
        url = f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{name}/{name}_{kind}_1k.jpg'
        request = urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'})
        path.write_bytes(urllib.request.urlopen(request, timeout=40).read())
    return Image.open(path).convert('RGB')


def pixels(image, size):
    return np.asarray(image.convert('RGB').resize((size, size), Image.LANCZOS), np.float64) / 255


def tiled(a, band=0.16):
    """Hide the seams of a painted cell by fading each edge into the opposite side."""
    for axis in (0, 1):
        n = a.shape[axis]
        k = int(n * band)
        a = np.moveaxis(a, axis, 0)
        ramp = np.linspace(0.5, 1, k)[:, None, None]
        head, tail = a[:k].copy(), a[-k:].copy()
        a = a.copy()
        a[:k] = head * ramp + tail[::-1] * (1 - ramp)
        a[-k:] = tail * ramp[::-1] + head[::-1] * (1 - ramp[::-1])
        a = np.moveaxis(a, 0, axis)
    return a


def blur(a, radius):
    """Wrapping blur of one channel."""
    n = a.shape[0]
    f = np.fft.fftfreq(n)
    k = np.exp(-2 * (math.pi * radius) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))
    return np.fft.ifft2(np.fft.fft2(a) * k).real


def relief(rgb, strength):
    """A normal map guessed from brightness, for the painted cells."""
    h = rgb @ LUMA
    h = blur(h, 0.8) - blur(h, 24)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    length = np.sqrt(gx * gx + gy * gy + 1)
    return np.stack([0.5 - gx / length * 0.5, 0.5 + gy / length * 0.5], -1)


def levelled(rgb, chroma, contrast):
    lin = linear(rgb)
    grey = (lin @ LUMA)[..., None]
    lin = grey + (lin - grey) * chroma
    lin = np.maximum(lin, 1e-4)
    lin = lin / grey.mean()
    grey = np.maximum((lin @ LUMA)[..., None], 1e-4)
    lin = lin * grey ** (contrast - 1)
    lin = lin / (lin @ LUMA).mean()
    return lin


def painted(cell, size=512):
    atlas = Image.open(HERE / 'source/surfaces.webp').convert('RGB')
    step = atlas.width / 3
    x, y = cell % 3 * step, cell // 3 * step
    m = 7
    return pixels(atlas.crop((int(x + m), int(y + m), int(x + step - m), int(y + step - m))), size)


def sheets():
    """Tin roofing: standing seams, overlapping courses, and a different age for each sheet."""
    base = pixels(scan('rusty_metal_sheet', 'diff'), 512)
    rust = pixels(scan('rusty_metal_05', 'diff'), 512)
    rng = np.random.default_rng(9)
    y, x = np.mgrid[0:512, 0:512]
    column = x // 128
    course = (y + column % 2 * 128) // 256 % 2 + column * 2
    age = rng.random(8)[course]
    drip = blur(rng.random((512, 512)), 9)
    drip = (drip - drip.min()) / np.ptp(drip)
    grey = (base @ LUMA)[..., None]
    a = grey * np.array([0.93, 0.98, 1.04]) * (0.66 + 0.5 * age[..., None])
    mix = np.clip((drip + age * 0.34 - 0.83) * 4.5, 0, 1)[..., None]
    a = a * (1 - mix) + rust * np.array([1.12, 0.9, 0.78]) * mix
    seam = np.minimum(x % 128, 128 - x % 128)
    a *= (1 - 0.5 * np.exp(-((seam - 3) / 2.0) ** 2) + 0.32 * np.exp(-(seam / 1.6) ** 2))[..., None]
    lap = (y + column % 2 * 128) % 256
    a *= (1 - 0.45 * np.exp(-(lap / 4.0) ** 2))[..., None]
    height = 0.5 * np.exp(-(seam / 3.0) ** 2) + lap / 256 * 0.12
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 4
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 4
    return np.clip(a, 0, 1), np.stack([0.5 - gx * 0.5, 0.5 + gy * 0.5], -1)


# name, source, chroma, contrast, base roughness. A number is a painted cell, a string is a scan.
SURFACES = [
    ('paint', 0, 1.0, 1.15, 0.52), ('brick', 'red_brick_03', 1.15, 1.35, 0.9), ('concrete', 2, 0.9, 1.25, 0.86),
    ('wood', 3, 0.95, 1.3, 0.82), ('cloth', 4, 0.8, 1.25, 0.95), ('zinc', 5, 1.0, 1.25, 0.45),
    ('iron', 6, 1.0, 1.25, 0.5), ('rock', 'rock_face_03', 0.55, 1.35, 0.9), ('straw', 8, 0.95, 1.2, 0.95),
    ('bark', 'pine_bark', 0.75, 1.5, 0.95), ('rust', 'rusty_metal_05', 0.72, 1.0, 0.8), ('roof', 'sheets', 1.0, 1.15, 0.5),
    ('boulder', 'mossy_rock', 0.42, 1.35, 0.92), ('masonry', 'rock_wall_10', 0.6, 1.2, 0.92),
    ('boards', 'blue_painted_planks', 0.55, 1.3, 0.8), ('tar', 'details', 0.9, 1.2, 0.6),
]


def surface(row):
    name, source, chroma, contrast, rough = row
    if source == 'sheets':
        rgb, normal = sheets()
    elif source == 'details':
        sheet = Image.open(OUT / 'details.webp').convert('RGB')
        half = sheet.width // 2
        rgb = tiled(pixels(sheet.crop((half + 6, half + 6, half * 2 - 6, half * 2 - 6)), 512))
        normal = relief(rgb, 5)
    elif isinstance(source, int):
        rgb = tiled(painted(source))
        normal = relief(rgb, 7)
    else:
        rgb = pixels(scan(source, 'diff'), 512)
        normal = pixels(scan(source, 'nor_gl'), 512)[..., :2]
        if name == 'boards':
            rgb, normal = np.rot90(rgb), np.rot90(normal)
            normal = np.stack([1 - normal[..., 1], normal[..., 0]], -1)
    lin = levelled(rgb, chroma, contrast)
    grey = lin @ LUMA
    r = np.clip(rough + 0.16 * (1 - np.clip(grey, 0, 2)), 0.05, 1)
    return encoded(lin * MEAN), np.dstack([normal, r])


# For each map, four cells: source, target colour, how much of the source's own hue to keep, contrast.
GROUND = {
    'city': [
        ('v4:city/asphalt', '#474a52', 0.5, 1.15), ('concrete_pavement', '#716d68', 0.7, 1.4),
        ('concrete_pavement_02', '#6f625b', 1.5, 1.7), ('forest_ground_04', '#5a5148', 0.7, 1.4),
    ],
    'camp': [
        ('grass_ground', '#6d6040', 0.8, 1.5), ('dry_ground_rocks', '#77604a', 0.7, 1.35),
        ('forest_ground_04', '#7b6b58', 0.8, 1.5), ('brown_mud_03', '#5b4a3e', 0.7, 1.15),
    ],
    'farm': [
        ('v4:farm/grass', '#6c735f', 0.42, 1.45), ('farm_soil', '#54483f', 0.7, 1.4),
        ('grass_path_3', '#77726a', 0.6, 1.4), ('river_small_rocks', '#5b6260', 0.6, 1.3),
    ],
    'hospital': [
        ('v4:city/asphalt', '#474b52', 0.4, 1.3), ('cracked_concrete_02', '#65676a', 0.4, 1.7),
        ('grass_ground', '#4c5040', 0.8, 1.6), ('concrete_pavement', '#73736f', 0.5, 1.5),
    ],
    'railyard': [
        ('v4:railyard/track_ballast', '#665a4f', 0.8, 1.2), ('forest_ground_04', '#806a55', 0.8, 1.45),
        ('cracked_concrete_02', '#84766a', 0.6, 1.7), ('brown_mud_rocks_01', '#66543f', 0.75, 1.3),
    ],
}


def ground_cell(row):
    source, target, chroma, contrast = row
    if source.startswith('v4:'):
        rgb = pixels(Image.open(V4 / (source[3:] + '.webp')), 1024)
        normal = relief(rgb, 9)
        rough = 0.95 - 0.2 * (rgb @ LUMA)
    else:
        rgb = pixels(scan(source, 'diff'), 1024)
        normal = pixels(scan(source, 'nor_gl'), 1024)[..., :2]
        rough = pixels(scan(source, 'rough'), 1024)[..., 0]
    # Broad light and dark patches in a scan show as a grid once it repeats, so they are flattened.
    lin = linear(rgb)
    flat = blur(lin @ LUMA, 110)
    lin = lin * (flat.mean() / flat)[..., None] ** 0.75
    lin = levelled(encoded(lin / max(1.0, lin.max())), chroma, contrast)
    want = linear(np.array([int(target[i:i + 2], 16) / 255 for i in (1, 3, 5)]))
    tone = want / (want @ LUMA)
    lin = lin / lin.mean((0, 1)) * tone * (want @ LUMA)
    n = np.dstack([normal, rough])
    small = Image.fromarray((np.clip(n, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)
    return encoded(lin), np.asarray(small, np.float64) / 255


def grid(cells, cols):
    rows = [np.concatenate(cells[i:i + cols], 1) for i in range(0, len(cells), cols)]
    return Image.fromarray((np.clip(np.concatenate(rows, 0), 0, 1) * 255 + 0.5).astype(np.uint8))


def half(a):
    n = a.shape[0] // 2
    return a.reshape(n, 2, n, 2, a.shape[2]).mean((1, 3))


def make_surfaces(pool):
    made = list(pool.map(surface, SURFACES))
    grid([c for c, _ in made], 4).save(OUT / 'surfaces.webp', quality=88, method=6)
    grid([half(n) for _, n in made], 4).save(OUT / 'surfaces-n.webp', quality=90, method=6)


def make_ground(pool):
    rows = [row for cells in GROUND.values() for row in cells]
    made = list(pool.map(ground_cell, rows))
    for i, name in enumerate(GROUND):
        cells = made[i * 4:i * 4 + 4]
        grid([c for c, _ in cells], 2).save(OUT / f'ground-{name}.webp', quality=74, method=6)
        grid([n for _, n in cells], 2).save(OUT / f'ground-{name}-n.webp', quality=82, method=6)


def cracks(n, cells, seed, keep):
    """Borders of wrapping Voronoi cells, bent by noise, with some stretches left out."""
    rng = np.random.default_rng(seed)
    points = rng.random((cells, cells, 2))
    y, x = np.mgrid[0:n, 0:n] / n * cells
    bend = [blur(rng.standard_normal((n, n)), r) for r in (26, 26, 5, 5)]
    bend = [b / b.std() for b in bend]
    x = x + bend[0] * 0.14 + bend[2] * 0.026
    y = y + bend[1] * 0.14 + bend[3] * 0.026
    near = np.full((n, n), 9.0)
    second = np.full((n, n), 9.0)
    for j in range(-1, 2):
        for i in range(-1, 2):
            cx, cy = np.floor(x).astype(int) + i, np.floor(y).astype(int) + j
            p = points[cy % cells, cx % cells]
            d = np.hypot(cx + p[..., 0] - x, cy + p[..., 1] - y)
            second = np.where(d < near, near, np.minimum(second, d))
            near = np.minimum(near, d)
    gap = second - near
    show = blur(rng.standard_normal((n, n)), 34)
    show = np.clip((show / show.std() + keep) * 1.6, 0, 1)
    return np.clip(1 - gap / 0.034, 0, 1) * show


def make_masks(_):
    n = 1024
    rng = np.random.default_rng(4)
    crack = np.maximum(cracks(n, 5, 11, 0.35), cracks(n, 13, 12, -0.55) * 0.75)
    noise = np.zeros((n, n))
    for radius, weight in ((70, 0.5), (30, 0.27), (12, 0.14), (4, 0.06), (1.2, 0.03)):
        layer = blur(rng.standard_normal((n, n)), radius)
        noise += layer / layer.std() * weight
    noise = np.clip(0.5 + noise * 0.27, 0, 1)
    # Leaf shade: clusters of small ellipses along a few boughs, wrapped at the edges.
    big = Image.new('L', (n, n), 0)
    draw = ImageDraw.Draw(big)
    for _ in range(26):
        x, y, a = rng.random() * n, rng.random() * n, rng.random() * 6.28
        for step in range(34):
            a += rng.normal() * 0.2
            x += math.cos(a) * 9
            y += math.sin(a) * 9
            for _ in range(8):
                px, py = x + rng.normal() * 25, y + rng.normal() * 21
                r, q = 3 + rng.random() * 6, 2.4 + rng.random() * 4
                for ox in (-n, 0, n):
                    for oy in (-n, 0, n):
                        qx, qy = px % n + ox, py % n + oy
                        draw.ellipse([qx - r, qy - q, qx + r, qy + q], fill=255)
    shade = blur(np.asarray(big, np.float64) / 255, 2.6)
    grid([np.dstack([crack, noise, np.clip(shade, 0, 1)])], 1).save(OUT / 'masks.webp', quality=86, method=6)


def shade_card(size, paint, scale=3):
    image = Image.new('RGBA', (size * scale, size * scale), (0, 0, 0, 0))
    paint(ImageDraw.Draw(image), size * scale)
    return image.resize((size, size), Image.LANCZOS)


def blade(draw, x, y, length, lean, width, low, high):
    """One blade as short quads from a dark foot to a light tip."""
    n = 9
    points = []
    for i in range(n + 1):
        t = i / n
        points.append((x + lean * t ** 1.8 * length, y - length * (t - 0.16 * abs(lean) * t * t), width * (1 - t) ** 0.7 + 0.6))
    for i in range(n):
        (ax, ay, aw), (bx, by, bw) = points[i], points[i + 1]
        t = (i + 0.5) / n
        colour = tuple(int(l + (h - l) * t) for l, h in zip(low, high)) + (255,)
        draw.polygon([(ax - aw, ay), (ax + aw, ay), (bx + bw, by), (bx - bw, by)], fill=colour)


def turf(rng, straw):
    def paint(draw, s):
        for i in range(170):
            x = s * (0.5 + np.clip(rng.normal() * 0.13, -0.28, 0.28))
            lean = (x / s - 0.5) * 1.5 + rng.normal() * 0.26
            warm = rng.random()
            tip = (196 + warm * 34, 176 + warm * 26, 112 + warm * 22) if straw else (150 + warm * 50, 160 + warm * 34, 92 + warm * 30)
            foot = 0.72 + 0.5 * rng.random()
            low = tuple(int(v * foot) for v in (104, 94, 56))
            blade(draw, x, s * (0.93 + 0.065 * i / 170), s * (0.34 + rng.random() * 0.5), lean, s * 0.0062, low, tip)
    return paint


def weed(rng):
    def leaf(draw, x, y, a, length, tone):
        w = length * 0.24
        side, back = [], []
        for i in range(8):
            t = i / 7
            r = w * math.sin(math.pi * min(1, t * 0.92 + 0.06)) * (1 + 0.24 * (i % 2))
            px, py = x + math.cos(a) * length * t, y + math.sin(a) * length * t + length * 0.22 * t * t
            side.append((px - math.sin(a) * r, py + math.cos(a) * r))
            back.append((px + math.sin(a) * r, py - math.cos(a) * r))
        draw.polygon(side + back[::-1], fill=tuple(int(v * 0.72) for v in tone) + (255,))
        draw.polygon(side + [(x + math.cos(a) * length * i / 7, y + math.sin(a) * length * i / 7 + length * 0.22 * (i / 7) ** 2) for i in range(7, -1, -1)], fill=tone + (255,))

    def paint(draw, s):
        for i in range(130):
            t = i / 130
            a = -math.pi * (0.04 + 0.92 * rng.random())
            r = s * (0.2 - 0.07 * t)
            warm = rng.random()
            tone = (int(112 + 64 * warm), int(122 + 22 * warm), int(58 + 12 * warm))
            x = s * (0.5 + rng.normal() * 0.1)
            stem = s * (0.04 + (0.6 - 0.4 * t) * rng.random() * (1 - 0.7 * abs(math.cos(a))))
            draw.line([(s * 0.5, s * 0.99), (x, s * 0.98 - stem)], fill=(92, 88, 52, 255), width=max(2, s // 300))
            leaf(draw, x, s * 0.98 - stem, a, r * (0.5 + 0.6 * rng.random()), tone)
    return paint


def ivy(rng):
    def paint(draw, s):
        for _ in range(17):
            x, y = s * (0.1 + 0.8 * rng.random()), s * 0.02
            a = math.pi / 2 + rng.normal() * 0.2
            path = [(x, y)]
            for _ in range(int(16 + rng.random() * 26)):
                a += rng.normal() * 0.22 + (math.pi / 2 - a) * 0.12
                x += math.cos(a) * s * 0.024
                y += math.sin(a) * s * 0.024
                path.append((x, y))
            draw.line(path, fill=(74, 60, 42, 255), width=max(2, s // 220))
            for px, py in path[1:]:
                for _ in range(3):
                    lx, ly = px + rng.normal() * s * 0.026, py + rng.normal() * s * 0.02
                    r = s * (0.015 + rng.random() * 0.019)
                    b = rng.random() * 6.28
                    warm = rng.random() ** 2.4
                    tone = (int(74 + 122 * warm), int(98 + 24 * warm), int(48 + 4 * warm))
                    lobes = [(lx + math.cos(b + k * math.pi / 5) * r * (1 if k % 2 == 0 else 0.62), ly + math.sin(b + k * math.pi / 5) * r * (1 if k % 2 == 0 else 0.62)) for k in range(10)]
                    draw.polygon([(u + r * 0.2, v + r * 0.3) for u, v in lobes], fill=(34, 40, 24, 255))
                    draw.polygon(lobes, fill=tone + (255,))
                    draw.line([(lx, ly), lobes[0]], fill=tuple(int(c * 1.3) for c in tone) + (255,), width=max(1, s // 600))
    return paint


def stubble(rng):
    def paint(draw, s):
        for i in range(8):
            x = s * (0.16 + 0.68 * (i + rng.random() * 0.5) / 8)
            h = s * (0.4 + rng.random() * 0.42)
            blade(draw, x, s * 0.995, h, rng.normal() * 0.09, s * 0.012, (96, 74, 44), (206, 172, 104))
            for _ in range(3):
                y = s * 0.99 - h * (0.25 + rng.random() * 0.6)
                blade(draw, x, y, s * (0.14 + rng.random() * 0.12), rng.choice([-1, 1]) * (0.9 + rng.random()), s * 0.009, (142, 112, 62), (214, 184, 118))
    return paint


def spread(image):
    """Push leaf colour out under the clear pixels, so no dark fringe shows at a distance."""
    rgba = np.asarray(image, np.float64) / 255
    rgb, a = rgba[..., :3], rgba[..., 3:]
    total, weight = rgb * a, a.copy()
    for radius in (2, 6, 18, 60):
        soft = Image.fromarray((np.clip(np.dstack([rgb * a, a]), 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
        soft = np.asarray(soft, np.float64) / 255
        fill = np.clip(1 - weight, 0, 1)
        total += soft[..., :3] * fill * 0.96
        weight += soft[..., 3:] * fill * 0.96
    out = np.dstack([total / np.maximum(weight, 1e-3), a])
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


def make_foliage(_):
    rng = np.random.default_rng(21)
    atlas = Image.open(HERE / 'source/foliage.webp').convert('RGBA')
    half_size = atlas.width // 2
    cells = [atlas.crop((c * half_size, r * half_size, (c + 1) * half_size, (r + 1) * half_size)).resize((512, 512), Image.LANCZOS) for r in (0, 1) for c in (0, 1)]
    cells += [shade_card(512, paint) for paint in (turf(rng, True), weed(rng), ivy(rng), stubble(rng))]
    sheet = Image.new('RGBA', (2048, 1024))
    for i, cell in enumerate(cells):
        sheet.paste(spread(cell), (i % 4 * 512, i // 4 * 512))
    sheet.save(OUT / 'foliage.webp', quality=86, method=6, exact=True)


JOBS = {'surfaces': make_surfaces, 'ground': make_ground, 'masks': make_masks, 'foliage': make_foliage}

if __name__ == '__main__':
    names = sys.argv[1:] or list(JOBS)
    OUT.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(8) as pool:
        for name in names:
            JOBS[name](pool)
            print('packed', name, flush=True)
