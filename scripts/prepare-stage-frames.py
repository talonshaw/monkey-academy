#!/usr/bin/env python3
"""把 AI 生成的 1536×1536 立绘帧处理成运行时透明 WebP。

处理内容：
1. 去掉右下角「豆包 AI 生成」水印（仅命中低饱和浅灰像素，不碰角色）；
2. 从画布边缘洪泛近白背景，生成 alpha；
3. 对背景边缘的低饱和浅灰像素做羽化，保留描边与脸/手等浅色区域；
4. 预乘 alpha 缩放到 512×512，导出透明 WebP。

用法：python scripts/prepare-stage-frames.py [源目录] [输出目录]
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

DEFAULT_SRC = Path(r"C:\Users\talon\Downloads\立绘")
DEFAULT_OUT = Path(__file__).resolve().parents[1] / "src" / "assets" / "brand" / "stages"
SIZE = 512


def process(path: Path, out_dir: Path) -> tuple[float, float, float, float]:
    rgb = np.asarray(Image.open(path).convert("RGB"), dtype=np.uint8)
    h, w = rgb.shape[:2]

    # 1) 水印：固定右下角区域，只擦中性浅灰像素；角色上的棕色/青色/肤色不会被命中
    px = rgb.copy()
    ys = slice(int(h * 0.915), h)
    xs = slice(int(w * 0.79), w)
    region = px[ys, xs].astype(np.int16)
    spread = region.max(axis=2) - region.min(axis=2)
    mean = region.mean(axis=2)
    mark = (spread <= 20) & (mean >= 168) & (mean <= 246)
    region[mark] = (252, 252, 253)
    px[ys, xs] = region.astype(np.uint8)

    hi = px.max(axis=2).astype(np.int16)
    lo = px.min(axis=2).astype(np.int16)
    sat = hi - lo
    mean = px.mean(axis=2)

    # 2) 仅把与画布边缘连通的近白区域判为透明；眼睛等封闭白区保留。
    # 种子保持严格，避免浅色脚毛/眼白被连通判成背景；白边靠下面的羽化处理。
    seed = (lo >= 234) & (sat <= 12)
    labels, count = ndimage.label(seed)
    border = np.unique(np.concatenate([labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1]]))
    border = border[border != 0]
    bg_core = np.isin(labels, border)

    # 手臂/尾巴与身体之间会围出封闭的浅色背景口袋（E01、N02、F01）。
    # 只移除「面积足够大且整体落在脸部以下」的封闭区，避免误删双眼高光。
    areas = ndimage.sum(np.ones_like(labels), labels, range(1, count + 1))
    for label_id, area in enumerate(areas, start=1):
        if label_id in border or area < 4000:
            continue
        ys, _ = np.nonzero(labels == label_id)
        if ys.min() >= int(h * 0.52):
            bg_core |= labels == label_id

    # 3) 背景边缘的低饱和浅灰（抗锯齿描边）做渐隐，深色描边完全保留。
    # 肚皮下的浅灰投影属于画面阴影，刻意保留，不做清除。
    near = ndimage.binary_dilation(bg_core, iterations=6)
    soft = near & (sat <= 20) & (mean >= 185)
    soft_alpha = np.clip((228.0 - mean) / 43.0, 0, 1) * 255

    alpha = np.full((h, w), 255, dtype=np.float32)
    alpha[bg_core] = 0
    alpha[soft] = np.minimum(alpha[soft], soft_alpha[soft])
    alpha = ndimage.gaussian_filter(alpha, sigma=0.6)
    alpha8 = np.clip(alpha, 0, 255).astype(np.uint8)

    # 4) 预乘 alpha 后缩放，避免透明边缘出现白/黑描边
    a = alpha8.astype(np.float32) / 255.0
    prem = np.clip(px.astype(np.float32) * a[..., None], 0, 255).astype(np.uint8)
    prem_small = np.asarray(
        Image.fromarray(prem).resize((SIZE, SIZE), Image.Resampling.LANCZOS), dtype=np.float32
    )
    a_small = np.asarray(
        Image.fromarray(alpha8).resize((SIZE, SIZE), Image.Resampling.LANCZOS), dtype=np.float32
    ) / 255.0
    denom = np.maximum(a_small[..., None], 1e-4)
    rgb_small = np.where(a_small[..., None] > 0.01, prem_small / denom, 255)
    rgba = np.dstack([np.clip(rgb_small, 0, 255), a_small * 255]).astype(np.uint8)

    out = out_dir / f"{path.stem}.webp"
    Image.fromarray(rgba, mode="RGBA").save(out, format="WEBP", quality=92, method=6)

    ys2, xs2 = np.nonzero(a_small > 0.15)
    return (
        float(xs2.min()),
        float(ys2.min()),
        float(xs2.max()),
        float(ys2.max()),
    )


def main() -> None:
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    out_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUT
    out_dir.mkdir(parents=True, exist_ok=True)

    files = sorted(src.glob("*.png"))
    if not files:
        raise SystemExit(f"未找到 PNG：{src}")

    for file in files:
        bbox = process(file, out_dir)
        print(f"{file.stem}: alpha bbox {tuple(round(v) for v in bbox)}")
    print(f"完成 {len(files)} 张 → {out_dir}")


if __name__ == "__main__":
    main()
