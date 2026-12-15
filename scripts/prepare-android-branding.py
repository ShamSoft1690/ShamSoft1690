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
# Capacitor Assets expects assets/icon.png and assets/splash.png.
# Both preserve the approved teal logo exactly, without a white canvas or crop.
logo.save(assets / "icon.png", optimize=True)
logo.save(assets / "splash.png", optimize=True)
print(f"Prepared valid {logo.width}x{logo.height} transparent-capable PNGs from {source_path.name}; teal brand artwork preserved.")
