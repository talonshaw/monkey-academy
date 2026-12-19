"""Convert the square JPG app icon into a PNG with transparent rounded corners.

The generated art has a white background outside its rounded blue tile. Windows
renders app icons inside a rounded container, so that white area shows up as
white corners. This script removes only the white region connected to the image
border and rebuilds the anti-aliased edge as a proper alpha channel.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public" / "monkey-academy-icon.jpg"
DST = ROOT / "public" / "monkey-academy-icon.png"

WHITE_THRESHOLD = 232  # min(R,G,B) of the flat white corner area
BLUE_MIN = 48          # min(R,G,B) of the solid blue tile
EDGE_DILATE = 17       # px diameter of the anti-aliased edge band
FLOOD_TOLERANCE = 12   # absorbs JPEG noise inside the white area

src = Image.open(SRC).convert("RGB")
rgb = np.asarray(src, dtype=np.float32)
lowest = rgb.min(axis=2)

white_mask = Image.fromarray(
    np.where(lowest >= WHITE_THRESHOLD, 255, 0).astype(np.uint8), "L"
).copy()  # floodfill needs a writable buffer, not a view onto the numpy array
white_mask = white_mask.filter(ImageFilter.MaxFilter(5)).filter(
    ImageFilter.MinFilter(5)
)  # absorb small JPEG-noise gaps in the white area
for seed in (
    (0, 0),
    (src.width - 1, 0),
    (0, src.height - 1),
    (src.width - 1, src.height - 1),
):
    if white_mask.getpixel(seed) == 255:
        ImageDraw.floodfill(white_mask, seed, 128, thresh=FLOOD_TOLERANCE)

background = np.asarray(white_mask) == 128
edge_band = np.asarray(
    Image.fromarray((background * 255).astype(np.uint8), "L").filter(
        ImageFilter.MaxFilter(EDGE_DILATE)
    )
) > 0

# Outside flat white: fully transparent. Solid tile and artwork: fully opaque.
# Only the thin anti-aliased rim gets a coverage value derived from the
# white -> blue blend, then the blended colour is un-premultiplied.
alpha = np.ones(lowest.shape, dtype=np.float32)
alpha[edge_band] = np.clip(
    (255.0 - lowest[edge_band]) / (255.0 - BLUE_MIN), 0.0, 1.0
)
alpha[background] = 0.0

unpremultiplied = np.empty_like(rgb)
a = alpha[..., None]
unpremultiplied[:] = (rgb - (1.0 - a) * 255.0) / np.maximum(a, 1e-6)
unpremultiplied[:] = np.clip(unpremultiplied, 0, 255)
unpremultiplied[alpha == 0] = rgb[alpha == 0]

out = np.dstack((unpremultiplied, alpha * 255.0)).astype(np.uint8)

# Tauri only needs up to 256px icons; 1024px is the usual source size and
# keeps the checked-in PNG small. Resize with premultiplied alpha to avoid
# white fringes along the transparent corners.
if src.width > 1024:
    premultiplied = out.astype(np.float32)
    premultiplied[..., :3] *= premultiplied[..., 3:4] / 255.0
    small = Image.fromarray(premultiplied.astype(np.uint8), "RGBA").resize(
        (1024, 1024), Image.Resampling.LANCZOS
    )
    small_array = np.asarray(small).astype(np.float32)
    small_alpha = small_array[..., 3:4] / 255.0
    small_array[..., :3] = np.clip(
        small_array[..., :3] / np.maximum(small_alpha, 1e-6), 0, 255
    )
    out = small_array.astype(np.uint8)

Image.fromarray(out, "RGBA").save(DST)

print(f"{SRC.name} -> {DST.name} ({out.shape[1]}x{out.shape[0]}, RGBA)")
