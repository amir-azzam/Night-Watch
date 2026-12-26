"""Puts crops side by side with a label and a shared ground line. Usage: strip.py out.png label=crop.png ..."""
import sys

from PIL import Image, ImageDraw

out, pairs = sys.argv[1], [a.split('=', 1) for a in sys.argv[2:]]
crops = [(label, Image.open(path).convert('RGB')) for label, path in pairs]
per_row = 4
w, h = crops[0][1].size
rows = (len(crops) + per_row - 1) // per_row
sheet = Image.new('RGB', (w * per_row, (h + 22) * rows), (20, 14, 16))
draw = ImageDraw.Draw(sheet)
for i, (label, crop) in enumerate(crops):
    x, y = (i % per_row) * w, (i // per_row) * (h + 22)
    sheet.paste(crop, (x, y + 22))
    draw.text((x + 8, y + 6), label, fill=(255, 244, 214))
    draw.rectangle((x, y, x + w - 1, y + h + 21), outline=(90, 70, 76))
sheet.save(out)
