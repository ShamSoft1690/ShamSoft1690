#!/usr/bin/env python3
"""Extract the existing ShamSoft AI mark, remove its white canvas, and prepare Android assets."""
from pathlib import Path
import base64, re, io
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / "ai-executive" / "app-icon.svg").read_text(encoding="utf-8")
match = re.search(r'data:image/[^;]+;base64,([^"]+)', source)
if not match:
    raise SystemExit("Could not find the embedded source logo image in ai-executive/app-icon.svg")

im = Image.open(io.BytesIO(base64.b64decode(match.group(1)))).convert("RGBA")
pixels = im.load()
w, h = im.size
# The source favicon has a white canvas around the dark logo. Convert only near-white
# background pixels to transparency, retaining anti-aliased edges as partial alpha.
for y in range(h):
    for x in range(w):
        r, g, b, a = pixels[x, y]
        whiteness = min(r, g, b)
        if whiteness >= 248:
            pixels[x, y] = (r, g, b, 0)
        elif whiteness > 222 and max(r, g, b) - min(r, g, b) < 24:
            alpha = int(255 * (248 - whiteness) / 26)
            pixels[x, y] = (r, g, b, alpha)

alpha = im.getchannel("A")
bbox = alpha.getbbox()
if not bbox:
    raise SystemExit("Logo extraction produced an empty transparent image")
mark = im.crop(bbox)

# Keep the mark itself only, with transparent margins so Android adaptive icons
# and splash screens do not display the original white favicon canvas.
def fit_canvas(size, fill_ratio):
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    target = int(size * fill_ratio)
    scale = min(target / mark.width, target / mark.height)
    resized = mark.resize((max(1, int(mark.width * scale)), max(1, int(mark.height * scale))), Image.Resampling.LANCZOS)
    canvas.alpha_composite(resized, ((size-resized.width)//2, (size-resized.height)//2))
    return canvas

assets = ROOT / "assets"
assets.mkdir(exist_ok=True)
fit_canvas(1024, 0.78).save(assets / "icon-only.png", optimize=True)
fit_canvas(1024, 0.78).save(assets / "splash.png", optimize=True)
# Android adaptive-icon background is intentionally a full-bleed brand color;
# only the foreground mark is transparent/cropped.
Image.new("RGB", (1024, 1024), (9, 75, 70)).save(assets / "icon-background.png", optimize=True)
print(f"Prepared transparent logo from {w}x{h} source; crop={bbox}; mark={mark.width}x{mark.height}")
