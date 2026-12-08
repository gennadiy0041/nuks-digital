"""Colour calibration: compare each material's colour in our render with the reference palette.

  py -3.13 blender/tools/calibrate.py bear [--preview] [--apply] [--damp 0.8]

Needs blender/out/tmp/stills/<name>[_preview].png + _idx.png (material index pass) + .json (index map),
written by `build.py -- still`. For every palette material the representative render colour is the mean
of its lit mid-tones (35..85 % luminance percentile, edges excluded), the reference colour is the mean
of the sample box (palette.json). With --apply the linear ratio (damped) is multiplied into calib.json.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refs import BLENDER_DIR, OUT  # noqa: E402

STILLS = os.path.join(OUT, "tmp", "stills")


def to_lin(c):
    c = np.asarray(c, dtype=np.float64) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def hex_to_rgb(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("name")
    ap.add_argument("--preview", action="store_true")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--damp", type=float, default=0.85)
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    stem = a.name + ("_preview" if a.preview else "")
    meta = json.load(open(os.path.join(STILLS, stem + ".json"), encoding="utf-8"))
    img = np.asarray(Image.open(os.path.join(STILLS, stem + ".png")).convert("RGBA")).astype(np.float64)
    idx_img = Image.open(os.path.join(STILLS, stem + "_idx.png"))
    idx = np.asarray(idx_img).astype(np.float64)
    if idx.max() > 255:
        idx = idx / 65535.0 * 255.0
    idx = np.rint(idx).astype(np.int32)
    if idx.ndim == 3:
        idx = idx[..., 0]
    # keep pixels whose 3x3 neighbourhood has the same index (no edges / AA mixing)
    same = np.ones_like(idx, dtype=bool)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            same &= np.roll(np.roll(idx, dy, 0), dx, 1) == idx
    opaque = img[..., 3] > 250
    pal = json.load(open(os.path.join(BLENDER_DIR, "palette.json"), encoding="utf-8"))
    cal_path = os.path.join(BLENDER_DIR, "calib.json")
    cal = json.load(open(cal_path, encoding="utf-8")) if os.path.exists(cal_path) else {}
    only = set(a.only.split(",")) if a.only else None
    print("%-22s %-8s %-8s %-6s %s" % ("material", "ref", "render", "px", "factor(lin)"))
    for k, mat in meta["materials"].items():
        if only and mat not in only:
            continue
        ch, key = meta["palette_keys"][mat]
        m = (idx == int(k)) & same & opaque
        n = int(m.sum())
        if n < 30:
            print("%-22s (too few pixels: %d)" % (mat, n))
            continue
        px = img[..., :3][m]
        target = np.array(hex_to_rgb(pal[ch][key]), dtype=np.float64)
        # keep the half of the pixels closest in chromaticity to the target: rejects colour regions
        # painted into the same material (face masks, bibs, tail tips) and stray highlights
        chrom = px / np.maximum(px.sum(axis=1, keepdims=True), 1.0)
        tchrom = target / max(target.sum(), 1.0)
        dist = np.linalg.norm(chrom - tchrom, axis=1)
        px = px[dist <= np.percentile(dist, 50)]
        lum = px @ np.array([0.2126, 0.7152, 0.0722])
        lo, hi = np.percentile(lum, [35, 85])
        sel = px[(lum >= lo) & (lum <= hi)]
        rend = sel.mean(axis=0)
        f = to_lin(target) / np.maximum(to_lin(rend), 1e-4)
        f = np.clip(f, 0.35, 2.8) ** a.damp
        old = np.array(cal.get(mat, [1.0, 1.0, 1.0]))
        new = np.clip(old * f, 0.15, 4.0)
        print("%-22s %-8s #%02x%02x%02x %-6d %s -> %s" % (mat, pal[ch][key], *[int(round(c)) for c in rend], n,
                                                     np.round(f, 3).tolist(), np.round(new, 3).tolist()))
        if a.apply:
            cal[mat] = [round(float(x), 4) for x in new]
    if a.apply:
        with open(cal_path, "w", encoding="utf-8") as fh:
            json.dump(dict(sorted(cal.items())), fh, indent=1)
            fh.write("\n")
        print("calib.json updated")


if __name__ == "__main__":
    main()
