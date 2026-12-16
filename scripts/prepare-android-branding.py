#!/usr/bin/env python3
"""Rasterize the current ShamSoft AI SVG brand mark for Capacitor Android assets.

The website logo is a vector SVG (not an embedded base64 bitmap). Keep the teal
brand tile and the white/mint mark intact; do not strip or recolor its background.
"""
from pathlib import Path
import io
import cairosvg
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
source_path = ROOT / "ai-executive" / "app-icon.svg"
if not source_path.is_file():
    raise SystemExit(f"Missing source brand asset: {source_path}")
source_svg = source_path.read_text(encoding="utf-8")
if "<svg" not in source_svg or "</svg>" not in source_svg:
    raise SystemExit("The ShamSoft AI source logo is not a valid SVG document.")

try:
    png_bytes = cairosvg.svg2png(bytestring=source_svg.encode("utf-8"), output_width=1024, output_height=1024)
    logo = Image.open(io.BytesIO(png_bytes)).convert("RGBA")
except Exception as exc:
    raise SystemExit(f"Could not rasterize ai-executive/app-icon.svg: {exc}")

if logo.size != (1024, 1024) or logo.getchannel("A").getbbox() is None:
    raise SystemExit("Rasterized ShamSoft logo is empty or has unexpected dimensions.")

assets = ROOT / "assets"
assets.mkdir(exist_ok=True)
# The launcher icon uses the approved square mark. The splash is a full-bleed,
# correctly-sized canvas with a smaller centered mark; never reuse the launcher
# bitmap as a full-screen splash (that causes the mark to look stretched/stranded).
logo.save(assets / "icon.png", optimize=True)
splash_size = 2732
splash = Image.new("RGBA", (splash_size, splash_size), (9, 75, 70, 255))
mark = logo.copy()
mark.thumbnail((920, 920), Image.Resampling.LANCZOS)
splash.alpha_composite(mark, ((splash_size-mark.width)//2, (splash_size-mark.height)//2))
splash.convert("RGB").save(assets / "splash.png", optimize=True)
print(f"Prepared {logo.width}x{logo.height} launcher icon and centered {splash_size}x{splash_size} splash from {source_path.name}.")
